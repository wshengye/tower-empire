/**
 * Sound effects. Each recipe below builds one short sound from oscillators and filtered noise.
 * Volumes, gaps, reverb and the notes of musical effects live in SFX (moods.ts).
 *
 * Every play gets a small random pitch change (SFX_TUNING.pitchVariation), and identical effects
 * are rate-limited (SFX[name].minGapMs) so rapid repeats never pile up into a harsh noise.
 */
import { cleanupWhenDone, PRIORITY, type VoicePool } from './core';
import { panner, silentGain, type Kit } from './instruments';
import { SFX, SFX_TUNING } from './moods';
import { midiToHz, noteToMidi } from './theory';
import type { PlayOptions, Sfx } from './types';

interface FilterSpec {
  type: BiquadFilterType;
  f: number;
  /** Optional sweep: [seconds after start, frequency] points (exponential glides between them). */
  path?: [number, number][];
  q?: number;
}

interface EnvSpec {
  /** Start time (audio clock). */
  at: number;
  /** Seconds to reach the peak. */
  attack?: number;
  /** Seconds to hold the peak before fading. */
  hold?: number;
  /** Fade time constant (seconds): about 1/7 of the audible tail. */
  tau: number;
  peak: number;
}

/** Collects the nodes of one sound effect so it can clean up as a single voice. */
class Shot {
  sources: AudioScheduledSourceNode[] = [];
  nodes: AudioNode[] = [];
  gains: AudioParam[] = [];
  end = 0;
  constructor(private k: Kit, private out: AudioNode) {}

  private env(e: EnvSpec): GainNode {
    const g = silentGain(this.k.ctx);
    const att = Math.max(0.0005, e.attack ?? 0.002);
    const hold = e.hold ?? 0;
    g.gain.setValueAtTime(0, e.at);
    g.gain.linearRampToValueAtTime(e.peak, e.at + att);
    if (hold > 0) g.gain.setValueAtTime(e.peak, e.at + att + hold);
    g.gain.setTargetAtTime(0, e.at + att + hold, e.tau);
    this.gains.push(g.gain);
    this.nodes.push(g);
    return g;
  }

  private stopTime(e: EnvSpec): number {
    const t = e.at + (e.attack ?? 0.002) + (e.hold ?? 0) + e.tau * 8;
    this.end = Math.max(this.end, t);
    return t;
  }

  private filter(spec: FilterSpec, at: number): BiquadFilterNode {
    const f = this.k.ctx.createBiquadFilter();
    f.type = spec.type;
    f.Q.value = spec.q ?? 0.7;
    if (spec.path && spec.path.length) {
      f.frequency.setValueAtTime(spec.path[0][1], at + spec.path[0][0]);
      for (let i = 1; i < spec.path.length; i++) f.frequency.exponentialRampToValueAtTime(spec.path[i][1], at + spec.path[i][0]);
    } else {
      f.frequency.value = spec.f;
    }
    this.nodes.push(f);
    return f;
  }

  /** A plain oscillator tone, with an optional pitch glide to `f2` over `glide` seconds. */
  tone(o: EnvSpec & { type?: OscillatorType; f: number; f2?: number; glide?: number; filter?: FilterSpec }): void {
    const { ctx } = this.k;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f, o.at);
    if (o.f2 !== undefined) osc.frequency.exponentialRampToValueAtTime(o.f2, o.at + (o.glide ?? 0.1));
    const amp = this.env(o);
    if (o.filter) osc.connect(this.filter(o.filter, o.at)).connect(amp);
    else osc.connect(amp);
    amp.connect(this.out);
    osc.start(o.at);
    osc.stop(this.stopTime(o));
    this.sources.push(osc);
  }

  /** A 2-operator FM tone: ratio 1 = soft electric piano, 2 = bright chime, 3.5 = bell. */
  fm(o: EnvSpec & { f: number; ratio: number; index: number; indexTau?: number }): void {
    const { ctx } = this.k;
    const car = ctx.createOscillator();
    car.frequency.value = o.f;
    const mod = ctx.createOscillator();
    mod.frequency.value = o.f * o.ratio;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(o.f * o.index, o.at);
    depth.gain.setTargetAtTime(o.f * o.index * 0.1, o.at, o.indexTau ?? o.tau * 0.4);
    mod.connect(depth).connect(car.frequency);
    const amp = this.env(o);
    car.connect(amp).connect(this.out);
    const stop = this.stopTime(o);
    car.start(o.at); mod.start(o.at);
    car.stop(stop); mod.stop(stop);
    this.sources.push(car, mod);
    this.nodes.push(depth);
  }

  /** Filtered noise burst. */
  noise(o: EnvSpec & { filter: FilterSpec; color?: 'white' | 'pink' | 'brown' }): void {
    const { ctx } = this.k;
    const buf = o.color === 'pink' ? this.k.pink : o.color === 'brown' ? this.k.brown : this.k.white;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const amp = this.env(o);
    src.connect(this.filter(o.filter, o.at)).connect(amp).connect(this.out);
    src.start(o.at, this.k.rand() * buf.duration * 0.8);
    src.stop(this.stopTime(o));
    this.sources.push(src);
  }
}

type Recipe = (s: Shot, t: number, r: number, n: number[], rand: () => number) => void;

/**
 * The recipes. `t` = start time, `r` = random pitch factor (about 0.97–1.03),
 * `n` = the notes from moods.ts as frequencies (already multiplied by r).
 */
const RECIPES: Record<Sfx, Recipe> = {
  click(s, t, r) {
    s.tone({ f: 1500 * r, f2: 1050 * r, glide: 0.03, at: t, attack: 0.0015, tau: 0.012, peak: 0.4 });
    s.noise({ at: t, attack: 0.0015, tau: 0.004, peak: 0.08, filter: { type: 'bandpass', f: 3500 * r, q: 1 } });
  },

  build(s, t, r, n) {
    // The thunk: a falling sine body, a knock and a short impact of noise …
    s.tone({ f: 150 * r, f2: 52 * r, glide: 0.12, at: t, attack: 0.002, tau: 0.09, peak: 0.8 });
    s.tone({ type: 'triangle', f: 300 * r, f2: 110 * r, glide: 0.06, at: t, attack: 0.001, tau: 0.03, peak: 0.25 });
    s.noise({ at: t, attack: 0.001, tau: 0.025, peak: 0.32, filter: { type: 'lowpass', f: 1800 * r } });
    // … then a short bright sparkle.
    s.fm({ f: n[0], ratio: 2, index: 0.8, at: t + 0.06, attack: 0.002, tau: 0.16, peak: 0.15 });
    s.fm({ f: n[1] ?? n[0] * 1.5, ratio: 2, index: 0.6, at: t + 0.1, attack: 0.002, tau: 0.2, peak: 0.11 });
  },

  buildFail(s, t, _r, n) {
    const lp = { type: 'lowpass' as const, f: 900 };
    s.tone({ type: 'triangle', f: n[0], at: t, attack: 0.008, hold: 0.06, tau: 0.03, peak: 0.45, filter: lp });
    s.tone({ type: 'triangle', f: n[1] ?? n[0] * 0.84, at: t + 0.12, attack: 0.008, hold: 0.09, tau: 0.05, peak: 0.45, filter: lp });
    s.tone({ f: (n[1] ?? n[0]) / 2, at: t + 0.12, attack: 0.01, hold: 0.08, tau: 0.05, peak: 0.25 });
  },

  demolish(s, t, r, _n, rand) {
    s.tone({ f: 95 * r, f2: 38 * r, glide: 0.25, at: t, attack: 0.003, tau: 0.15, peak: 0.8 });
    s.noise({ at: t, attack: 0.004, tau: 0.17, peak: 0.42, color: 'pink', filter: { type: 'lowpass', f: 1600, path: [[0, 1600 * r], [0.5, 220 * r]], q: 0.5 } });
    // Crumble: a scatter of small debris bursts that thin out.
    for (let i = 0; i < 13; i++) {
      const at = t + 0.05 + (i / 13) * 0.7 + rand() * 0.04;
      const peak = 0.26 * (1 - i / 15) * (0.5 + rand() * 0.5);
      s.noise({ at, attack: 0.002, tau: 0.02 + rand() * 0.03, peak, filter: { type: 'bandpass', f: (400 + rand() * 1600) * r, q: 1.5 } });
    }
  },

  cash(s, t, _r, n) {
    s.noise({ at: t, attack: 0.0005, tau: 0.003, peak: 0.1, filter: { type: 'highpass', f: 6000 } });
    s.fm({ f: n[0], ratio: 2, index: 0.35, at: t, attack: 0.001, tau: 0.07, peak: 0.26 });
    s.fm({ f: n[1] ?? n[0] * 1.33, ratio: 2, index: 0.3, at: t + 0.065, attack: 0.001, tau: 0.13, peak: 0.24 });
  },

  liftDing(s, t, _r, n) {
    const second = n[1] ?? n[0] * 0.84;
    s.fm({ f: n[0], ratio: 3.5, index: 0.6, at: t, attack: 0.002, tau: 0.42, peak: 0.28 });
    s.tone({ f: n[0], at: t, attack: 0.002, tau: 0.5, peak: 0.13 });
    s.fm({ f: second, ratio: 3.5, index: 0.6, at: t + 0.32, attack: 0.002, tau: 0.6, peak: 0.27 });
    s.tone({ f: second, at: t + 0.32, attack: 0.002, tau: 0.65, peak: 0.13 });
  },

  liftDoor(s, t, r) {
    s.noise({ at: t, attack: 0.12, hold: 0.25, tau: 0.08, peak: 0.3, color: 'pink', filter: { type: 'bandpass', f: 700, path: [[0, 700 * r], [0.45, 1500 * r]], q: 1.6 } });
    s.noise({ at: t, attack: 0.1, hold: 0.3, tau: 0.08, peak: 0.25, color: 'brown', filter: { type: 'lowpass', f: 320 * r } });
    s.tone({ f: 85 * r, f2: 60 * r, glide: 0.06, at: t + 0.47, attack: 0.003, tau: 0.05, peak: 0.35 });
  },

  notice(s, t, _r, n) {
    const second = n[1] ?? n[0] * 1.5;
    s.fm({ f: n[0], ratio: 2, index: 0.5, at: t, attack: 0.003, tau: 0.3, peak: 0.24 });
    s.fm({ f: second, ratio: 2, index: 0.4, at: t + 0.11, attack: 0.003, tau: 0.45, peak: 0.21 });
    s.tone({ f: second * 2, at: t + 0.11, attack: 0.003, tau: 0.25, peak: 0.035 });
  },

  warning(s, t, _r, n) {
    const notes = [n[0], n[1] ?? n[0] * 0.84];
    notes.forEach((f, i) => {
      const at = t + i * 0.26;
      s.tone({ type: 'triangle', f, at, attack: 0.012, hold: 0.12, tau: 0.06, peak: 0.36 });
      s.tone({ type: 'sawtooth', f, at, attack: 0.012, hold: 0.12, tau: 0.06, peak: 0.07, filter: { type: 'lowpass', f: 1800 } });
    });
  },

  moveIn(s, t, _r, n) {
    n.forEach((f, i) => {
      const last = i === n.length - 1;
      s.fm({ f, ratio: 1, index: 1.2, indexTau: 0.08, at: t + i * 0.09, attack: 0.004, tau: last ? 0.42 : 0.2, peak: 0.27 });
    });
  },

  moveOut(s, t, _r, n) {
    s.fm({ f: n[0], ratio: 1, index: 0.9, at: t, attack: 0.005, tau: 0.22, peak: 0.25 });
    s.fm({ f: n[1] ?? n[0] * 0.75, ratio: 1, index: 0.7, at: t + 0.16, attack: 0.005, tau: 0.4, peak: 0.23 });
  },

  starUp(s, t, _r, n) {
    // A soft chord swells underneath …
    for (const f of n) s.tone({ type: 'triangle', f: f / 2, at: t, attack: 0.35, hold: 0.7, tau: 0.3, peak: 0.06 });
    // … a rising arpeggio of chimes …
    n.forEach((f, i) => s.fm({ f, ratio: 2, index: 0.7, at: t + i * 0.11, attack: 0.003, tau: 0.32 + i * 0.04, peak: 0.19 }));
    // … landing on the root an octave up, with a high sparkle.
    const end = t + n.length * 0.11 + 0.08;
    s.fm({ f: n[0] * 2, ratio: 1, index: 1, at: end, attack: 0.004, tau: 0.5, peak: 0.2 });
    s.fm({ f: n[0] * 4, ratio: 3.5, index: 0.5, at: end + 0.06, attack: 0.002, tau: 0.35, peak: 0.08 });
  },

  train(s, t, r) {
    // Approach rumble and a whoosh that peaks as the train arrives.
    s.noise({ at: t, attack: 1.1, hold: 0.9, tau: 0.35, peak: 0.6, color: 'brown', filter: { type: 'lowpass', f: 180 * r, q: 0.6 } });
    s.noise({ at: t, attack: 0.9, hold: 0.2, tau: 0.4, peak: 0.24, color: 'pink', filter: { type: 'bandpass', f: 300, path: [[0, 300 * r], [0.9, 1400 * r], [2.2, 450 * r]], q: 0.8 } });
    // Wheel clacks over rail joints, slowing down.
    const clacks = [0.35, 0.5, 0.78, 0.94, 1.25, 1.42, 1.8, 1.99, 2.4, 2.62];
    clacks.forEach((c, i) => {
      const shape = Math.sin(Math.PI * Math.min(1, (i + 1) / (clacks.length + 1))) * 0.9 + 0.1;
      s.tone({ f: 70 * r, f2: 48 * r, glide: 0.05, at: t + c, attack: 0.002, tau: 0.035, peak: 0.3 * shape });
      s.noise({ at: t + c, attack: 0.001, tau: 0.012, peak: 0.08 * shape, filter: { type: 'bandpass', f: 1200 * r, q: 1 } });
    });
    // A faint brake squeal, then the doors' air hiss.
    s.tone({ f: 2650 * r, f2: 2450 * r, glide: 0.8, at: t + 1.8, attack: 0.25, hold: 0.35, tau: 0.12, peak: 0.02 });
    s.noise({ at: t + 2.6, attack: 0.02, hold: 0.12, tau: 0.08, peak: 0.1, filter: { type: 'highpass', f: 3000 } });
  },

  open(s, t, _r, n) {
    // Shop-door bell: a few quick, slightly uneven rings.
    const hits: [number, number, number][] = [[0, 1, 0.22], [0.12, 1.06, 0.16], [0.21, 0.97, 0.13], [0.33, 1.03, 0.08]];
    for (const [dt, m, peak] of hits) s.fm({ f: n[0] * m, ratio: 2.76, index: 0.45, at: t + dt, attack: 0.001, tau: 0.2, peak });
  },

  close(s, t, r) {
    s.noise({ at: t, attack: 0.0005, tau: 0.006, peak: 0.3, filter: { type: 'bandpass', f: 2200 * r, q: 2 } });
    s.tone({ f: 190 * r, f2: 120 * r, glide: 0.04, at: t, attack: 0.002, tau: 0.035, peak: 0.45 });
    s.noise({ at: t + 0.045, attack: 0.0005, tau: 0.004, peak: 0.14, filter: { type: 'bandpass', f: 3200 * r, q: 2 } });
  },

  move(s, t, r) {
    s.noise({ at: t, attack: 0.14, hold: 0.04, tau: 0.08, peak: 0.6, color: 'pink', filter: { type: 'bandpass', f: 350, path: [[0, 350 * r], [0.16, 1900 * r], [0.42, 600 * r]], q: 1.1 } });
  },
};

/** Fixed loudness calibration so SFX volumes in moods.ts can stay in a friendly 0–1 range. */
const SFX_CALIBRATION = 2.8;

/** CPU weight of each effect in the voice pool (most are 1). */
const COST: Partial<Record<Sfx, number>> = { train: 2, demolish: 2, starUp: 2 };

/** Plays sound effects into the SFX bus, with rate limiting and pitch variation. */
export class SfxPlayer {
  private lastPlayed = new Map<Sfx, number>();
  /** Parsed note frequencies per effect. */
  private notes = new Map<Sfx, number[]>();

  constructor(private kit: Kit, private pool: VoicePool, private dry: AudioNode, private reverbIn: AudioNode) {
    for (const name of Object.keys(SFX) as Sfx[]) {
      const hz = (SFX[name].notes ?? []).map((nm) => noteToMidi(nm)).filter((m): m is number => m !== null).map(midiToHz);
      this.notes.set(name, hz.length ? hz : [880]);
    }
  }

  play(name: Sfx, opts: PlayOptions | undefined, at: number): boolean {
    const spec = SFX[name];
    const recipe = RECIPES[name];
    if (!spec || !recipe) return false;
    const { ctx, rand } = this.kit;
    // Rate limit: identical effects must be at least minGapMs apart.
    const gap = (spec.minGapMs ?? SFX_TUNING.minGapMs) / 1000;
    const last = this.lastPlayed.get(name);
    // (2 ms of slack so a steady stream at exactly the limit isn't halved by timer jitter.)
    if (last !== undefined && at >= last && at - last < gap - 0.002) return false;
    const vol = Math.max(0, Math.min(1, opts?.volume ?? 1)) * spec.volume * SFX_CALIBRATION;
    if (vol <= 0) return false;
    if (!this.pool.admit(at, COST[name] ?? 1, PRIORITY.sfx, ctx.currentTime)) return false;
    this.lastPlayed.set(name, at);

    const r = 1 + (rand() * 2 - 1) * SFX_TUNING.pitchVariation;
    const g = ctx.createGain();
    g.gain.value = vol;
    const p = panner(ctx, opts?.pan ?? 0);
    g.connect(p).connect(this.dry);
    const extra: AudioNode[] = [g, p];
    if (spec.reverb && spec.reverb > 0) {
      const send = ctx.createGain();
      send.gain.value = spec.reverb;
      p.connect(send).connect(this.reverbIn);
      extra.push(send);
    }
    const shot = new Shot(this.kit, g);
    recipe(shot, at, r, this.notes.get(name)!.map((f) => f * r), rand);
    cleanupWhenDone(shot.sources, [...shot.nodes, ...extra]);
    this.pool.add({ start: at, end: shot.end, cost: COST[name] ?? 1, priority: PRIORITY.sfx, gains: shot.gains, sources: shot.sources });
    return true;
  }
}
