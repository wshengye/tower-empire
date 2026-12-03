import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, at, dayOf } from './time';
import { MaglevLoop, maglevMaxCars } from './lifts';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Offices and flats on 1F–20F, reached only by a maglev with `cabins` cabins (plus stairs to 1F). */
function tower(cabins: number): { w: World; loop: MaglevLoop } {
  const w = World.create('Maglev');
  w.funds = 50_000_000; w.stars = 5; w.rng.state = 777;
  ok(w.paintRooms('lobby', 0, 10, 40));
  for (let l = 1; l <= 20; l++) {
    ok(w.placeRoom('office', l, 12));
    ok(w.placeRoom('office', l, 18));
    ok(w.buildFloor(l, 24, 27));
    ok(w.placeRoom('apartment', l, 28));
  }
  ok(w.placeTransport('maglev', 24, 0, 20, cabins));
  ok(w.buildFloor(1, 10, 11));
  ok(w.placeTransport('stairs', 10, 0, 1));
  w.afterConstruction();
  const loop = [...w.banks.values()].find((b) => b instanceof MaglevLoop) as MaglevLoop;
  return { w, loop };
}

/** The shortest distance along the loop from any working cabin to the working cabin ahead of it. */
function closest(loop: MaglevLoop): number {
  const live = loop.cars.filter((c) => !c.broken);
  const L = loop.len;
  let best = Infinity;
  for (const a of live) for (const b of live) {
    if (a === b) continue;
    let d = loop.s[b.idx] - loop.s[a.idx];
    if (d < 0) d += L;
    best = Math.min(best, d);
  }
  return best;
}

describe('maglev', () => {
  it('all its cabins share two shafts: more cabins don\'t widen it', () => {
    const { w, loop } = tower(4);
    expect(loop.tr.w).toBe(4);
    ok(w.setCars(loop.tr.id, 10));
    expect(loop.tr.w).toBe(4);
    expect(loop.cars.length).toBe(10);
  });

  it('a short loop only fits so many cabins', () => {
    const w = World.create('Short');
    w.funds = 5_000_000;
    ok(w.paintRooms('lobby', 0, 10, 40));
    expect(maglevMaxCars(2)).toBe(5);
    expect(w.checkTransport('maglev', 20, 0, 2, 6).ok).toBe(false);
    expect(w.checkTransport('maglev', 20, 0, 2, 5).ok).toBe(true);
  });

  it('cabins spread round the loop, carry people both ways, and never bunch up', () => {
    const { w, loop } = tower(6);
    // spread out when built
    expect(closest(loop)).toBeGreaterThan(loop.len / 6 - 0.5);
    const end = w.t + 2 * DAY;
    let tightest = Infinity, up = 0, down = 0;
    while (w.t < end) {
      w.advance(0.1);
      tightest = Math.min(tightest, closest(loop));
      for (const c of loop.cars) if (c.riders.length) { if (c.dir > 0) up++; else if (c.dir < 0) down++; }
    }
    expect(tightest).toBeGreaterThanOrEqual(1.1 - 1e-6);
    expect(up).toBeGreaterThan(0);
    expect(down).toBeGreaterThan(0);
    expect(loop.servedToday + w.stats.length).toBeGreaterThan(0);
    expect(w.population).toBeGreaterThan(40);
    expect(loop.waitEMA).toBeLessThan(60);
    // maglevs have no cables to wear
    expect(loop.tr.wear?.some((x) => x > 0) ?? false).toBe(false);
  });

  it('a jammed cabin is passed by the others, so the loop keeps running', () => {
    const { w, loop } = tower(4);
    // jam a cabin in the morning rush on the second day
    const t8 = at(dayOf(w.t) + 1, 8);
    while (w.t < t8) w.advance(0.2);
    loop.cars[0].broken = true;
    const s0 = loop.s.slice();
    const t0 = w.t;
    let served = 0, last = loop.servedToday;
    while (w.t < t0 + 120) { // 4 hours
      w.advance(0.2);
      served += loop.servedToday >= last ? loop.servedToday - last : loop.servedToday; // the count restarts at midnight
      last = loop.servedToday;
    }
    expect(loop.s[0]).toBe(s0[0]); // the jammed one hasn't moved
    expect(loop.s.slice(1).every((v, i) => v !== s0[i + 1])).toBe(true); // the others have
    expect(served).toBeGreaterThan(20);
  });
});
