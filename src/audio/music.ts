/**
 * Adaptive, generative ambient music.
 *
 * How it works, in plain terms:
 *  1. The music follows a *smoothed* copy of the game clock (it lags behind and can't race, so 4×
 *     speed doesn't make moods flicker).
 *  2. From that hour, MOOD_TIMELINE gives a blend of the four moods (e.g. 70% day, 30% evening).
 *     Volumes, brightness, tempo and densities glide with that blend.
 *  3. A lookahead scheduler runs on the audio clock: every ~25 ms it books the notes that fall in
 *     the next 100 ms. Chords only change on bar lines, using the strongest mood's progressions.
 *  4. Layers (bass, arpeggio, drums, counter-melody) fade in as the tower grows (see LAYERS).
 * Notes are chosen by simple random rules (stepwise piano walks, chord-tone bells, short
 * counter-melody phrases), so every play-through is new and nothing is copied from existing music.
 */
import { clamp, ParamPusher } from './core';
import { bell, epiano, kick, lead, noiseHit, padChord, pluck, subBass, type Kit } from './instruments';
import { INSTRUMENTS, LAYERS, MIX, MOOD_TIMELINE, MOODS, MUSIC, type LayerName, type MoodName } from './moods';
import { chordPitchClasses, isChordTone, melodyPool, midiToHz, noteAtOrAbove, noteToMidi, parseChord, pitchClass, SCALES, voiceChord, type Chord } from './theory';
import type { AudioScene } from './types';

export const MOOD_NAMES: MoodName[] = ['dawn', 'day', 'evening', 'night'];
export const LAYER_NAMES: LayerName[] = ['pad', 'piano', 'bell', 'bass', 'arp', 'drums', 'counter'];
type GrowLayer = keyof typeof LAYERS;
const GROW_LAYERS = Object.keys(LAYERS) as GrowLayer[];

/** How far ahead (seconds) the scheduler books notes. */
const LOOKAHEAD = 0.1;
/** How often (seconds) slowly-changing mix values are sent to the audio graph. */
const PUSH_INTERVAL = 0.25;

export type MoodWeights = Record<MoodName, number>;

/** Blend of moods at an hour (0..24), from MOOD_TIMELINE. The weights add up to 1. */
export function moodWeightsAt(hour: number, out: MoodWeights = { dawn: 0, day: 0, evening: 0, night: 0 }): MoodWeights {
  out.dawn = out.day = out.evening = out.night = 0;
  const tl = MOOD_TIMELINE;
  const h = ((hour % 24) + 24) % 24;
  for (let i = 0; i < tl.length - 1; i++) {
    const a = tl[i], b = tl[i + 1];
    if (h >= a.hour && h <= b.hour) {
      const span = b.hour - a.hour;
      const x = span > 0 ? (h - a.hour) / span : 0;
      const s = x * x * (3 - 2 * x);
      out[a.mood] += 1 - s;
      out[b.mood] += s;
      return out;
    }
  }
  out[tl.length ? tl[tl.length - 1].mood : 'day'] = 1;
  return out;
}

/** Is a growth layer unlocked for this tower? (population OR star rank) */
export function layerUnlocked(layer: GrowLayer, population: number, stars: number): boolean {
  const req = LAYERS[layer];
  return population >= req.population || stars >= req.stars;
}

/** Signed shortest distance between two clock hours, in -12..12. */
function hourDelta(target: number, current: number): number {
  return ((((target - current) % 24) + 36) % 24) - 12;
}

// Parsed chords, cached by name. Unreadable names are skipped (npm test reports them).
const chordCache = new Map<string, Chord | null>();
function chordOf(name: string): Chord | null {
  if (!chordCache.has(name)) chordCache.set(name, parseChord(name));
  return chordCache.get(name) ?? null;
}
function progressionsOf(mood: MoodName): Chord[][] {
  const out: Chord[][] = [];
  for (const p of MOODS[mood].progressions) {
    const chords = p.map(chordOf).filter((c): c is Chord => c !== null);
    if (chords.length) out.push(chords);
  }
  if (!out.length) out.push([parseChord('D')!]);
  return out;
}
function midiOr(name: string, fallback: number): number {
  return noteToMidi(name) ?? fallback;
}

/** Audio-graph handles the music needs from the engine. */
export interface MusicWiring {
  /** Where finished music goes (before volume, pause duck and low-pass). */
  out: AudioNode;
  /** Shared music reverb send (its gain follows the mood's reverb amount). */
  reverbSend: GainNode;
  /** Echo send (its gain follows the mood's delay amount) and the delay line itself. */
  delaySend: GainNode;
  delay: DelayNode;
}

interface LayerBus { input: GainNode }

export class Music {
  private layers = {} as Record<LayerName, LayerBus>;
  private padFilter: BiquadFilterNode;
  private vibrato: GainNode;
  private lfos: OscillatorNode[] = [];
  private push = new ParamPusher();

  // ── Smoothed inputs ──
  private started = false;
  private hour = 12;
  private weights: MoodWeights = { dawn: 0, day: 1, evening: 0, night: 0 };
  private targetWeights: MoodWeights = { dawn: 0, day: 0, evening: 0, night: 0 };
  private grow: Record<GrowLayer, number> = { bass: 0, arp: 0, drums: 0, counter: 0 };
  private pushTimer = 0;
  private firstPush = true;
  /** Current effective level of each layer (0 = silent), refreshed at PUSH_INTERVAL. */
  private level: Record<LayerName, number> = { pad: 0, piano: 0, bell: 0, bass: 0, arp: 0, drums: 0, counter: 0 };
  /** Which mood's pattern each patterned layer uses (the mood contributing most to that layer). */
  private patternMood: Record<'bass' | 'arp' | 'drums', MoodName> = { bass: 'day', arp: 'day', drums: 'day' };
  private blended = { tempo: 80, swing: 0, pianoDensity: 0.1, pianoChordChance: 0.1, pianoTone: 1, bellDensity: 0.1, counterChance: 0.1 };

  // ── Scheduler state ──
  private nextStep = 0;
  private step = 0;
  private stepDur = 60 / 80 / 4;
  private swing = 0;
  private harmonic: MoodName = 'day';
  private prog: Chord[] = [];
  private progPos = 0;
  private chordBarsLeft = 0;
  private chord: Chord = parseChord('D')!;
  private voicing: number[] = [];
  private keyPc = 2;
  private scale: number[] = SCALES.major;
  private pianoPool: number[] = [];
  private lastPiano = -1;
  private phraseLeft = 4;
  private pianoRest = 0;
  private counterRest = 0;
  private bars = 0;

  // Note ranges (MIDI numbers), read from moods.ts.
  private range = {
    pad: [midiOr(INSTRUMENTS.pad.range[0], 55), midiOr(INSTRUMENTS.pad.range[1], 76)],
    piano: [midiOr(INSTRUMENTS.piano.range[0], 57), midiOr(INSTRUMENTS.piano.range[1], 86)],
    bell: [midiOr(INSTRUMENTS.bell.range[0], 74), midiOr(INSTRUMENTS.bell.range[1], 93)],
    bass: [midiOr(INSTRUMENTS.bass.range[0], 36), midiOr(INSTRUMENTS.bass.range[1], 47)],
    arp: [midiOr(INSTRUMENTS.arp.range[0], 55), midiOr(INSTRUMENTS.arp.range[1], 81)],
    counter: [midiOr(INSTRUMENTS.counter.range[0], 69), midiOr(INSTRUMENTS.counter.range[1], 88)],
  };

  constructor(private kit: Kit, private wire: MusicWiring) {
    const { ctx } = kit;
    // One bus per layer: notes -> input (layer volume) -> dry out + reverb send + echo send.
    for (const name of LAYER_NAMES) {
      const input = ctx.createGain();
      input.gain.value = 0;
      input.connect(wire.out);
      const spec = INSTRUMENTS[name];
      if (spec.reverb > 0) {
        const s = ctx.createGain();
        s.gain.value = spec.reverb;
        input.connect(s).connect(wire.reverbSend);
      }
      if (spec.delay > 0) {
        const s = ctx.createGain();
        s.gain.value = spec.delay;
        input.connect(s).connect(wire.delaySend);
      }
      this.layers[name] = { input };
    }
    // The pad shares one low-pass filter whose brightness slowly "breathes" with an LFO.
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.Q.value = 0.6;
    this.padFilter.frequency.value = 1000;
    this.padFilter.connect(this.layers.pad.input);
    const padLfo = ctx.createOscillator();
    padLfo.frequency.value = INSTRUMENTS.pad.lfoRate;
    const padLfoDepth = ctx.createGain();
    padLfoDepth.gain.value = INSTRUMENTS.pad.lfoDepth;
    padLfo.connect(padLfoDepth).connect(this.padFilter.frequency);
    // Gentle vibrato shared by every counter-melody note (in cents).
    const vib = ctx.createOscillator();
    vib.frequency.value = 4.6;
    this.vibrato = ctx.createGain();
    this.vibrato.gain.value = 8;
    vib.connect(this.vibrato);
    padLfo.start();
    vib.start();
    this.lfos.push(padLfo, vib);
  }

  // ───────────────────────────────────────────────────────────────────────────
  //  Per-frame update (cheap): smooth the inputs, push mix values 4× a second
  // ───────────────────────────────────────────────────────────────────────────

  update(scene: AudioScene, dt: number, now: number): void {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.25);
    const hour = Number.isFinite(scene.hour) ? scene.hour : 12;
    if (!this.started) {
      this.started = true;
      this.hour = ((hour % 24) + 24) % 24;
      moodWeightsAt(this.hour, this.weights);
      for (const l of GROW_LAYERS) this.grow[l] = layerUnlocked(l, scene.population, scene.stars) ? 1 : 0;
      this.nextStep = now + 0.05;
      this.step = 0;
      this.pushTimer = 0;
    } else {
      // 1. Follow the game hour with a lag, a speed limit, and a snap for big jumps.
      const d = hourDelta(hour, this.hour);
      if (Math.abs(d) > MUSIC.SNAP_HOURS) this.hour = ((hour % 24) + 24) % 24;
      else {
        const maxMove = MUSIC.MAX_HOURS_PER_SECOND * dt;
        const move = clamp(d * (1 - Math.exp(-dt / MUSIC.HOUR_LAG_SECONDS)), -maxMove, maxMove);
        this.hour = (((this.hour + move) % 24) + 24) % 24;
      }
      // 2. Ease the mood blend toward the timeline's blend for that hour.
      moodWeightsAt(this.hour, this.targetWeights);
      const a = 1 - Math.exp(-dt / MUSIC.MOOD_FADE_SECONDS);
      for (const m of MOOD_NAMES) this.weights[m] += (this.targetWeights[m] - this.weights[m]) * a;
      // 3. Fade growth layers in or out.
      const g = 1 - Math.exp(-dt / MUSIC.LAYER_FADE_SECONDS);
      for (const l of GROW_LAYERS) {
        const target = layerUnlocked(l, scene.population, scene.stars) ? 1 : 0;
        this.grow[l] += (target - this.grow[l]) * g;
      }
    }
    this.pushTimer -= dt;
    if (this.pushTimer <= 0) {
      this.pushTimer = PUSH_INTERVAL;
      this.pushParams(now);
    }
  }

  /** Weighted average of a per-mood number using the current blend. */
  private blend(pick: (m: (typeof MOODS)[MoodName]) => number): number {
    let s = 0;
    for (const m of MOOD_NAMES) s += this.weights[m] * pick(MOODS[m]);
    return s;
  }

  private pushParams(now: number): void {
    const tau = this.firstPush ? MUSIC.START_FADE_SECONDS / 3 : PUSH_INTERVAL;
    this.firstPush = false;
    for (const name of LAYER_NAMES) {
      const growth = name in this.grow ? this.grow[name as GrowLayer] : 1;
      const v = this.blend((m) => m.levels[name]) * growth * INSTRUMENTS[name].gain;
      this.level[name] = v;
      this.push.set(this.layers[name].input.gain, v, now, tau);
    }
    this.push.set(this.padFilter.frequency, this.blend((m) => m.padBrightness), now, 1.5);
    this.push.set(this.wire.reverbSend.gain, this.blend((m) => m.reverb) * MIX.musicReverb, now, 1.5);
    this.push.set(this.wire.delaySend.gain, this.blend((m) => m.delay), now, 1.5);
    const b = this.blended;
    b.tempo = Math.max(30, this.blend((m) => m.tempo));
    b.swing = clamp(this.blend((m) => m.swing), 0, 0.6);
    b.pianoDensity = this.blend((m) => m.pianoDensity);
    b.pianoChordChance = this.blend((m) => m.pianoChordChance);
    b.pianoTone = Math.max(0, this.blend((m) => m.pianoTone));
    b.bellDensity = this.blend((m) => m.bellDensity);
    b.counterChance = this.blend((m) => m.counterChance);
    for (const layer of ['bass', 'arp', 'drums'] as const) {
      let best: MoodName = this.patternMood[layer];
      let bestV = -1;
      for (const m of MOOD_NAMES) {
        const v = this.weights[m] * MOODS[m].levels[layer];
        if (v > bestV) { bestV = v; best = m; }
      }
      this.patternMood[layer] = best;
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  //  Lookahead scheduler (call every ~25 ms)
  // ───────────────────────────────────────────────────────────────────────────

  tick(now: number): void {
    if (!this.started) return;
    // After a stall (tab busy, context resumed late) skip ahead instead of firing a burst of notes.
    if (this.nextStep < now - 0.25) { this.nextStep = now + 0.05; this.step = 0; }
    const horizon = now + LOOKAHEAD;
    let guard = 64;
    while (this.nextStep < horizon && guard-- > 0) {
      if (this.step === 0) this.startBar(this.nextStep);
      this.playStep(this.step, this.nextStep);
      this.nextStep += this.stepDur;
      this.step = (this.step + 1) % 16;
    }
  }

  private startBar(t: number): void {
    this.bars++;
    // Tempo and swing are fixed for the whole bar so beats stay even.
    this.stepDur = 60 / this.blended.tempo / 4;
    this.swing = this.blended.swing;
    this.wire.delay.delayTime.setTargetAtTime(clamp((MIX.delayBeats * 60) / this.blended.tempo, 0.05, 1.9), t, 1.5);
    if (this.chordBarsLeft <= 0) this.changeChord(t);
    this.chordBarsLeft--;
    if (this.pianoRest > 0) this.pianoRest--;
    this.planBells(t);
    this.planCounter(t);
  }

  private dominantMood(): MoodName {
    let best: MoodName = 'day';
    let bestW = -1;
    for (const m of MOOD_NAMES) if (this.weights[m] > bestW) { bestW = this.weights[m]; best = m; }
    return best;
  }

  private pickProgression(): void {
    const all = progressionsOf(this.harmonic);
    let next = all[Math.floor(this.kit.rand() * all.length)];
    if (all.length > 1 && next === this.prog) next = all[(all.indexOf(next) + 1) % all.length];
    this.prog = next;
  }

  /** Move to the next chord (always on a bar line) and start its pad. */
  private changeChord(t: number): void {
    const dom = this.dominantMood();
    if (dom !== this.harmonic || !this.prog.length) {
      this.harmonic = dom;
      this.pickProgression();
      this.progPos = 0;
      const sc = MOODS[dom].scale;
      this.keyPc = pitchClass(sc.root) ?? 2;
      this.scale = SCALES[sc.mode] ?? SCALES.major;
    } else if (this.progPos >= this.prog.length) {
      if (this.kit.rand() < MUSIC.NEW_PROGRESSION_CHANCE) this.pickProgression();
      this.progPos = 0;
    }
    this.chord = this.prog[this.progPos++ % this.prog.length];
    const mood = MOODS[this.harmonic];
    this.chordBarsLeft = Math.max(1, Math.round(mood.barsPerChord));
    const dur = this.chordBarsLeft * 16 * this.stepDur;

    // Pad: a bass note plus smoothly voice-led upper notes.
    const [lo, hi] = this.range.pad;
    this.voicing = voiceChord(this.chord, this.voicing, lo, hi, INSTRUMENTS.pad.maxNotes);
    const padBass = noteAtOrAbove(this.chord.bass, lo - 12);
    padChord(this.kit, this.padFilter, t, [padBass, ...this.voicing], 0.3, dur + 0.05, mood.padAttack, mood.padRelease, INSTRUMENTS.pad.detuneCents, hz);

    this.pianoPool = melodyPool(this.chord, this.keyPc, this.scale, this.range.piano[0], this.range.piano[1]);
  }

  /** Swing pushes off-beat eighths (and sixteenths) a little later. */
  private swingOffset(step: number): number {
    if (step % 4 === 2) return this.swing * this.stepDur;
    if (step % 2 === 1) return this.swing * 0.5 * this.stepDur;
    return 0;
  }

  private human(t: number, amount = 1): number {
    const j = (this.kit.rand() - 0.5) * 2 * (MUSIC.HUMANIZE_MS / 1000) * amount;
    return Math.max(this.kit.ctx.currentTime, t + j);
  }

  private vel(v: number): number {
    return clamp(v * (1 + (this.kit.rand() * 2 - 1) * MUSIC.HUMANIZE_VELOCITY), 0.05, 1);
  }

  private playStep(step: number, t: number): void {
    const st = t + this.swingOffset(step);
    const L = this.level;
    if (L.bass > 0.01) this.playBass(step, st);
    if (L.arp > 0.01) this.playArp(step, st);
    if (L.drums > 0.01) this.playDrums(step, st);
    if (L.piano > 0.01 && step % 2 === 0 && this.pianoRest === 0) this.maybePiano(step, st);
  }

  private patternChar(pattern: string, step: number): string {
    return pattern.length ? pattern[step % pattern.length] : '.';
  }

  private playBass(step: number, t: number): void {
    const pat = MOODS[this.patternMood.bass].patterns.bass;
    const ch = this.patternChar(pat, step);
    if (ch === '.') return;
    const [lo] = this.range.bass;
    const root = noteAtOrAbove(this.chord.bass, lo);
    const midi = ch === '5' ? root + 7 : ch === '8' ? root + 12 : root;
    // Hold the note until the next bass note in the pattern (or the end of the bar).
    let len = 1;
    while (step + len < 16 && this.patternChar(pat, step + len) === '.') len++;
    subBass(this.kit, this.layers.bass.input, this.human(t, 0.5), hz(midi), this.vel(0.9), len * this.stepDur * 0.92);
  }

  private playArp(step: number, t: number): void {
    const ch = this.patternChar(MOODS[this.patternMood.arp].patterns.arp, step);
    const k = ch.charCodeAt(0) - 48;
    if (k < 0 || k > 9) return;
    // A ladder of chord tones across the arp range; digit 0 = the chord tone nearest the bottom.
    const [lo, hi] = this.range.arp;
    const pcs = chordPitchClasses(this.chord);
    const ladder: number[] = [];
    for (let n = lo; n <= hi; n++) if (pcs.includes(((n % 12) + 12) % 12)) ladder.push(n);
    if (!ladder.length) return;
    const start = Math.max(0, ladder.findIndex((n) => n >= lo + 3));
    const midi = ladder[Math.min(ladder.length - 1, start + k)];
    const accent = step % 4 === 0 ? 1 : 0.75;
    pluck(this.kit, this.layers.arp.input, this.human(t, 0.6), hz(midi), this.vel(0.8 * accent), {
      brightness: INSTRUMENTS.arp.brightness,
      decay: 0.35 + this.stepDur,
      pan: step % 8 < 4 ? -0.3 : 0.3,
    });
  }

  private playDrums(step: number, t: number): void {
    const pats = MOODS[this.patternMood.drums].patterns;
    const d = INSTRUMENTS.drums;
    const out = this.layers.drums.input;
    const k = this.patternChar(pats.kick, step);
    if (k !== '.') kick(this.kit, out, this.human(t, 0.3), this.vel((k === 'o' ? 0.55 : 1) * d.kick));
    const h = this.patternChar(pats.hat, step);
    const ghost = h === '.' && step % 2 === 1 && this.kit.rand() < 0.06;
    if (h !== '.' || ghost) {
      const v = ghost ? 0.3 : h === 'o' ? 0.55 : 1;
      noiseHit(this.kit, out, this.human(t, 0.5), { type: 'highpass', freq: 7500, q: 0.7, peak: 0.45 * this.vel(v) * d.hat, attack: 0.001, tau: 0.022 });
    }
    const b = this.patternChar(pats.brush, step);
    if (b !== '.') {
      noiseHit(this.kit, out, this.human(t, 0.5), { type: 'bandpass', freq: 2300, q: 0.6, peak: 0.3 * this.vel(b === 'o' ? 0.55 : 1) * d.brush, attack: 0.006, tau: 0.075 });
    }
  }

  /** Piano: a gentle random walk through notes that suit the chord, breathing between phrases. */
  private maybePiano(step: number, t: number): void {
    const accent = step % 8 === 0 ? 1.5 : step % 4 === 0 ? 1 : 0.6;
    if (this.kit.rand() >= this.blended.pianoDensity * accent) return;
    const pool = this.pianoPool;
    if (!pool.length) return;
    const r = this.kit.rand();
    let idx = nearestIndex(pool, this.lastPiano < 0 ? (pool[0] + pool[pool.length - 1]) / 2 : this.lastPiano);
    const move = r < 0.08 ? -3 : r < 0.24 ? -2 : r < 0.5 ? -1 : r < 0.55 ? 0 : r < 0.81 ? 1 : r < 0.94 ? 2 : 3;
    // Drift back toward the middle of the range so the melody doesn't wander off.
    const pull = (idx - pool.length / 2) / pool.length;
    idx = clamp(idx + move - Math.round(pull * 2 * this.kit.rand()), 0, pool.length - 1);
    // On strong beats, land on a chord tone.
    if (step % 8 === 0 && !isChordTone(this.chord, pool[idx])) idx = nearestChordToneIndex(pool, idx, this.chord);
    const midi = pool[idx];
    this.lastPiano = midi;
    const beats = 1 + Math.floor(this.kit.rand() * 3);
    const dur = beats * 4 * this.stepDur;
    const v = this.vel((0.55 + this.kit.rand() * 0.2) * (step % 8 === 0 ? 1 : 0.85));
    const when = this.human(t);
    const opts = { decay: INSTRUMENTS.piano.decay, brightness: INSTRUMENTS.piano.brightness * this.blended.pianoTone, pan: (this.kit.rand() - 0.5) * 0.5 };
    epiano(this.kit, this.layers.piano.input, when, hz(midi), v, dur, opts);
    if (this.kit.rand() < this.blended.pianoChordChance) {
      // Add one or two chord tones below for a soft dyad or triad.
      const below = pool.filter((n) => n < midi - 2 && n >= midi - 10 && isChordTone(this.chord, n));
      const extra = below.slice(-2);
      for (const n of extra) epiano(this.kit, this.layers.piano.input, when + 0.012, hz(n), v * 0.7, dur, opts);
    }
    if (--this.phraseLeft <= 0) {
      this.pianoRest = randInt(this.kit.rand, MUSIC.PIANO_REST_BARS);
      this.phraseLeft = randInt(this.kit.rand, MUSIC.PIANO_PHRASE_NOTES);
    }
  }

  /** Bells: now and then, one or two chord tones up high somewhere in this bar. */
  private planBells(barStart: number): void {
    if (this.level.bell < 0.01 || this.kit.rand() >= this.blended.bellDensity) return;
    const [lo, hi] = this.range.bell;
    const pcs = chordPitchClasses(this.chord);
    const tones: number[] = [];
    for (let n = lo; n <= hi; n++) if (pcs.includes(n % 12)) tones.push(n);
    if (!tones.length) return;
    const count = this.kit.rand() < 0.35 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const s = Math.floor(this.kit.rand() * 8) * 2;
      const midi = tones[Math.floor(this.kit.rand() * tones.length)];
      const t = this.human(barStart + s * this.stepDur + this.swingOffset(s));
      bell(this.kit, this.layers.bell.input, t, hz(midi), this.vel(0.65), { decay: INSTRUMENTS.bell.decay, pan: this.kit.rand() * 1.2 - 0.6 });
    }
  }

  /** Counter-melody: a short phrase of 3–5 notes in one bar, stepping through the scale. */
  private planCounter(barStart: number): void {
    if (this.level.counter < 0.01) return;
    if (this.counterRest > 0) { this.counterRest--; return; }
    if (this.kit.rand() >= this.blended.counterChance) return;
    const rhythms = [[0, 4, 6, 8], [0, 3, 6, 10, 12], [2, 4, 8, 12], [0, 6, 8, 12, 14], [0, 2, 4, 8], [4, 6, 8]];
    const onsets = rhythms[Math.floor(this.kit.rand() * rhythms.length)];
    const [lo, hi] = this.range.counter;
    const pool = melodyPool(this.chord, this.keyPc, this.scale, lo, hi);
    if (pool.length < 3) return;
    let idx = nearestChordToneIndex(pool, Math.floor(pool.length * (0.3 + this.kit.rand() * 0.4)), this.chord);
    let dir = this.kit.rand() < 0.5 ? 1 : -1;
    const side = this.kit.rand() < 0.5 ? -0.25 : 0.25;
    for (let i = 0; i < onsets.length; i++) {
      if (i > 0) {
        if (this.kit.rand() < 0.25) dir = -dir;
        idx += dir * (this.kit.rand() < 0.7 ? 1 : 2);
        if (idx < 0 || idx >= pool.length) { dir = -dir; idx = clamp(idx, 0, pool.length - 1); }
      }
      const last = i === onsets.length - 1;
      if (last) idx = nearestChordToneIndex(pool, idx, this.chord);
      const s = onsets[i];
      const len = last ? 16 - s + 2 : onsets[i + 1] - s;
      const t = this.human(barStart + s * this.stepDur + this.swingOffset(s));
      lead(this.kit, this.layers.counter.input, t, hz(pool[idx]), this.vel(last ? 0.6 : 0.7), len * this.stepDur * 0.95, this.vibrato, side);
    }
    this.counterRest = 1 + (this.kit.rand() < 0.5 ? 1 : 0);
  }

  /** Snapshot for debugging and tests. */
  debug() {
    return {
      hour: this.hour,
      weights: { ...this.weights },
      levels: { ...this.level },
      harmonicMood: this.harmonic,
      chord: this.chord.name,
      tempo: this.blended.tempo,
      bars: this.bars,
    };
  }

  dispose(): void {
    for (const o of this.lfos) { try { o.stop(); o.disconnect(); } catch { /* ignore */ } }
    for (const name of LAYER_NAMES) this.layers[name].input.disconnect();
    this.padFilter.disconnect();
    this.vibrato.disconnect();
  }
}

/** Frequency for a MIDI note, with the global TRANSPOSE applied. */
function hz(midi: number): number {
  return midiToHz(midi + MUSIC.TRANSPOSE);
}

function randInt(rand: () => number, [lo, hi]: [number, number]): number {
  return lo + Math.floor(rand() * (hi - lo + 1));
}

function nearestIndex(pool: number[], midi: number): number {
  let best = 0;
  for (let i = 1; i < pool.length; i++) if (Math.abs(pool[i] - midi) < Math.abs(pool[best] - midi)) best = i;
  return best;
}

function nearestChordToneIndex(pool: number[], idx: number, chord: Chord): number {
  for (let d = 0; d < pool.length; d++) {
    if (idx - d >= 0 && isChordTone(chord, pool[idx - d])) return idx - d;
    if (idx + d < pool.length && isChordTone(chord, pool[idx + d])) return idx + d;
  }
  return clamp(idx, 0, pool.length - 1);
}

