import { describe, expect, it } from 'vitest';
import { World } from './world';
import { VISITOR_DAYS } from '../data/balance';
import { DAY, at } from './time';
import * as visitors from './visitors';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

describe('visitors', () => {
  it('every day the city sends more or fewer: busy and quiet days, fixed per day, about 1 on average', () => {
    const w = World.create('Mood');
    w.seasonsOn = true;
    const days = Array.from({ length: 2000 }, (_, i) => visitors.dayMood(w, i + 1));
    const mean = days.reduce((t, d) => t + d.mul, 0) / days.length;
    expect(mean).toBeGreaterThan(0.97);
    expect(mean).toBeLessThan(1.03);
    const busy = days.filter((d) => d.kind === 'busy').length / days.length;
    const quiet = days.filter((d) => d.kind === 'quiet').length / days.length;
    expect(busy).toBeCloseTo(VISITOR_DAYS.BUSY_CHANCE, 1);
    expect(quiet).toBeCloseTo(VISITOR_DAYS.QUIET_CHANCE, 1);
    for (const d of days) if (d.kind !== 'normal') expect(d.reason).toBeTruthy();
    // the same day always rolls the same, even after a save and load
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    back.seasonsOn = true;
    for (let d = 1; d < 50; d++) expect(visitors.dayMood(back, d)).toEqual(visitors.dayMood(w, d));
  });

  it('shows how many are in the tower now, the busiest moment of the day, and why today is busy or quiet', () => {
    const w = World.create('Now');
    w.funds = 1e7; w.stars = 3; w.level = 25; w.reputation = 80; w.rng.state = 5;
    ok(w.paintRooms('lobby', 0, 10, 60));
    ok(w.buildFloor(1, 10, 59));
    ok(w.placeRoom('fastFood', 1, 16)); ok(w.placeRoom('cafe', 1, 26)); ok(w.placeRoom('restaurant', 1, 34));
    ok(w.placeTransport('stairs', 12, 0, 1));
    w.afterConstruction();
    for (const r of w.rooms.values()) if (r.kind !== 'lobby') r.status = 'occupied';
    let maxNow = 0, nightNow = Infinity;
    for (let t = 0; t < DAY; t += 2) {
      w.advance(2);
      const h = (w.t % DAY) / (DAY / 24);
      const now = visitors.inTowerNow(w);
      if (h > 12 && h < 13.5) maxNow = Math.max(maxNow, now);
      if (h > 3 && h < 5) nightNow = Math.min(nightNow, now);
    }
    expect(maxNow).toBeGreaterThan(0);
    expect(nightNow).toBe(0);
    // yesterday's busiest moment was recorded
    expect(w.stats[w.stats.length - 1].visitorPeak).toBeGreaterThan(0);
    // a weekend says so
    w.seasonsOn = true;
    let d = 1;
    while (!visitors.todayReasons((w.t = at(d, 12), w)).some((r) => r.label === 'Weekend')) d++;
    expect(visitors.todayMul(w)).toBeCloseTo(VISITOR_DAYS.WEEKEND * visitors.dayMood(w, d).mul, 6);
    void people;
  });
});
