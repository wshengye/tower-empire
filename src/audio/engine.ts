/**
 * The audio engine: builds the whole mixing graph inside ANY BaseAudioContext (a live
 * AudioContext in the game, or an OfflineAudioContext in tests) and owns music, ambience and SFX.
 *
 *   music layers ─► music sum ─► music volume ─► pause low-pass ─┐
 *        └─ reverb send ─► long reverb ─┘ (and echo)             │
 *   ambience beds ─────────► ambience volume ────────────────────┤
 *   sound effects ─► SFX volume ◄─ small-room reverb             ├─► master ─► DC block ─► limiter ─► ceiling ─► speakers
 *                                                                 │
 * Nothing here touches window/document, so it is safe to import anywhere (including Node).
 */
import { Ambience } from './ambience';
import { clamp, dbToGain, makeImpulse, makeLoopNoise, makeRng, makeSoftClipCurve, makeWhiteNoise, VoicePool } from './core';
import type { Kit } from './instruments';
import { DEFAULT_SETTINGS, MIX, MUSIC, PAUSE } from './moods';
import { Music } from './music';
import { SfxPlayer } from './sfx';
import type { AudioScene, AudioSettings, PlayOptions, Sfx } from './types';

export interface EngineOptions {
  /** Random seed (fixed seeds make offline renders repeatable). */
  seed?: number;
  /** Starting volumes. */
  settings?: AudioSettings;
  /** Turn parts off (handy for testing one part on its own). Both default to true. */
  music?: boolean;
  ambience?: boolean;
}

export interface EngineStats {
  /** Voices sounding right now. */
  voices: number;
  /** Voice-pool load (pad chords count 4). */
  load: number;
  music: ReturnType<Music['debug']> | null;
  ambience: Ambience['levels'] | null;
}

export interface AudioEngine {
  readonly ctx: BaseAudioContext;
  /** Play a sound effect now (or at audio time `at`). Returns false if skipped (rate limit / no voice). */
  play(s: Sfx, opts?: PlayOptions, at?: number): boolean;
  /** Feed the game state. Call every frame; cheap. */
  update(scene: AudioScene, dtReal: number): void;
  /** Book upcoming notes. Call every ~25 ms (and it's harmless to call more often). */
  tick(): void;
  /** Apply volume settings (ramped smoothly). */
  applySettings(s: AudioSettings, rampSeconds?: number): void;
  stats(): EngineStats;
  /** Silence and disconnect everything. */
  dispose(): void;
}

/**
 * Fixed loudness calibration of the music and ambience buses (measured offline), so that the
 * user-facing MIX values in moods.ts can sit at a friendly 1.0.
 */
const MUSIC_CALIBRATION = 2.5;
const AMBIENCE_CALIBRATION = 1.8;

/** Slider position (0..1) -> gain, using MIX.volumeCurve. */
export function sliderToGain(v: number): number {
  const x = clamp(Number.isFinite(v) ? v : 0, 0, 1);
  return Math.pow(x, MIX.volumeCurve);
}

export function createAudioEngine(ctx: BaseAudioContext, opts: EngineOptions = {}): AudioEngine {
  const rand = makeRng(opts.seed ?? Math.floor(Math.random() * 0xffffffff));
  const pool = new VoicePool(MUSIC.MAX_VOICES);
  const kit: Kit = {
    ctx,
    pool,
    rand,
    white: makeWhiteNoise(ctx, 2, rand),
    pink: makeLoopNoise(ctx, 'pink', 5, 2, rand),
    brown: makeLoopNoise(ctx, 'brown', 5, 1, rand),
  };
  const gain = (v: number) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };

  // ── Master chain: volume -> DC blocker -> limiter -> make-up trim -> soft ceiling ──
  const master = gain(0);
  const dcBlock = ctx.createBiquadFilter();
  dcBlock.type = 'highpass';
  dcBlock.frequency.value = 18;
  dcBlock.Q.value = 0.7;
  const limiter = ctx.createDynamicsCompressor();
  const T = MIX.limiterThresholdDb;
  const RATIO = 12;
  limiter.threshold.value = T;
  limiter.knee.value = 1;
  limiter.ratio.value = RATIO;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  // The Web Audio compressor adds automatic make-up gain; undo it so quiet sounds stay at unity.
  const trim = gain(dbToGain(0.6 * T * (1 - 1 / RATIO)));
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = makeSoftClipCurve(dbToGain(MIX.ceilingDb));
  master.connect(dcBlock).connect(limiter).connect(trim).connect(ceiling).connect(ctx.destination);

  // ── Music bus ──
  const musicSum = gain(1);
  const musicVol = gain(0);
  const musicLP = ctx.createBiquadFilter();
  musicLP.type = 'lowpass';
  musicLP.frequency.value = 20000;
  musicLP.Q.value = 0.5;
  musicSum.connect(musicVol).connect(musicLP).connect(master);
  const musicReverb = ctx.createConvolver();
  musicReverb.buffer = makeImpulse(ctx, MIX.musicReverbSeconds, rand, { preDelay: 0.02, brightStart: 7000, brightEnd: 900 });
  const reverbSend = gain(0);
  reverbSend.connect(musicReverb).connect(musicSum);
  // Echo with darkening feedback; its output also feeds the reverb.
  const delay = ctx.createDelay(2);
  delay.delayTime.value = 0.5;
  const delaySend = gain(0);
  const fbFilter = ctx.createBiquadFilter();
  fbFilter.type = 'lowpass';
  fbFilter.frequency.value = MIX.delayBrightness;
  const feedback = gain(clamp(MIX.delayFeedback, 0, 0.8));
  const delayOut = gain(0.55);
  delaySend.connect(delay);
  delay.connect(fbFilter).connect(feedback).connect(delay);
  delay.connect(delayOut);
  delayOut.connect(musicSum);
  delayOut.connect(reverbSend);

  // ── Ambience bus ──
  const ambSum = gain(1);
  const ambVol = gain(0);
  ambSum.connect(ambVol).connect(master);

  // ── SFX bus ──
  const sfxDry = gain(1);
  const sfxVol = gain(0);
  sfxDry.connect(sfxVol).connect(master);
  const sfxReverb = ctx.createConvolver();
  sfxReverb.buffer = makeImpulse(ctx, MIX.sfxReverbSeconds, rand, { preDelay: 0.008, brightStart: 8000, brightEnd: 2000 });
  const sfxRevIn = gain(0.6);
  sfxRevIn.connect(sfxReverb).connect(sfxVol);

  const music = opts.music === false ? null : new Music(kit, { out: musicSum, reverbSend, delaySend, delay });
  const ambience = opts.ambience === false ? null : new Ambience(kit, ambSum);
  const sfx = new SfxPlayer(kit, pool, sfxDry, sfxRevIn);

  let settings: AudioSettings = { ...DEFAULT_SETTINGS, ...(opts.settings ?? {}) };
  let paused = false;
  let disposed = false;

  /** Push bus volumes (settings × pause duck) to the graph. */
  function applyBusLevels(tau: number) {
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(settings.muted ? 0 : sliderToGain(settings.master), now, tau);
    musicVol.gain.setTargetAtTime(sliderToGain(settings.music) * MIX.music * MUSIC_CALIBRATION * (paused ? PAUSE.musicLevel : 1), now, tau);
    ambVol.gain.setTargetAtTime(sliderToGain(settings.ambience) * MIX.ambience * AMBIENCE_CALIBRATION * (paused ? PAUSE.ambienceLevel : 1), now, tau);
    sfxVol.gain.setTargetAtTime(sliderToGain(settings.sfx) * MIX.sfx, now, tau);
  }
  applyBusLevels(0.01);

  return {
    ctx,

    play(name, playOpts, at) {
      if (disposed) return false;
      const t = at ?? ctx.currentTime + 0.01;
      return sfx.play(name, playOpts, t);
    },

    update(scene, dtReal) {
      if (disposed || !scene) return;
      const now = ctx.currentTime;
      const dt = clamp(Number.isFinite(dtReal) ? dtReal : 0, 0, 0.25);
      if (!!scene.paused !== paused) {
        paused = !!scene.paused;
        applyBusLevels(PAUSE.fadeSeconds / 3);
        musicLP.frequency.setTargetAtTime(paused ? PAUSE.musicLowpassHz : 20000, now, PAUSE.fadeSeconds / 3);
      }
      music?.update(scene, dt, now);
      ambience?.update(scene, dt, now);
    },

    tick() {
      if (disposed) return;
      music?.tick(ctx.currentTime);
    },

    applySettings(s, rampSeconds = 0.08) {
      settings = { ...s };
      applyBusLevels(Math.max(0.005, rampSeconds / 3));
    },

    stats() {
      const now = ctx.currentTime;
      return { voices: pool.count(now), load: pool.load(now), music: music?.debug() ?? null, ambience: ambience ? { ...ambience.levels } : null };
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      music?.dispose();
      ambience?.dispose();
      try { master.disconnect(); } catch { /* ignore */ }
    },
  };
}
