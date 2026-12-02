/**
 * Tiny music-theory helpers: note names, chord names and scales.
 * Pure functions with no audio code, so they are easy to test.
 */

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * Chord types the chord parser understands, as semitone steps above the root.
 * Add your own here if you need a new flavour (e.g. 'm7#5': [0, 3, 8, 10]).
 */
export const CHORD_TYPES: Record<string, number[]> = {
  '': [0, 4, 7],
  maj: [0, 4, 7],
  m: [0, 3, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  sus: [0, 5, 7],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  add11: [0, 4, 7, 17],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '6/9': [0, 4, 7, 9, 14],
  '69': [0, 4, 7, 9, 14],
  'm6/9': [0, 3, 7, 9, 14],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  M7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  '7sus4': [0, 5, 7, 10],
  '7sus2': [0, 2, 7, 10],
  '9': [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
  '9sus4': [0, 5, 7, 10, 14],
  '11': [0, 7, 10, 14, 17],
  m11: [0, 3, 7, 10, 14, 17],
  'maj7#11': [0, 4, 7, 11, 18],
  'maj9#11': [0, 4, 7, 11, 14, 18],
  '13': [0, 4, 7, 10, 14, 21],
  maj13: [0, 4, 7, 11, 14, 21],
  m13: [0, 3, 7, 10, 14, 21],
  '13sus4': [0, 5, 7, 10, 14, 21],
};

/** Scale shapes (semitones above the key note) used to pick melody notes. */
export const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
};

export interface Chord {
  name: string;
  /** Root pitch class, 0 = C .. 11 = B. */
  root: number;
  /** Bass pitch class (differs from root for slash chords like 'Dmaj7/F#'). */
  bass: number;
  /** Semitone steps above the root, e.g. maj7 = [0, 4, 7, 11]. */
  intervals: number[];
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** Parse a pitch-class name like 'F#' or 'Bb' into 0..11, or null if it is not one. */
export function pitchClass(name: string): number | null {
  const m = /^([A-Ga-g])([#b]*)$/.exec(name.trim());
  if (!m) return null;
  let pc = LETTER_PC[m[1].toUpperCase()];
  for (const ch of m[2]) pc += ch === '#' ? 1 : -1;
  return mod12(pc);
}

/** 'C4' -> 60 (middle C). Returns null for an unreadable name. */
export function noteToMidi(name: string): number | null {
  const m = /^([A-Ga-g][#b]*)(-?\d+)$/.exec(name.trim());
  if (!m) return null;
  const pc = pitchClass(m[1]);
  if (pc === null) return null;
  // Use the written letter's octave (so 'Cb4' is just below C4, as musicians expect).
  const letter = LETTER_PC[m[1][0].toUpperCase()];
  let acc = 0;
  for (const ch of m[1].slice(1)) acc += ch === '#' ? 1 : -1;
  return (Number(m[2]) + 1) * 12 + letter + acc;
}

/** MIDI note number -> frequency in Hz (A4 = 69 = 440 Hz). */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Parse a chord name like 'Dmaj9', 'Bm7', 'A7sus4' or 'Dmaj7/F#'. Returns null if unreadable. */
export function parseChord(name: string): Chord | null {
  const trimmed = name.trim();
  // Split off a slash bass note, but not the '/9' of '6/9' chords.
  let body = trimmed;
  let bassName: string | null = null;
  const slash = /^(.*)\/([A-G][#b]?)$/.exec(trimmed);
  if (slash) { body = slash[1]; bassName = slash[2]; }
  const m = /^([A-G][#b]?)(.*)$/.exec(body);
  if (!m) return null;
  const root = pitchClass(m[1]);
  const intervals = CHORD_TYPES[m[2]];
  if (root === null || !intervals) return null;
  const bass = bassName ? pitchClass(bassName) : root;
  if (bass === null) return null;
  return { name: trimmed, root, bass, intervals };
}

/** Unique pitch classes in a chord (root included). */
export function chordPitchClasses(c: Chord): number[] {
  const set = new Set<number>();
  for (const i of c.intervals) set.add(mod12(c.root + i));
  return [...set];
}

/**
 * Notes that sound good as melody over this chord: every chord tone, plus scale notes that are
 * not a half step above a chord tone (those "avoid notes" clash). Returns MIDI notes in [lo, hi].
 */
export function melodyPool(c: Chord, keyPc: number, scale: number[], lo: number, hi: number): number[] {
  const chordPcs = chordPitchClasses(c);
  const allowed = new Set<number>(chordPcs);
  for (const step of scale) {
    const pc = mod12(keyPc + step);
    if (!chordPcs.some((cp) => mod12(pc - cp) === 1)) allowed.add(pc);
  }
  const out: number[] = [];
  for (let n = lo; n <= hi; n++) if (allowed.has(mod12(n))) out.push(n);
  return out;
}

/** Is this MIDI note one of the chord's tones? */
export function isChordTone(c: Chord, midi: number): boolean {
  return chordPitchClasses(c).includes(mod12(midi));
}

/** Lowest MIDI note with pitch class `pc` that is >= lo. */
export function noteAtOrAbove(pc: number, lo: number): number {
  return lo + mod12(pc - lo);
}

/**
 * Choose pad notes for a chord with smooth voice leading: the upper notes move as little as possible
 * from the previous chord's notes. Returns MIDI notes, low to high (bass note not included).
 */
export function voiceChord(c: Chord, prev: number[], lo: number, hi: number, maxNotes: number): number[] {
  // Upper voices: chord tones without the root (the bass plays it), dropping the 5th first if crowded.
  let pcs = c.intervals.filter((i) => i % 12 !== 0).map((i) => mod12(c.root + i));
  pcs = [...new Set(pcs)];
  if (pcs.length > maxNotes) pcs = pcs.filter((pc) => mod12(pc - c.root) !== 7);
  if (pcs.length > maxNotes) pcs = pcs.slice(0, maxNotes);
  if (pcs.length < 3) pcs = [...new Set([...pcs, c.root])];
  const centre = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : (lo + hi) / 2;
  let best: number[] = [];
  let bestCost = Infinity;
  // Try every inversion (which chord tone sits at the bottom) and every nearby starting octave.
  for (let r = 0; r < pcs.length; r++) {
    const order = [...pcs.slice(r), ...pcs.slice(0, r)];
    for (let base = lo - 12; base <= hi; base += 12) {
      const notes: number[] = [];
      let cur = noteAtOrAbove(order[0], base);
      notes.push(cur);
      for (let k = 1; k < order.length; k++) { cur = noteAtOrAbove(order[k], cur + 1); notes.push(cur); }
      if (notes[0] < lo || notes[notes.length - 1] > hi) continue;
      let cost: number;
      if (prev.length === notes.length) cost = notes.reduce((s, n, i) => s + Math.abs(n - prev[i]), 0);
      else cost = Math.abs(notes.reduce((a, b) => a + b, 0) / notes.length - centre) * notes.length;
      if (cost < bestCost) { bestCost = cost; best = notes; }
    }
  }
  if (!best.length) {
    // Range too tight for this chord: fall back to a simple stack from the bottom of the range.
    let cur = lo;
    best = pcs.map((pc) => (cur = noteAtOrAbove(pc, cur + 1)));
  }
  return best;
}
