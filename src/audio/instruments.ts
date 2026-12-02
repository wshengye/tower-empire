/**
 * Synthesised instruments. Each function schedules ONE note on the audio clock at time `t`,
 * registers it with the voice pool (which may refuse it when too many notes are playing) and
 * cleans up its nodes when it has finished.
 *
 * Envelope rule used everywhere to avoid clicks: gains start at exactly 0, ramp up over at least a
 * few milliseconds, fade with setTargetAtTime, and sources stop only once the fade is inaudible.
 */
import { cleanupWhenDone, PRIORITY, type VoicePool } from './core';

/** Everything an instrument needs from the engine. */
export interface Kit {
  ctx: BaseAudioContext;
  pool: VoicePool;
  rand: () => number;
  /** 2 s of white noise for short bursts. */
  white: AudioBuffer;
  /** Seamless pink and brown noise loops. */
  pink: AudioBuffer;
  brown: AudioBuffer;
}

/** Gain node that starts silent (so a stolen-before-start voice can't blip). */
export function silentGain(ctx: BaseAudioContext): GainNode {
  const g = ctx.createGain();
  g.gain.value = 0;
  return g;
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number, detune = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  if (detune) o.detune.value = detune;
  return o;
}

/**
 * Stereo panner (-1 left .. 1 right). Very old Safari has no StereoPannerNode: there the sound
 * simply stays centred instead of failing.
 */
export function panner(ctx: BaseAudioContext, pan: number): AudioNode {
  if (typeof ctx.createStereoPanner !== 'function') return ctx.createGain();
  const p = ctx.createStereoPanner();
  p.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0;
  return p;
}

/** Shape a percussive envelope: 0 -> peak over `attack`, then exponential fade (time constant `tau`). */
export function percEnv(g: AudioParam, t: number, peak: number, attack: number, tau: number): void {
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(peak, t + attack);
  g.setTargetAtTime(0, t + attack, tau);
}

// ─────────────────────────────────────────────────────────────────────────────
//  Pad
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A pad chord: every note gets a sawtooth and a triangle, detuned against each other for width.
 * The chord swells in over `attack`, holds until t + dur, then fades with time constant `releaseTau`.
 * `out` is the shared pad filter (one low-pass with a slow LFO for the whole pad layer).
 */
export function padChord(k: Kit, out: AudioNode, t: number, notes: number[], level: number, dur: number, attack: number, releaseTau: number, detuneCents: number, freqOf: (m: number) => number): void {
  const COST = 4;
  if (!notes.length || !k.pool.admit(t, COST, PRIORITY.music, k.ctx.currentTime)) return;
  const { ctx } = k;
  const att = Math.min(attack, dur * 0.9);
  const end = t + dur;
  const stopAt = end + releaseTau * 7;
  const env = silentGain(ctx);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(level, t + att);
  env.gain.setTargetAtTime(0, end, releaseTau);
  const sawBus = ctx.createGain();
  sawBus.gain.value = 0.6 / Math.sqrt(notes.length);
  const triBus = ctx.createGain();
  triBus.gain.value = 0.55 / Math.sqrt(notes.length);
  sawBus.connect(env);
  triBus.connect(env);
  env.connect(out);
  const sources: OscillatorNode[] = [];
  for (const m of notes) {
    const f = freqOf(m);
    const a = osc(ctx, 'sawtooth', f, -detuneCents + (k.rand() - 0.5) * 4);
    const b = osc(ctx, 'triangle', f, detuneCents + (k.rand() - 0.5) * 4);
    a.connect(sawBus);
    b.connect(triBus);
    a.start(t); b.start(t);
    a.stop(stopAt); b.stop(stopAt);
    sources.push(a, b);
  }
  cleanupWhenDone(sources, [env, sawBus, triBus]);
  k.pool.add({ start: t, end: stopAt, cost: COST, priority: PRIORITY.music, gains: [env.gain], sources });
}

// ─────────────────────────────────────────────────────────────────────────────
//  Electric piano (2-operator FM)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Soft electric piano: a sine carrier whose pitch is wobbled by a sine at the same frequency.
 * The wobble (brightness) fades quickly, which gives the soft "tine" attack, then the tone mellows.
 */
export function epiano(k: Kit, out: AudioNode, t: number, freq: number, vel: number, dur: number, o: { decay: number; brightness: number; pan: number; priority?: number }): void {
  const prio = o.priority ?? PRIORITY.music;
  if (!k.pool.admit(t, 1, prio, k.ctx.currentTime)) return;
  const { ctx } = k;
  // Lower notes ring longer, like a real instrument.
  const pitchFactor = Math.max(0.6, Math.min(1.6, Math.pow(262 / freq, 0.35)));
  const tau = (o.decay / 2.3) * pitchFactor;
  const relTau = 0.14;
  const stopAt = t + dur + relTau * 8;
  const car = osc(ctx, 'sine', freq);
  const mod = osc(ctx, 'sine', freq);
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(freq * o.brightness * (0.5 + 0.7 * vel), t);
  modGain.gain.setTargetAtTime(freq * 0.12, t, 0.1);
  mod.connect(modGain).connect(car.frequency);
  const amp = silentGain(ctx);
  percEnv(amp.gain, t, 0.8 * vel, 0.005, tau);
  amp.gain.setTargetAtTime(0, t + dur, relTau);
  const p = panner(ctx, o.pan);
  car.connect(amp).connect(p).connect(out);
  car.start(t); mod.start(t);
  car.stop(stopAt); mod.stop(stopAt);
  cleanupWhenDone([car, mod], [modGain, amp, p]);
  k.pool.add({ start: t, end: stopAt, cost: 1, priority: prio, gains: [amp.gain], sources: [car, mod] });
}

// ─────────────────────────────────────────────────────────────────────────────
//  Bell (FM with an inharmonic ratio)
// ─────────────────────────────────────────────────────────────────────────────

export function bell(k: Kit, out: AudioNode, t: number, freq: number, vel: number, o: { decay: number; pan: number; ratio?: number; index?: number; priority?: number }): void {
  const prio = o.priority ?? PRIORITY.music;
  if (!k.pool.admit(t, 1, prio, k.ctx.currentTime)) return;
  const { ctx } = k;
  const ratio = o.ratio ?? 3.5;
  const index = o.index ?? 1.1;
  const tau = o.decay / 2.3;
  const stopAt = t + tau * 8;
  const car = osc(ctx, 'sine', freq);
  const mod = osc(ctx, 'sine', freq * ratio);
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(freq * index, t);
  modGain.gain.setTargetAtTime(freq * index * 0.08, t, tau * 0.35);
  mod.connect(modGain).connect(car.frequency);
  const amp = silentGain(ctx);
  percEnv(amp.gain, t, 0.5 * vel, 0.002, tau);
  const p = panner(ctx, o.pan);
  car.connect(amp).connect(p).connect(out);
  car.start(t); mod.start(t);
  car.stop(stopAt); mod.stop(stopAt);
  cleanupWhenDone([car, mod], [modGain, amp, p]);
  k.pool.add({ start: t, end: stopAt, cost: 1, priority: prio, gains: [amp.gain], sources: [car, mod] });
}

// ─────────────────────────────────────────────────────────────────────────────
//  Pluck (arpeggio)
// ─────────────────────────────────────────────────────────────────────────────

export function pluck(k: Kit, out: AudioNode, t: number, freq: number, vel: number, o: { brightness: number; decay?: number; pan: number; priority?: number }): void {
  const prio = o.priority ?? PRIORITY.music;
  if (!k.pool.admit(t, 1, prio, k.ctx.currentTime)) return;
  const { ctx } = k;
  const tau = (o.decay ?? 0.4) / 2.3;
  const stopAt = t + tau * 8;
  const a = osc(ctx, 'triangle', freq);
  const b = osc(ctx, 'sawtooth', freq, 6);
  const bGain = ctx.createGain();
  bGain.gain.value = 0.3;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.2;
  lp.frequency.setValueAtTime(Math.min(16000, o.brightness * (0.6 + 0.6 * vel)), t);
  lp.frequency.setTargetAtTime(Math.min(8000, freq * 1.5 + 300), t, 0.07);
  const amp = silentGain(ctx);
  percEnv(amp.gain, t, 0.5 * vel, 0.003, tau);
  const p = panner(ctx, o.pan);
  a.connect(lp);
  b.connect(bGain).connect(lp);
  lp.connect(amp).connect(p).connect(out);
  a.start(t); b.start(t);
  a.stop(stopAt); b.stop(stopAt);
  cleanupWhenDone([a, b], [bGain, lp, amp, p]);
  k.pool.add({ start: t, end: stopAt, cost: 1, priority: prio, gains: [amp.gain], sources: [a, b] });
}

// ─────────────────────────────────────────────────────────────────────────────
//  Sub bass
// ─────────────────────────────────────────────────────────────────────────────

/** Round sine bass plus a quiet triangle an octave up, so it is still audible on phone speakers. */
export function subBass(k: Kit, out: AudioNode, t: number, freq: number, vel: number, dur: number): void {
  if (!k.pool.admit(t, 1, PRIORITY.music, k.ctx.currentTime)) return;
  const { ctx } = k;
  const relTau = 0.07;
  const stopAt = t + dur + relTau * 8;
  const a = osc(ctx, 'sine', freq);
  const b = osc(ctx, 'triangle', freq * 2);
  const bGain = ctx.createGain();
  bGain.gain.value = 0.4;
  const amp = silentGain(ctx);
  const peak = 0.22 * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.025);
  amp.gain.setTargetAtTime(peak * 0.75, t + 0.025, 0.4);
  amp.gain.setTargetAtTime(0, t + dur, relTau);
  a.connect(amp);
  b.connect(bGain).connect(amp);
  amp.connect(out);
  a.start(t); b.start(t);
  a.stop(stopAt); b.stop(stopAt);
  cleanupWhenDone([a, b], [bGain, amp]);
  k.pool.add({ start: t, end: stopAt, cost: 1, priority: PRIORITY.music, gains: [amp.gain], sources: [a, b] });
}

// ─────────────────────────────────────────────────────────────────────────────
//  Lead (counter-melody)
// ─────────────────────────────────────────────────────────────────────────────

/** Soft flute-like lead: sine plus a quiet detuned triangle, with gentle shared vibrato. */
export function lead(k: Kit, out: AudioNode, t: number, freq: number, vel: number, dur: number, vibrato: AudioNode | null, pan: number): void {
  if (!k.pool.admit(t, 1, PRIORITY.musicLead, k.ctx.currentTime)) return;
  const { ctx } = k;
  const relTau = 0.12;
  const stopAt = t + dur + relTau * 8;
  const a = osc(ctx, 'sine', freq);
  const b = osc(ctx, 'triangle', freq, 5);
  const bGain = ctx.createGain();
  bGain.gain.value = 0.35;
  const amp = silentGain(ctx);
  const peak = 0.45 * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.06);
  amp.gain.setTargetAtTime(peak * 0.7, t + 0.06, 0.35);
  amp.gain.setTargetAtTime(0, t + dur, relTau);
  const p = panner(ctx, pan);
  a.connect(amp);
  b.connect(bGain).connect(amp);
  amp.connect(p).connect(out);
  if (vibrato) { vibrato.connect(a.detune); vibrato.connect(b.detune); }
  a.start(t); b.start(t);
  a.stop(stopAt); b.stop(stopAt);
  cleanupWhenDone([a, b], [bGain, amp, p], () => {
    if (vibrato) { try { vibrato.disconnect(a.detune); vibrato.disconnect(b.detune); } catch { /* ignore */ } }
  });
  k.pool.add({ start: t, end: stopAt, cost: 1, priority: PRIORITY.musicLead, gains: [amp.gain], sources: [a, b] });
}

// ─────────────────────────────────────────────────────────────────────────────
//  Drums
// ─────────────────────────────────────────────────────────────────────────────

/** Soft kick: a sine that drops quickly in pitch. */
export function kick(k: Kit, out: AudioNode, t: number, vel: number): void {
  if (!k.pool.admit(t, 1, PRIORITY.music, k.ctx.currentTime)) return;
  const { ctx } = k;
  const stopAt = t + 0.8;
  const o = osc(ctx, 'sine', 120);
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.13);
  const amp = silentGain(ctx);
  percEnv(amp.gain, t, 0.5 * vel, 0.004, 0.085);
  o.connect(amp).connect(out);
  o.start(t);
  o.stop(stopAt);
  cleanupWhenDone([o], [amp]);
  k.pool.add({ start: t, end: stopAt, cost: 1, priority: PRIORITY.music, gains: [amp.gain], sources: [o] });
}

/** Short burst of filtered noise: hats, brushes, and many sound effects. */
export function noiseHit(k: Kit, out: AudioNode, t: number, o: { type: BiquadFilterType; freq: number; q?: number; peak: number; attack?: number; tau: number; priority?: number; buffer?: AudioBuffer }): void {
  const prio = o.priority ?? PRIORITY.music;
  if (!k.pool.admit(t, 1, prio, k.ctx.currentTime)) return;
  const { ctx } = k;
  const buf = o.buffer ?? k.white;
  const stopAt = t + (o.attack ?? 0.001) + o.tau * 8;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = o.type;
  f.frequency.value = o.freq;
  f.Q.value = o.q ?? 0.8;
  const amp = silentGain(ctx);
  percEnv(amp.gain, t, o.peak, o.attack ?? 0.001, o.tau);
  src.connect(f).connect(amp).connect(out);
  src.start(t, k.rand() * Math.max(0, buf.duration - 1));
  src.stop(stopAt);
  cleanupWhenDone([src], [f, amp]);
  k.pool.add({ start: t, end: stopAt, cost: 1, priority: prio, gains: [amp.gain], sources: [src] });
}
