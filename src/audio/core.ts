/**
 * Low-level building blocks shared by music, ambience and sound effects:
 *  - a small seeded random generator (so offline test renders are repeatable),
 *  - the voice pool that caps how many notes play at once and cleans up finished nodes,
 *  - generated noise buffers and reverb impulse responses (no audio files anywhere).
 */

/** Seeded pseudo-random generator (mulberry32). Returns numbers in [0, 1). */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dbToGain = (db: number) => Math.pow(10, db / 20);

/**
 * Sends slowly-changing values (layer volumes, filter brightness) to AudioParams, but only when
 * they really changed (> ~1%), so per-frame updates don't flood the audio thread with events.
 */
export class ParamPusher {
  private last = new Map<AudioParam, number>();
  set(p: AudioParam, v: number, now: number, tau: number): void {
    const prev = this.last.get(p);
    if (prev !== undefined && Math.abs(prev - v) <= 0.0005 + Math.abs(prev) * 0.01) return;
    this.last.set(p, v);
    p.setTargetAtTime(v, now, Math.max(0.005, tau));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  Voice pool
// ─────────────────────────────────────────────────────────────────────────────

/** One sounding note or effect: what it costs, when it ends, and how to silence it early. */
export interface Voice {
  start: number;
  end: number;
  /** CPU weight: 1 for most notes, more for pad chords with many oscillators. */
  cost: number;
  /** Higher wins: sound effects (2) may steal from music (0–1), never the other way round. */
  priority: number;
  /** Envelope gains to fade out quickly if this voice is stolen. */
  gains: AudioParam[];
  sources: AudioScheduledSourceNode[];
}

/** Priorities used across the engine. */
export const PRIORITY = { music: 0, musicLead: 1, sfx: 2 } as const;

export class VoicePool {
  private voices: Voice[] = [];
  constructor(public max: number) {}

  /** Forget voices that have finished by `now`. Their nodes disconnect themselves on 'ended'. */
  purge(now: number): void {
    let w = 0;
    for (let r = 0; r < this.voices.length; r++) {
      const v = this.voices[r];
      if (v.end > now) this.voices[w++] = v;
    }
    this.voices.length = w;
  }

  /** Total cost of voices sounding at time t. */
  load(t: number): number {
    let sum = 0;
    for (const v of this.voices) if (v.start <= t + 0.05 && v.end > t) sum += v.cost;
    return sum;
  }

  /** Number of voices sounding at time t (for diagnostics). */
  count(t: number): number {
    let n = 0;
    for (const v of this.voices) if (v.start <= t && v.end > t) n++;
    return n;
  }

  /**
   * Make room for a new voice at time t. Steals lower-priority voices (those closest to finishing first) if needed.
   * Returns false when there is no room, in which case the caller should skip the note.
   */
  admit(t: number, cost: number, priority: number, now: number): boolean {
    this.purge(now);
    let load = this.load(t);
    while (load + cost > this.max) {
      let victim: Voice | null = null;
      for (const v of this.voices) {
        if (v.cost <= 0 || v.end <= t || v.start > t + 0.05 || v.priority >= priority) continue;
        // Lowest priority first; among those, the one closest to finishing (least audible loss).
        if (!victim || v.priority < victim.priority || (v.priority === victim.priority && v.end < victim.end)) victim = v;
      }
      if (!victim) return false;
      load -= victim.cost;
      this.silence(victim, Math.max(t, now));
    }
    return true;
  }

  add(v: Voice): void {
    this.voices.push(v);
  }

  /** Fade a voice out over ~30 ms starting at `at`, then stop its sources. */
  private silence(v: Voice, at: number): void {
    for (const g of v.gains) {
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(at);
      else g.cancelScheduledValues(at);
      g.setTargetAtTime(0, at, 0.01);
    }
    for (const s of v.sources) {
      try { s.stop(at + 0.12); } catch { /* already stopped */ }
    }
    v.end = Math.min(v.end, at + 0.12);
    v.start = Math.min(v.start, v.end);
    // Mark it as finished for counting purposes right away.
    v.cost = 0;
  }
}

/**
 * Disconnect every node once the last of the given sources has ended. This is how notes clean up
 * after themselves so long sessions don't leak audio nodes.
 */
export function cleanupWhenDone(sources: AudioScheduledSourceNode[], nodes: AudioNode[], extra?: () => void): void {
  let left = sources.length;
  const done = () => {
    if (--left > 0) return;
    for (const n of nodes) { try { n.disconnect(); } catch { /* ignore */ } }
    for (const s of sources) { try { s.disconnect(); } catch { /* ignore */ } }
    extra?.();
  };
  for (const s of sources) s.onended = done;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Generated buffers
// ─────────────────────────────────────────────────────────────────────────────

/** Plain white noise (used for short bursts: hats, clicks, crumbles). */
export function makeWhiteNoise(ctx: BaseAudioContext, seconds: number, rand: () => number): AudioBuffer {
  const len = Math.floor(seconds * ctx.sampleRate);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = rand() * 2 - 1;
  }
  return buf;
}

/**
 * Coloured noise that loops seamlessly. The filter is first "warmed up" on the END of the buffer,
 * so its state at sample 0 is exactly what it would be after playing through the loop: the end
 * flows straight into the start with no click. Then any DC offset is removed.
 *  - 'pink': softer than white, natural for wind and crowds.
 *  - 'brown': deep rumble, for traffic and underground.
 */
export function makeLoopNoise(ctx: BaseAudioContext, kind: 'pink' | 'brown', seconds: number, channels: number, rand: () => number): AudioBuffer {
  const len = Math.floor(seconds * ctx.sampleRate);
  const buf = ctx.createBuffer(channels, len, ctx.sampleRate);
  // The slowest filter pole forgets its past within ~900 samples; 8192 is plenty of warm-up.
  const warm = Math.min(len, 8192);
  for (let ch = 0; ch < channels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = rand() * 2 - 1; // white noise, filtered in place below
    // k < 0 is the warm-up over the buffer's tail (read only); k >= 0 filters in place.
    let mean = 0;
    if (kind === 'pink') {
      // Paul Kellet's pink-noise filter.
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let k = -warm; k < len; k++) {
        const i = k < 0 ? len + k : k;
        const w = d[i];
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        const y = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
        if (k >= 0) { d[i] = y; mean += y; }
      }
    } else {
      // Leaky integrator: brown noise.
      let br = 0;
      for (let k = -warm; k < len; k++) {
        const i = k < 0 ? len + k : k;
        br = (br + 0.02 * d[i]) / 1.02;
        if (k >= 0) { d[i] = br * 3.5; mean += d[i]; }
      }
    }
    mean /= len;
    for (let i = 0; i < len; i++) d[i] -= mean;
  }
  return buf;
}

/**
 * Reverb impulse response: decaying stereo noise that gets darker as it fades, like a real room.
 * `seconds` is the time to fade to silence (about -60 dB).
 */
export function makeImpulse(ctx: BaseAudioContext, seconds: number, rand: () => number, opts: { preDelay?: number; brightStart?: number; brightEnd?: number } = {}): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(seconds * sr));
  const buf = ctx.createBuffer(2, len, sr);
  const pre = Math.floor((opts.preDelay ?? 0.015) * sr);
  const f0 = opts.brightStart ?? 9000;
  const f1 = opts.brightEnd ?? 1200;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const x = i / len;
      const fc = f0 * Math.pow(f1 / f0, x);
      const a = Math.exp((-2 * Math.PI * fc) / sr);
      lp = lp * a + (rand() * 2 - 1) * (1 - a);
      const env = Math.exp(-6.9 * x); // -60 dB at the end
      const fadeIn = i < pre ? 0 : Math.min(1, (i - pre) / (0.004 * sr));
      d[i] = lp * env * fadeIn;
    }
    d[len - 1] = 0;
  }
  return buf;
}

/** Soft-clip curve: perfectly clean below 70% of the ceiling, then rounds off smoothly to it. */
export function makeSoftClipCurve(ceiling: number, points = 4097): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  const knee = ceiling * 0.7;
  const room = ceiling - knee;
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1;
    const ax = Math.abs(x);
    const y = ax <= knee ? ax : knee + room * Math.tanh((ax - knee) / room);
    curve[i] = Math.sign(x) * y;
  }
  return curve;
}
