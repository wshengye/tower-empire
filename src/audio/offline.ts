/**
 * Offline rendering for tests and listening checks (browser only: needs OfflineAudioContext).
 *
 * It drives the real engine exactly like the game does: the render pauses every `step` seconds
 * (OfflineAudioContext.suspend), feeds update() + tick(), fires any sound effects due, then resumes.
 *
 *   const { buffer } = await renderOffline({ seconds: 60, scene: { ...scene, hour: 12 } });
 */
import { createAudioEngine } from './engine';
import { DEFAULT_SETTINGS } from './moods';
import type { AudioScene, AudioSettings, Sfx } from './types';

export interface OfflineRenderOptions {
  seconds: number;
  sampleRate?: number;
  seed?: number;
  /** Scene fed to update() each step (or a function of time). Omit for SFX-only renders. */
  scene?: AudioScene | ((t: number) => AudioScene);
  settings?: Partial<AudioSettings>;
  music?: boolean;
  ambience?: boolean;
  /** Sound effects to fire at given times (seconds). */
  sfx?: { name: Sfx; at: number; pan?: number; volume?: number }[];
  /** Control step in seconds (default 0.025, like the live scheduler timer). */
  step?: number;
  /** Called after every control step with the engine snapshot (for probing behaviour over time). */
  onStep?: (t: number, stats: ReturnType<ReturnType<typeof createAudioEngine>['stats']>) => void;
}

export interface OfflineRenderResult {
  buffer: AudioBuffer;
  /** Voices sounding at each control step. */
  voices: number[];
  /** Voice-pool load at each control step. */
  load: number[];
  stepSeconds: number;
  /** Engine snapshot at the end. */
  stats: ReturnType<ReturnType<typeof createAudioEngine>['stats']>;
  /** Milliseconds it took to build the engine (noise + reverb generation). */
  buildMs: number;
  /** Which sound effects were actually played (false = rate-limited or no voice). */
  played: boolean[];
}

export const DEFAULT_SCENE: AudioScene = {
  hour: 12, night: 0, paused: false, speed: 1, population: 0, stars: 1, zoom: 120, crowd: 0.3, underground: false,
};

export async function renderOffline(o: OfflineRenderOptions): Promise<OfflineRenderResult> {
  const sr = o.sampleRate ?? 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(o.seconds * sr), sr);
  const t0 = performance.now();
  const engine = createAudioEngine(ctx, {
    seed: o.seed ?? 1,
    settings: { ...DEFAULT_SETTINGS, ...(o.settings ?? {}) },
    music: o.music,
    ambience: o.ambience,
  });
  const buildMs = performance.now() - t0;
  const step = o.step ?? 0.025;
  const sceneAt = typeof o.scene === 'function' ? o.scene : o.scene ? () => o.scene as AudioScene : null;
  const pending = [...(o.sfx ?? [])].map((e, i) => ({ ...e, i })).sort((a, b) => a.at - b.at);
  const played: boolean[] = new Array(pending.length).fill(false);
  const voices: number[] = [];
  const load: number[] = [];

  const control = (t: number) => {
    const sc = sceneAt?.(t);
    if (sc) {
      engine.update(sc, step);
      engine.tick();
    }
    while (pending.length && pending[0].at <= t + 1e-6) {
      const e = pending.shift()!;
      played[e.i] = engine.play(e.name, { pan: e.pan, volume: e.volume });
    }
    const s = engine.stats();
    voices.push(s.voices);
    load.push(s.load);
    o.onStep?.(t, s);
  };

  control(0);
  const steps = Math.floor(o.seconds / step);
  for (let i = 1; i < steps; i++) {
    ctx.suspend(i * step).then(() => {
      control(ctx.currentTime);
      return ctx.resume();
    }).catch(() => { /* two steps landed on the same render block; skip */ });
  }
  const buffer = await ctx.startRendering();
  return { buffer, voices, load, stepSeconds: step, stats: engine.stats(), buildMs, played };
}
