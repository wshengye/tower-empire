/**
 * Audio checks that run in Node (no Web Audio here):
 *  - the module imports safely and every call is a harmless no-op without an AudioContext;
 *  - everything a designer can edit in moods.ts is readable (chord names, notes, patterns, timeline).
 */
import { describe, expect, it } from 'vitest';
import { audio } from './index';
import { DEFAULT_SETTINGS, INSTRUMENTS, MOOD_TIMELINE, MOODS, SFX } from './moods';
import { layerUnlocked, moodWeightsAt } from './music';
import { midiToHz, noteToMidi, parseChord, voiceChord } from './theory';

const scene = { hour: 12, night: 0, paused: false, speed: 1, population: 100, stars: 1, zoom: 100, crowd: 0.5, underground: false };

describe('audio API without Web Audio (Node)', () => {
  it('imports and no-ops safely', () => {
    expect(audio.unlocked).toBe(false);
    expect(() => audio.play('click')).not.toThrow();
    expect(() => audio.update(scene, 0.016)).not.toThrow();
    expect(() => audio.unlock()).not.toThrow();
    expect(audio.unlocked).toBe(false);
  });

  it('has the agreed default settings', () => {
    expect({ ...audio.settings }).toEqual({ master: 0.8, music: 0.5, sfx: 0.7, ambience: 0.5, muted: false });
    expect(DEFAULT_SETTINGS.master).toBe(0.8);
  });

  it('clamps settings and notifies listeners', () => {
    let calls = 0;
    const off = audio.onChange(() => calls++);
    audio.setSettings({ music: 2, sfx: -1 });
    expect(audio.settings.music).toBe(1);
    expect(audio.settings.sfx).toBe(0);
    expect(calls).toBe(1);
    audio.setSettings({ music: 1 }); // no change -> no notification
    expect(calls).toBe(1);
    off();
    audio.setSettings({ ...DEFAULT_SETTINGS });
    expect(calls).toBe(1);
    expect({ ...audio.settings }).toEqual(DEFAULT_SETTINGS);
  });
});

describe('moods.ts is readable', () => {
  it('every chord name parses', () => {
    const bad: string[] = [];
    for (const [mood, m] of Object.entries(MOODS)) {
      for (const p of m.progressions) for (const c of p) if (!parseChord(c)) bad.push(`${mood}: '${c}'`);
      expect(m.progressions.length, `${mood} needs at least one progression`).toBeGreaterThan(0);
    }
    expect(bad, `Unreadable chord names in moods.ts: ${bad.join(', ')}`).toEqual([]);
  });

  it('every note name parses', () => {
    const bad: string[] = [];
    for (const [name, spec] of Object.entries(INSTRUMENTS)) {
      if ('range' in spec) for (const n of spec.range) if (noteToMidi(n) === null) bad.push(`INSTRUMENTS.${name}: '${n}'`);
    }
    for (const [name, spec] of Object.entries(SFX)) for (const n of spec.notes ?? []) if (noteToMidi(n) === null) bad.push(`SFX.${name}: '${n}'`);
    for (const [mood, m] of Object.entries(MOODS)) if (noteToMidi(m.scale.root + '4') === null) bad.push(`${mood}.scale.root: '${m.scale.root}'`);
    expect(bad, `Unreadable note names in moods.ts: ${bad.join(', ')}`).toEqual([]);
  });

  it('patterns only use known characters', () => {
    const allowed: Record<string, RegExp> = { bass: /^[R58.]*$/, arp: /^[0-9.]*$/, kick: /^[xo.]*$/, hat: /^[xo.]*$/, brush: /^[xo.]*$/ };
    for (const [mood, m] of Object.entries(MOODS)) {
      for (const [k, re] of Object.entries(allowed)) {
        const pat = m.patterns[k as keyof typeof m.patterns];
        expect(re.test(pat), `${mood}.patterns.${k} = '${pat}' has an unknown character`).toBe(true);
      }
    }
  });

  it('timeline runs 0..24 in order and blends add up to 1', () => {
    expect(MOOD_TIMELINE[0].hour).toBe(0);
    expect(MOOD_TIMELINE[MOOD_TIMELINE.length - 1].hour).toBe(24);
    for (let i = 1; i < MOOD_TIMELINE.length; i++) expect(MOOD_TIMELINE[i].hour).toBeGreaterThanOrEqual(MOOD_TIMELINE[i - 1].hour);
    for (let h = 0; h < 24; h += 0.25) {
      const w = moodWeightsAt(h);
      expect(w.dawn + w.day + w.evening + w.night).toBeCloseTo(1, 6);
    }
    expect(moodWeightsAt(12).day).toBe(1);
    expect(moodWeightsAt(23).night).toBe(1);
    expect(moodWeightsAt(19).evening).toBe(1);
    expect(moodWeightsAt(6.5).dawn).toBe(1);
  });
});

describe('music theory helpers', () => {
  it('parses notes and chords', () => {
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('A4')).toBe(69);
    expect(midiToHz(69)).toBeCloseTo(440);
    expect(parseChord('Dmaj7/F#')).toMatchObject({ root: 2, bass: 6, intervals: [0, 4, 7, 11] });
    expect(parseChord('D6/9')).toMatchObject({ root: 2, bass: 2 });
    expect(parseChord('Xyz')).toBeNull();
  });

  it('voice-leads chords inside the range', () => {
    let prev: number[] = [];
    for (const name of ['Dmaj9', 'Bm9', 'Gmaj9', 'A7sus4', 'Cmaj7#11', 'Gm6']) {
      const v = voiceChord(parseChord(name)!, prev, 55, 76, 4);
      expect(v.length).toBeGreaterThanOrEqual(3);
      for (const n of v) { expect(n).toBeGreaterThanOrEqual(55); expect(n).toBeLessThanOrEqual(76); }
      prev = v;
    }
  });

  it('unlocks layers by population or stars', () => {
    expect(layerUnlocked('bass', 0, 1)).toBe(false);
    expect(layerUnlocked('bass', 5000, 1)).toBe(true);
    expect(layerUnlocked('drums', 0, 6)).toBe(true);
  });
});
