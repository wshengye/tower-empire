/**
 * Tower Empire audio: the public API the game uses.
 *
 *   import { audio } from './audio';
 *   window.addEventListener('pointerdown', () => audio.unlock());   // first gesture (iOS-safe)
 *   audio.update(scene, dtReal);                                      // every animation frame
 *   audio.play('build', { pan: -0.3 });                               // sound effects
 *
 * Everything is synthesised live with the Web Audio API. Tuning lives in ./moods.ts.
 *
 * Safe to import in Node/Vitest: nothing touches window, document or AudioContext until unlock().
 * If Web Audio is unavailable, every call is a silent no-op.
 */
import { createAudioEngine, type AudioEngine } from './engine';
import { DEFAULT_SETTINGS } from './moods';
import type { AudioScene, AudioSettings, Sfx } from './types';

export type { AudioScene, AudioSettings, Sfx } from './types';

export interface AudioApi {
  /** Call on the first user gesture: creates/resumes the AudioContext (iOS-safe). Safe to call repeatedly. */
  unlock(): void;
  /** Play a sound effect. pan -1..1, volume 0..1 multiplier. Ignored before unlock(), while muted or hidden. */
  play(s: Sfx, opts?: { pan?: number; volume?: number }): void;
  /** Feed the game state every animation frame. Cheap. */
  update(scene: AudioScene, dtReal: number): void;
  /** Current volume settings (a new frozen object after each change). */
  readonly settings: AudioSettings;
  /** Change settings; persisted to localStorage under 'tower-empire:audio'. */
  setSettings(p: Partial<AudioSettings>): void;
  /** Subscribe to settings changes (also fires once when audio becomes unlocked). Returns unsubscribe. */
  onChange(fn: () => void): () => void;
  /** True once unlock() has created a working audio context. */
  readonly unlocked: boolean;
}

const STORAGE_KEY = 'tower-empire:audio';
/** How often the note scheduler runs (ms). Notes themselves are timed on the audio clock. */
const SCHEDULER_MS = 25;

let ctx: AudioContext | null = null;
let engine: AudioEngine | null = null;
let settings: AudioSettings = Object.freeze({ ...DEFAULT_SETTINGS });
let loaded = false;
let timer: ReturnType<typeof setInterval> | null = null;
let muteTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    const s = (globalThis as { localStorage?: Storage }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

function sanitize(p: Partial<AudioSettings>, base: AudioSettings): AudioSettings {
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
  return {
    master: num(p.master, base.master),
    music: num(p.music, base.music),
    sfx: num(p.sfx, base.sfx),
    ambience: num(p.ambience, base.ambience),
    muted: typeof p.muted === 'boolean' ? p.muted : base.muted,
  };
}

/** Load saved settings on first use (never at import time). */
function loadSettings(): void {
  if (loaded) return;
  loaded = true;
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (raw) settings = Object.freeze(sanitize(JSON.parse(raw) as Partial<AudioSettings>, DEFAULT_SETTINGS));
  } catch { /* corrupt or unavailable storage: keep defaults */ }
}

function saveSettings(): void {
  try { storage()?.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage full or blocked */ }
}

function notify(): void {
  for (const fn of [...listeners]) { try { fn(); } catch (e) { console.error(e); } }
}

function pageHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/** Resume the context unless muted or the page is hidden. */
function resumeIfAllowed(): void {
  if (!ctx || settings.muted || pageHidden()) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => { /* needs another gesture */ });
}

function onVisibility(): void {
  if (!ctx) return;
  if (pageHidden()) ctx.suspend().catch(() => {});
  else resumeIfAllowed();
}

export const audio: AudioApi = {
  unlock() {
    loadSettings();
    if (!ctx) {
      const Ctor = audioContextCtor();
      if (!Ctor) return;
      try {
        try { ctx = new Ctor({ latencyHint: 'interactive' }); } catch { ctx = new Ctor(); }
        engine = createAudioEngine(ctx, { settings });
      } catch (e) {
        console.warn('[audio] Web Audio unavailable:', e);
        try { void ctx?.close(); } catch { /* ignore */ }
        ctx = null;
        engine = null;
        return;
      }
      // iOS: play one silent sample inside the gesture so output is fully unlocked.
      try {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
      } catch { /* ignore */ }
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
      timer = setInterval(() => {
        if (engine && ctx && ctx.state === 'running') engine.tick();
      }, SCHEDULER_MS);
      if (settings.muted) ctx.suspend().catch(() => {});
      notify();
    }
    resumeIfAllowed();
  },

  play(s, opts) {
    // Only while sound is actually running: never queue stale effects for later.
    if (!engine || !ctx || ctx.state !== 'running' || settings.muted) return;
    try { engine.play(s, opts); } catch (e) { console.warn('[audio] play failed', e); }
  },

  update(scene, dtReal) {
    if (!engine || !ctx || ctx.state !== 'running') return;
    try {
      engine.update(scene, dtReal);
      engine.tick();
    } catch (e) { console.warn('[audio] update failed', e); }
  },

  get settings() {
    loadSettings();
    return settings;
  },

  setSettings(p) {
    loadSettings();
    const next = sanitize(p ?? {}, settings);
    const changed = (Object.keys(next) as (keyof AudioSettings)[]).some((k) => next[k] !== settings[k]);
    if (!changed) return;
    const wasMuted = settings.muted;
    settings = Object.freeze(next);
    saveSettings();
    if (engine && ctx) {
      if (muteTimer) { clearTimeout(muteTimer); muteTimer = null; }
      if (wasMuted && !settings.muted) resumeIfAllowed();
      engine.applySettings(settings);
      if (settings.muted) {
        // Let the fade-out finish, then suspend to save battery.
        muteTimer = setTimeout(() => {
          muteTimer = null;
          if (settings.muted && ctx) ctx.suspend().catch(() => {});
        }, 200);
      }
    }
    notify();
  },

  onChange(fn) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },

  get unlocked() {
    return engine !== null;
  },
};

// Vite hot reload: shut the old context down so edits to moods.ts don't stack up duplicate music.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    if (timer) clearInterval(timer);
    if (muteTimer) clearTimeout(muteTimer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    engine?.dispose();
    void ctx?.close().catch(() => {});
    ctx = null;
    engine = null;
  });
}
