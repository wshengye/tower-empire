import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY } from './time';
import * as tutorial from './tutorial';
import { TUTORIAL } from '../data/tutorial';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
const goalNotices = (w: World) => w.notices.filter((n) => /^Goals? done|^Getting started/.test(n.text)).map((n) => n.text);

describe('getting-started goals', () => {
  it('only guided towers have them', () => {
    const plain = World.create('Plain');
    expect(plain.tutorial).toBeUndefined();
    expect(tutorial.active(plain)).toBe(false);
    expect(plain.notices.some((n) => n.text.startsWith('Welcome!'))).toBe(true);
    const w = World.create('Guided', true);
    expect(tutorial.active(w)).toBe(true);
    expect(tutorial.current(w)?.id).toBe('lobby');
    expect(w.notices.some((n) => n.text.startsWith('Welcome!'))).toBe(false);
    expect(new Set(TUTORIAL.GOALS.map((g) => g.id)).size).toBe(TUTORIAL.GOALS.length);
  });

  it('tick off as the tower is built and run, then finish when Rank is opened', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000; w.rng.state = 5;
    ok(w.paintRooms('lobby', 0, 10, 15));
    expect(w.tutorial!.done).toEqual([]); // 6 tiles is not enough
    ok(w.paintRooms('lobby', 0, 16, 40));
    expect(w.tutorial!.done).toEqual(['lobby']);
    expect(goalNotices(w)[0]).toBe('Goal done: Paint a lobby. Next: build an office.');
    ok(w.placeRoom('office', 1, 10));
    expect(tutorial.current(w)?.id).toBe('connect');
    ok(w.placeTransport('liftStd', 22, 0, 3, 1));
    expect(w.tutorial!.done).toEqual(['lobby', 'office', 'connect']);
    ok(w.placeRoom('office', 1, 16)); ok(w.placeRoom('office', 2, 10)); ok(w.placeRoom('office', 2, 16));
    ok(w.placeRoom('aptStudio', 3, 10)); ok(w.placeRoom('cafe', 1, 26));
    expect(w.tutorial!.done).toEqual(expect.arrayContaining(['home', 'venue']));
    for (let t = 0; t < DAY * 4 && !w.tutorial!.done.includes('profit'); t += 2) w.advance(2);
    expect(w.tutorial!.done).toEqual(expect.arrayContaining(['tenant', 'profit']));
    expect(tutorial.current(w)?.id).toBe('rank');
    expect(w.tutorial!.finished).toBeFalsy();
    tutorial.seen(w, 'rank');
    expect(w.tutorial!.finished).toBe(true);
    expect(tutorial.doneCount(w)).toBe(TUTORIAL.GOALS.length);
    expect(goalNotices(w)[0]).toMatch(/^Getting started: all done!/);
    // it stays on screen until closed; closing hides it
    expect(tutorial.active(w)).toBe(true);
    tutorial.close(w);
    expect(tutorial.active(w)).toBe(false);
  });

  it('two goals met at once share one notice', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000;
    ok(w.paintRooms('lobby', 0, 10, 30));
    ok(w.placeTransport('liftStd', 22, 0, 2, 1));
    ok(w.placeRoom('office', 1, 10));
    expect(goalNotices(w)[0]).toBe('Goals done: Build an office, Connect the floors. Next: sign your first tenant.');
  });

  it('saves and loads, and can be shown again from the start on an existing tower, quietly', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000;
    ok(w.paintRooms('lobby', 0, 10, 30));
    ok(w.placeRoom('office', 1, 10));
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(w2.tutorial!.done).toEqual(['lobby', 'office']);
    expect(tutorial.current(w2)?.id).toBe('connect');
    // an old tower without goals: bring them back from the Menu
    const old = World.create('Old');
    old.funds = 1_000_000;
    ok(old.paintRooms('lobby', 0, 10, 30)); ok(old.placeRoom('office', 1, 10)); ok(old.placeTransport('stairs', 22, 0, 1, 1));
    const before = old.notices.length;
    tutorial.restart(old);
    expect(old.tutorial!.done).toEqual(['lobby', 'office', 'connect']);
    expect(old.notices.length).toBe(before); // no burst of "Goal done" notices
    const old2 = World.fromSave(JSON.parse(JSON.stringify(old.toSave())));
    expect(old2.tutorial!.done).toEqual(['lobby', 'office', 'connect']);
    const none = World.fromSave(JSON.parse(JSON.stringify(World.create('x').toSave())));
    expect(none.tutorial).toBeUndefined();
  });
});
