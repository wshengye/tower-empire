import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BALANCE } from '../data/balance';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A lobby 10–49, offices up to 9F, and two identical lifts: A by the left end, B further along. */
function tower() {
  const w = World.create('Lifts');
  w.funds = 1e6; w.stars = 3; w.rng.state = 5;
  ok(w.paintRooms('lobby', 0, 10, 49));
  for (let l = 1; l <= 9; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('office', l, 20)); }
  ok(w.placeTransport('liftStd', 12, 0, 9, 1));
  ok(w.placeTransport('liftStd', 40, 0, 9, 1));
  w.afterConstruction();
  const [a, b] = [...w.transports.values()].filter((t) => t.kind === 'liftStd').sort((x, y) => x.x - y.x);
  return { w, a: w.banks.get(a.id)!, b: w.banks.get(b.id)! };
}

/** A crowd in the lobby beside lift A, all heading for the office on 9F. */
function crowd(w: World, n: number) {
  const lobby = w.roomAt(0, 14)!, office = w.roomAt(9, 20)!;
  for (let i = 0; i < n; i++) {
    const p = people.newPerson(w, 'worker', { mode: 'walk' });
    people.enterRoom(w, p, lobby);
    people.goTo(w, p, office, 'arrive');
  }
}

describe('people spread themselves across the lifts', () => {
  it('a crowd that all queued for one lift walks over to the free one', () => {
    const { w, a, b } = tower();
    crowd(w, 30);
    for (let t = 0; t < 1.2; t += 0.1) w.advance(0.1);
    // they've all reached a lift (the nearest, A: see the last test for what happens if nobody looks again)
    expect(a.totalWaiting() + b.totalWaiting()).toBeGreaterThan(20);
    for (let t = 0; t < 20; t += 0.1) w.advance(0.1); // lift B is 56 m away: about 14 s on foot
    // some looked again and went to the other lift
    expect(b.totalWaiting() + b.servedToday).toBeGreaterThan(5);
    expect([...w.persons.values()].filter((p) => (p.ag?.switches ?? 0) > 0).length).toBeGreaterThan(5);
  });

  it('nobody switches without a clear gain, or more than SWITCH_MAX times', () => {
    const { w, b } = tower();
    crowd(w, 2); // two people: the near lift is quick, so nobody walks over
    for (let t = 0; t < 20; t += 0.1) w.advance(0.1);
    expect(b.servedToday + b.totalWaiting()).toBe(0);
    for (const p of w.persons.values()) expect(p.ag?.switches ?? 0).toBeLessThanOrEqual(BALANCE.SWITCH_MAX);
  });

  it('without looking again, they all stay in the one queue (the old behaviour)', () => {
    const was = BALANCE.SWITCH_MAX;
    try {
      (BALANCE as { SWITCH_MAX: number }).SWITCH_MAX = 0;
      const { w, b } = tower();
      crowd(w, 30);
      for (let t = 0; t < 21.2; t += 0.1) w.advance(0.1);
      expect(b.totalWaiting() + b.servedToday).toBe(0);
    } finally {
      (BALANCE as { SWITCH_MAX: number }).SWITCH_MAX = was;
    }
  });
});
