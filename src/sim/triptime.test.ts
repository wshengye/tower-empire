import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BALANCE } from '../data/balance';
import { BUSINESS } from '../data/business';
import { DAY } from './time';
import * as triptime from './triptime';
import * as business from './business';
import * as people from './people';
import { computeSat } from './economy';
import type { Room } from './types';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
const runDays = (w: World, d: number) => { for (let t = 0; t < d * DAY; t += 2) w.advance(2); };

describe('time well spent', () => {
  it('every second of waiting and travelling counts; quick trips earn a little', () => {
    expect(triptime.waitPoints(0)).toBe(BALANCE.WAIT_LINE[1]);
    expect(triptime.waitPoints(5)).toBeLessThan(triptime.waitPoints(3));
    expect(triptime.waitPoints(10)).toBeLessThan(triptime.waitPoints(5));
    expect(triptime.waitPoints(500)).toBe(BALANCE.WAIT_LINE[0]);
    expect(triptime.travelPoints(-5)).toBe(BALANCE.TRAVEL_LINE[1]);
    expect(triptime.travelPoints(10)).toBeLessThan(triptime.travelPoints(4));
    expect(triptime.score({ wait: 0, travel: 10, fair: 20 })).toBe(100);
    expect(triptime.score({ wait: 30, travel: 60, fair: 20 })).toBeLessThan(50);
    // a fair trip allows a little for each floor travelled
    const a = { legs: [{ t: 'lift', tr: 1, from: 0, to: 30 }], purpose: 'arrive', startT: 0, waited: 2 } as never;
    expect(triptime.measure(a, 40).fair).toBeCloseTo(BALANCE.TRAVEL_FAIR_S.commute + 30 * BALANCE.TRAVEL_FAIR_PER_FLOOR_S);
  });

  it('homes show "Lift waits" and "Travel time"; slow lifts make tenants unhappier than quick ones', () => {
    /** 8 floors of homes; `cars` lift cars and nothing else to get up. */
    const tower = (cars: number) => {
      const w = World.create('Lifts');
      w.funds = 1e7; w.rng.state = 11;
      ok(w.paintRooms('lobby', 0, 10, 46));
      for (let l = 1; l <= 8; l++) { ok(w.placeRoom('officeSmall', l, 24)); ok(w.placeRoom('officeSmall', l, 30)); ok(w.placeRoom('officeSmall', l, 36)); }
      ok(w.placeTransport('liftStd', 12, 0, 8, cars));
      w.afterConstruction();
      const offices: Room[] = [];
      for (const r of w.rooms.values()) if (r.kind === 'officeSmall') { r.status = 'occupied'; r.tenant = 'startup'; people.createOccupants(w, r); offices.push(r); }
      runDays(w, 3);
      const avg = (f: (r: Room) => number) => offices.reduce((t, r) => t + f(r), 0) / offices.length;
      return { wait: avg((r) => r.waitAvg ?? 0), sat: avg((r) => computeSat(w, r).total), lines: computeSat(w, offices[0]).parts.map((p) => p.label) };
    };
    const slow = tower(1), quick = tower(4);
    expect(quick.lines.some((l) => l.startsWith('Lift waits'))).toBe(true);
    expect(quick.lines.some((l) => l.startsWith('Travel time'))).toBe(true);
    expect(quick.lines.some((l) => l.startsWith('Commute'))).toBe(false);
    expect(slow.wait).toBeGreaterThan(quick.wait);
    expect(slow.sat).toBeLessThan(quick.sat);
  });

  it('customers who had a long trip spend less', () => {
    const w = World.create('Spend');
    w.funds = 1e6; w.rng.state = 3;
    ok(w.paintRooms('lobby', 0, 10, 40));
    ok(w.placeRoom('cafe', 1, 16));
    ok(w.placeTransport('stairs', 12, 0, 1));
    w.afterConstruction();
    const cafe = w.roomAt(1, 16)!;
    expect(business.startRunning(w, cafe)).toBeNull();
    const sales = (spend: number) => {
      cafe.biz = business.emptyDay();
      for (let i = 0; i < 4000; i++) { cafe.serveTokens = 10; business.serveCustomer(w, cafe, spend); }
      return cafe.biz.revenue;
    };
    const happy = sales(triptime.spendShare(100)), fedUp = sales(triptime.spendShare(0));
    expect(fedUp / happy).toBeGreaterThan(BALANCE.FED_UP_SPEND - 0.06);
    expect(fedUp / happy).toBeLessThan(BALANCE.FED_UP_SPEND + 0.06);
    void BUSINESS;
  });
});
