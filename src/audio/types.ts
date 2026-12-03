/**
 * Shared types for the audio engine. The public API in ./index.ts re-exports these.
 */

/** Every sound effect the game can trigger. */
export type Sfx =
  | 'click' | 'build' | 'buildFail' | 'demolish' | 'cash' | 'liftDing' | 'liftDoor' | 'notice'
  | 'warning' | 'moveIn' | 'moveOut' | 'starUp' | 'train' | 'open' | 'close' | 'move';

/** What the game is doing right now; passed to audio.update() every frame. */
export interface AudioScene {
  hour: number;        // game clock 0..24 (fractional)
  night: number;       // 0 = full day .. 1 = full night (smooth)
  paused: boolean;
  speed: number;       // 1, 2 or 4 (game speed; do NOT speed the music up)
  population: number;  // tower population, 0..15000
  stars: number;       // 1..6 star rank
  zoom: number;        // camera distance in metres: 14 (very close) .. 900 (whole skyline)
  crowd: number;       // 0..1 how busy the visible area is (people on screen)
  underground: boolean;// camera is looking at basements
  rain?: number;       // 0 = dry .. 0.6 = rain .. 1 = storm (thunder too)
}

/** Player-facing volume settings, all 0..1. */
export interface AudioSettings { master: number; music: number; sfx: number; ambience: number; muted: boolean }

/** Optional per-play tweaks for a sound effect. */
export interface PlayOptions {
  /** Stereo position: -1 = hard left, 0 = centre, 1 = hard right. */
  pan?: number;
  /** Extra volume multiplier, 0..1. */
  volume?: number;
}
