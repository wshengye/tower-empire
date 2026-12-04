/**
 * MOODS — the tuning sheet for Tower Empire's music, city ambience and sound effects.
 *
 * Everything you hear is generated live by code (there are no audio files), and every knob
 * that shapes it lives in this file. All values are safe to tweak: save the file and the dev
 * server reloads the game. `npm test` checks that every note and chord name below is readable.
 *
 * Quick glossary
 *  - Level / volume: 0 = silent, 1 = full. Most sit well below 1 on purpose.
 *  - Hz: pitch or brightness. Lower = darker and more muffled, higher = brighter.
 *  - BPM: beats per minute (music speed). Game speed (1×, 2×, 4×) never changes it.
 *  - Seconds are REAL seconds (stopwatch time), not game time.
 *  - Notes: 'C4' is middle C. Use '#' for sharp and 'b' for flat: 'F#5', 'Bb3'.
 *    Higher number = higher octave.
 *  - Chords: root + type, e.g. 'D', 'Bm', 'Gmaj7', 'Em9', 'A7sus4', 'D6/9', 'Cmaj7#11'.
 *    Add '/F#' (or any note) to put a different note in the bass: 'Dmaj7/F#'.
 *    The full list of chord types is CHORD_TYPES in src/audio/theory.ts.
 *  - Patterns: one character per 16th note, 16 characters = one bar of 4 beats.
 *    '.' is a rest. Each pattern says what its other characters mean.
 */
import type { AudioSettings, Sfx } from './types';

// ═══════════════════════════════════════════════════════════════════════════════════════
//  PLAYER DEFAULTS
// ═══════════════════════════════════════════════════════════════════════════════════════

/** Starting volume sliders for a new player (they can change them in Settings). */
export const DEFAULT_SETTINGS: AudioSettings = {
  master: 0.8,
  music: 0.5,
  sfx: 0.7,
  ambience: 0.5,
  muted: false,
};

// ═══════════════════════════════════════════════════════════════════════════════════════
//  MUSIC: GENERAL BEHAVIOUR
// ═══════════════════════════════════════════════════════════════════════════════════════

export const MUSIC = {
  /**
   * How far behind the real game clock the music "listens", in seconds. At 4× speed the hour
   * races by; this lag stops the mood flickering. Bigger = lazier, smoother mood changes.
   */
  HOUR_LAG_SECONDS: 6,
  /** The music's clock never moves faster than this many game hours per real second. */
  MAX_HOURS_PER_SECOND: 0.2,
  /** If the game clock jumps further than this (loading a save, skipping a night), jump with it. */
  SNAP_HOURS: 3,
  /** Extra smoothing (seconds) on top of the timeline blends, so even a jump fades gently. */
  MOOD_FADE_SECONDS: 4,
  /** Seconds for a newly unlocked layer (bass, drums, …) to fade in, or out if it is lost. */
  LAYER_FADE_SECONDS: 8,
  /** Seconds for the music to fade in when sound first starts. */
  START_FADE_SECONDS: 2,
  /** Shift every chord, bass note and melody up or down by this many semitones (0 = as written). */
  TRANSPOSE: 0,
  /** Chance (0–1) of switching to another chord progression of the same mood each time one ends. */
  NEW_PROGRESSION_CHANCE: 0.4,
  /** Timing looseness, so it feels played rather than machine-perfect (milliseconds, ±). */
  HUMANIZE_MS: 12,
  /** Loudness looseness per note (0.12 = each note varies ±12%). */
  HUMANIZE_VELOCITY: 0.12,
  /** Piano phrases: how many notes before taking a breath … */
  PIANO_PHRASE_NOTES: [3, 7] as [number, number],
  /** … and how many bars the breath lasts. */
  PIANO_REST_BARS: [1, 2] as [number, number],
  /**
   * Maximum notes sounding at once (a pad chord counts as 4). Keeps phones smooth.
   * Sound effects may "steal" a fading music note when the limit is reached.
   */
  MAX_VOICES: 24,
};

// ═══════════════════════════════════════════════════════════════════════════════════════
//  MUSIC: THE FOUR MOODS
// ═══════════════════════════════════════════════════════════════════════════════════════

export type MoodName = 'dawn' | 'day' | 'evening' | 'night';
/** The instrument layers. Volumes per mood are in each mood's `levels`. */
export type LayerName = 'pad' | 'piano' | 'bell' | 'bass' | 'arp' | 'drums' | 'counter';

export interface MoodSettings {
  /** A note to yourself; not used by the code. */
  label: string;
  /** Music speed in beats per minute. Moods blend, so the tempo glides between them. */
  tempo: number;
  /** Key note and scale that the piano, bells and counter-melody pick their notes from. */
  scale: { root: string; mode: 'major' | 'minor' | 'dorian' | 'lydian' | 'mixolydian' | 'pentatonic' | 'minorPentatonic' };
  /** How many bars each chord lasts. */
  barsPerChord: number;
  /** Chord progressions. One is picked at random and looped; the music wanders between them. */
  progressions: string[][];
  /** Volume of each layer in this mood (0–1). A layer must also be unlocked (see LAYERS). */
  levels: Record<LayerName, number>;
  /** Pad brightness in Hz: lower = darker and softer, higher = brighter and airier. */
  padBrightness: number;
  /** Seconds for each pad chord to swell in. */
  padAttack: number;
  /** How long each pad chord takes to fade away after the next chord starts (seconds, roughly). */
  padRelease: number;
  /** Chance of a piano note on each eighth note (0–1). 0.15 is fairly busy, 0.05 very sparse. */
  pianoDensity: number;
  /** Chance that a piano note becomes a soft two- or three-note chord. */
  pianoChordChance: number;
  /** Piano tone: 1 = normal, higher = brighter and chimier, lower = rounder and mellower. */
  pianoTone: number;
  /** Chance per bar of one or two bell notes. */
  bellDensity: number;
  /** Chance per bar that the counter-melody starts a short phrase. */
  counterChance: number;
  /** Swing feel: 0 = straight, 0.3 = lazy jazz lilt. */
  swing: number;
  /** Reverb (room size feel), 0–1. */
  reverb: number;
  /** Echo amount, 0–1. */
  delay: number;
  patterns: {
    /** Bass: R = chord's bass note, 5 = the fifth above it, 8 = an octave up. */
    bass: string;
    /** Arpeggio: digits pick chord notes, 0 = lowest, counting upward. */
    arp: string;
    /** Soft kick drum: x = normal, o = soft. */
    kick: string;
    /** Hi-hat (filtered noise): x = normal, o = soft. */
    hat: string;
    /** Brushed snare: x = normal, o = soft. */
    brush: string;
  };
}

export const MOODS: Record<MoodName, MoodSettings> = {
  dawn: {
    label: 'Dawn: soft, airy and gently rising',
    tempo: 72,
    scale: { root: 'D', mode: 'lydian' },
    barsPerChord: 2,
    progressions: [
      ['Dmaj9', 'Em9', 'Gmaj7#11', 'Asus4'],
      ['Gmaj9', 'Dadd9/F#', 'Em11', 'Asus2'],
      ['Bm11', 'Gmaj9', 'Dmaj7', 'A6'],
      ['Dsus2', 'Dmaj7/F#', 'Gmaj9#11', 'Em9', 'Gmaj9', 'A7sus4'],
    ],
    levels: { pad: 0.85, piano: 0.6, bell: 0.4, bass: 0.55, arp: 0.35, drums: 0, counter: 0.4 },
    padBrightness: 1300,
    padAttack: 3,
    padRelease: 1.2,
    pianoDensity: 0.12,
    pianoChordChance: 0.1,
    pianoTone: 1.0,
    bellDensity: 0.3,
    counterChance: 0.25,
    swing: 0,
    reverb: 0.8,
    delay: 0.45,
    patterns: {
      bass: 'R...............',
      arp: '0...2...1...3...',
      kick: '................',
      hat: '................',
      brush: '................',
    },
  },

  day: {
    label: 'Day: brighter, light pulse and gentle percussion',
    tempo: 92,
    scale: { root: 'D', mode: 'major' },
    barsPerChord: 1,
    progressions: [
      ['Dmaj9', 'Bm9', 'Gmaj9', 'A7sus4'],
      ['Gmaj7', 'A6', 'F#m7', 'Bm9'],
      ['Em9', 'A13sus4', 'Dmaj9', 'Bm11'],
      ['D6/9', 'F#m11', 'Gmaj9', 'Em9', 'Bm9', 'Gmaj7', 'Asus4', 'A7sus4'],
    ],
    levels: { pad: 0.7, piano: 0.7, bell: 0.2, bass: 0.6, arp: 0.7, drums: 0.75, counter: 0.55 },
    padBrightness: 2200,
    padAttack: 1.0,
    padRelease: 0.8,
    pianoDensity: 0.15,
    pianoChordChance: 0.15,
    pianoTone: 1.4,
    bellDensity: 0.15,
    counterChance: 0.35,
    swing: 0.05,
    reverb: 0.55,
    delay: 0.35,
    patterns: {
      bass: 'R.....R...5.R...',
      arp: '0.2.1.3.2.4.3.1.',
      kick: 'x.......x.....o.',
      hat: '..o...o...o...ox',
      brush: '....x.......x...',
    },
  },

  evening: {
    label: 'Evening: warm, mellow, jazz-tinged extended chords',
    tempo: 70,
    scale: { root: 'D', mode: 'major' },
    barsPerChord: 1,
    progressions: [
      ['Gmaj9', 'F#m11', 'Em9', 'A13sus4'],
      ['Bm11', 'Em9', 'Cmaj7#11', 'A7sus4'],
      ['Dmaj9', 'Bm9', 'Em11', 'A13'],
      ['Gmaj9', 'Gm6', 'F#m11', 'Bm9', 'Em11', 'A13sus4'],
    ],
    levels: { pad: 0.75, piano: 0.75, bell: 0.1, bass: 0.7, arp: 0.25, drums: 0, counter: 0.35 },
    padBrightness: 1100,
    padAttack: 1.6,
    padRelease: 1.0,
    pianoDensity: 0.13,
    pianoChordChance: 0.35,
    pianoTone: 0.85,
    bellDensity: 0.08,
    counterChance: 0.2,
    swing: 0.3,
    reverb: 0.7,
    delay: 0.3,
    patterns: {
      bass: 'R.......5.......',
      arp: '0..2..1..3......',
      kick: '................',
      hat: '................',
      brush: '................',
    },
  },

  night: {
    label: 'Night: sparse, near-silent pads, the odd piano or bell note',
    tempo: 60,
    scale: { root: 'B', mode: 'minor' },
    barsPerChord: 2,
    progressions: [
      ['Bm9', 'Gmaj7', 'Em9', 'F#m7'],
      ['Gmaj7#11', 'Dmaj7/F#', 'Em9', 'Bm11'],
      ['Bm11', 'Aadd9', 'Gmaj9', 'Gmaj7#11'],
    ],
    levels: { pad: 0.42, piano: 0.45, bell: 0.5, bass: 0.25, arp: 0, drums: 0, counter: 0.15 },
    padBrightness: 550,
    padAttack: 4,
    padRelease: 1.6,
    pianoDensity: 0.07,
    pianoChordChance: 0.1,
    pianoTone: 0.65,
    bellDensity: 0.18,
    counterChance: 0.08,
    swing: 0,
    reverb: 1.0,
    delay: 0.5,
    patterns: {
      bass: 'R...............',
      arp: '................',
      kick: '................',
      hat: '................',
      brush: '................',
    },
  },
};

/**
 * Which mood plays at which hour. Between two points the music blends from one mood to the
 * next; between two points with the same mood, that mood plays fully. Keep the hours in order
 * from 0 to 24.
 */
export const MOOD_TIMELINE: { hour: number; mood: MoodName }[] = [
  { hour: 0, mood: 'night' },
  { hour: 4.5, mood: 'night' },
  { hour: 5.5, mood: 'dawn' },
  { hour: 7.5, mood: 'dawn' },
  { hour: 8.5, mood: 'day' },
  { hour: 16.5, mood: 'day' },
  { hour: 17.5, mood: 'evening' },
  { hour: 20.5, mood: 'evening' },
  { hour: 21.5, mood: 'night' },
  { hour: 24, mood: 'night' },
];

/**
 * Layers that grow with your tower. Pad, piano and bells always play. Each layer below joins
 * once the tower reaches EITHER its population OR its star rank, then fades in over
 * MUSIC.LAYER_FADE_SECONDS. (Star ranks need 200 people for ★2, 500 for ★3, 1,500 for ★4, 3,000 for ★5.)
 */
export const LAYERS: Record<'bass' | 'arp' | 'drums' | 'counter', { population: number; stars: number }> = {
  bass: { population: 200, stars: 2 },
  arp: { population: 400, stars: 3 },
  drums: { population: 1000, stars: 4 },
  counter: { population: 2500, stars: 5 },
};

/** What happens to the sound while the game is paused. */
export const PAUSE = {
  /** Music volume while paused (1 = no change). */
  musicLevel: 0.4,
  /** Music is muffled to this brightness while paused (Hz). */
  musicLowpassHz: 900,
  /** City ambience volume while paused. */
  ambienceLevel: 0.6,
  /** Seconds to duck in or out. */
  fadeSeconds: 0.35,
};

// ═══════════════════════════════════════════════════════════════════════════════════════
//  INSTRUMENTS (how each layer sounds; mostly for fine balance)
// ═══════════════════════════════════════════════════════════════════════════════════════

export const INSTRUMENTS = {
  /** Lush chords: two slightly detuned oscillators per note through a soft filter. */
  pad: {
    gain: 1.0,
    /** How far apart the two oscillators are tuned (cents; 100 cents = 1 semitone). */
    detuneCents: 7,
    /** The slow "breathing" of the pad's brightness: speed (Hz) and depth (Hz). */
    lfoRate: 0.07,
    lfoDepth: 250,
    /** Most notes in a pad chord (excluding the bass note). */
    maxNotes: 4,
    /** Range for pad notes (low and high). */
    range: ['A3', 'A5'] as [string, string],
    reverb: 0.55,
    delay: 0,
  },
  /** Soft electric piano (FM synthesis). */
  piano: {
    gain: 1.0,
    range: ['C4', 'E6'] as [string, string],
    /** How long notes ring (seconds until mostly faded). */
    decay: 1.6,
    /** Bite at the start of each note: 0 = pure, 3 = bright and bell-like. */
    brightness: 1.6,
    reverb: 0.4,
    delay: 0.22,
  },
  /** Glassy bell (FM with an inharmonic ratio). */
  bell: {
    gain: 1.0,
    range: ['D5', 'A6'] as [string, string],
    decay: 2.2,
    reverb: 0.7,
    delay: 0.35,
  },
  /** Round sub bass with a touch of upper harmonic so phones can hear it. */
  bass: {
    gain: 1.0,
    range: ['C2', 'B2'] as [string, string],
    reverb: 0.05,
    delay: 0,
  },
  /** Plucked arpeggio. */
  arp: {
    gain: 1.0,
    range: ['G3', 'A5'] as [string, string],
    /** Brightness of each pluck (Hz). */
    brightness: 3200,
    reverb: 0.35,
    delay: 0.4,
  },
  /** Soft kick, filtered-noise hats and brushed snare. */
  drums: {
    gain: 1.0,
    kick: 0.6,
    hat: 0.9,
    brush: 0.5,
    reverb: 0.12,
    delay: 0,
  },
  /** Gentle lead that plays short counter-melody phrases. */
  counter: {
    gain: 1.0,
    range: ['A4', 'E6'] as [string, string],
    reverb: 0.45,
    delay: 0.3,
  },
};

// ═══════════════════════════════════════════════════════════════════════════════════════
//  MIX (overall balance and safety)
// ═══════════════════════════════════════════════════════════════════════════════════════

export const MIX = {
  /**
   * How sliders map to loudness. 2 = each slider step sounds even to the ear (recommended);
   * 1 = straight line (the bottom half of the slider does little).
   */
  volumeCurve: 2,
  /** Overall balance of the three groups before the player's sliders. */
  music: 1.0,
  ambience: 1.0,
  sfx: 1.0,
  /** Music reverb tail length (seconds) and how much reverb overall. */
  musicReverbSeconds: 3.2,
  musicReverb: 0.9,
  /** Sound-effect reverb (a small room) length (seconds). */
  sfxReverbSeconds: 1.1,
  /** Echo repeats: feedback 0–0.7 (more = longer echo trail), and echo brightness (Hz). */
  delayFeedback: 0.35,
  delayBrightness: 2600,
  /** Echo time in beats (0.75 = a dotted eighth, follows the tempo). */
  delayBeats: 0.75,
  /** Safety limiter: loudest moments are gently squeezed above this level (dB below full scale). */
  limiterThresholdDb: -6,
  /** Absolute ceiling: nothing can ever be louder than this (dB below full scale). */
  ceilingDb: -1.2,
};

// ═══════════════════════════════════════════════════════════════════════════════════════
//  AMBIENCE (the city around the tower; its own volume slider)
// ═══════════════════════════════════════════════════════════════════════════════════════

export const AMBIENCE = {
  /** Seconds for ambience to follow camera moves (zoom, crowd). */
  fadeSeconds: 1.5,
  /** Distant traffic rumble: strongest when the camera is close to the ground. */
  traffic: {
    level: 0.55,
    /** Rumble brightness (Hz). */
    brightness: 260,
    /** How much traffic is left when zoomed all the way out (0–1). */
    farLevel: 0.12,
    /** Tyre hiss on top of the rumble when zoomed in (0–1). */
    hiss: 0.25,
  },
  /** Wind: takes over as you zoom out to the whole skyline. */
  wind: {
    level: 0.7,
    /** Zoom distance (metres) where wind starts to be heard, and where it is full. */
    startZoom: 120,
    fullZoom: 700,
  },
  /** Crowd murmur: follows how busy the visible area is, louder when close. */
  crowd: {
    level: 0.5,
    /** Zoom distance (metres) beyond which the crowd fades to nothing. */
    maxZoom: 400,
  },
  /** Looking at basements: everything muffled, plus a low rumble. */
  underground: {
    /** Brightness of the muffled city (Hz): lower = more muffled. */
    lowpassHz: 420,
    rumble: 0.5,
    /** Seconds to fade between surface and underground sound. */
    fadeSeconds: 0.7,
  },
  /** Rain on the windows and the street (rainy days and storms), and thunder in storms. */
  rain: {
    level: 0.5,
    /** Fewest and most real seconds between thunder claps in a storm. */
    thunderMin: 9,
    thunderMax: 24,
    thunder: 0.55,
  },
  /** At night the city quietens down. */
  night: {
    /** Traffic level at full night (1 = same as day). */
    traffic: 0.45,
    /** Crowd level at full night. */
    crowd: 0.6,
  },
  /** A very rare, very soft, far-away siren or car horn at night. */
  distantEvent: {
    /** Fewest and most real seconds between events (picked at random in between). */
    minSeconds: 180,
    maxSeconds: 420,
    level: 0.18,
    /** Only when night is at least this strong (0–1). */
    minNight: 0.6,
  },
};

// ═══════════════════════════════════════════════════════════════════════════════════════
//  SOUND EFFECTS
// ═══════════════════════════════════════════════════════════════════════════════════════

export const SFX_TUNING = {
  /** Random pitch wobble per play (0.03 = ±3%), so repeats never sound robotic. */
  pitchVariation: 0.03,
  /** Default minimum gap between two plays of the same sound (milliseconds). */
  minGapMs: 60,
};

export interface SfxSettings {
  /** Loudness, 0–1. */
  volume: number;
  /** Minimum milliseconds between plays of this sound (defaults to SFX_TUNING.minGapMs). */
  minGapMs?: number;
  /** Small-room reverb amount, 0–1. */
  reverb?: number;
  /** For musical sounds: the notes, in order. */
  notes?: string[];
}

export const SFX: Record<Sfx, SfxSettings> = {
  /** Soft UI tick. */
  click: { volume: 0.4 },
  /** Construction thunk with a short bright sparkle on top. */
  build: { volume: 0.5, reverb: 0.25, notes: ['D6', 'A6'] },
  /** Soft low "nope" blip when something can't be built. */
  buildFail: { volume: 0.4, notes: ['G3', 'E3'] },
  /** Crumble and thud. */
  demolish: { volume: 0.45, reverb: 0.2 },
  /** Little coin chime for rent and income. At most 4 per second. */
  cash: { volume: 0.6, minGapMs: 250, reverb: 0.15, notes: ['B6', 'E7'] },
  /** Lift arrival bell, two notes. */
  liftDing: { volume: 0.6, reverb: 0.3, notes: ['A5', 'F#5'] },
  /** Soft pneumatic door slide. */
  liftDoor: { volume: 0.45, reverb: 0.1 },
  /** Gentle notification chime. */
  notice: { volume: 0.6, reverb: 0.35, notes: ['D6', 'A6'] },
  /** Attention tone: two notes, minor feel, not alarming. */
  warning: { volume: 0.55, reverb: 0.2, notes: ['F5', 'D5'] },
  /** Happy rising three notes when a tenant moves in. */
  moveIn: { volume: 0.45, reverb: 0.25, notes: ['D5', 'F#5', 'A5'] },
  /** Mild falling two notes when a tenant leaves. */
  moveOut: { volume: 0.5, reverb: 0.25, notes: ['A4', 'E4'] },
  /** Short celebratory fanfare for a new star rank (about 2 seconds). */
  starUp: { volume: 0.5, reverb: 0.45, notes: ['D5', 'F#5', 'A5', 'C#6', 'E6'] },
  /** Metro train arriving: whoosh, rumble and clacks (about 3 seconds). */
  train: { volume: 0.45, reverb: 0.15 },
  /** Shop-door bell. */
  open: { volume: 0.55, reverb: 0.25, notes: ['D7'] },
  /** Soft door latch. */
  close: { volume: 0.45, reverb: 0.1 },
  /** Whoosh (moving something, swiping a panel). */
  move: { volume: 0.9, reverb: 0.1 },
};
