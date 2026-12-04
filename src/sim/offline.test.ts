import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BALANCE } from '../data/balance';
import { DAY, at, dayOf, hourOf } from './time';
import { catchUp, shareOfDayBy } from './offline';
import * as people from './people';
import * as business from './business';
import { isVenue } from '../data/rooms';
import type { World as W } from './world';

function tower() {
  const w = World.create('Away');
  w.funds = 1e6;
  w.paintRooms('lobby', 0, 10, 40);
  for (let l = 1; l <= 3; l++) { w.buildFloor(l, 10, 40); w.placeRoom('officeSmall', l, 16); w.placeRoom('apartment', l, 24); }
  w.placeTransport('liftStd', 12, 0, 3, 1);
  w.afterConstruction();
  for (const r of w.rooms.values()) {
    if (r.kind === 'lobby') continue;
    r.status = 'occupied';
    r.tenant = r.kind === 'apartment' ? 'family' : 'startup';
    people.createOccupants(w, r);
  }
  return w;
}
const HOURS = (h: number) => h * 3600;

describe('while the game is closed', () => {
  it('runs 1 game day per real hour, up to the player\'s limit', () => {
    for (const max of [1, 3, 7]) {
      const w = tower();
      const t0 = w.t;
      const rep = catchUp(w, HOURS(10), max)!;
      expect(rep.days).toBe(max);
      expect((w.t - t0) / DAY).toBeCloseTo(max, 5);
    }
    const w = tower();
    expect(catchUp(w, HOURS(2), 7)!.days).toBeCloseTo(2, 5);
  });

  it('"Pause" leaves the tower exactly where it was', () => {
    const w = tower();
    const t0 = w.t, funds = w.funds;
    expect(catchUp(w, HOURS(30), 0)).toBeNull();
    expect(w.t).toBe(t0);
    expect(w.funds).toBe(funds);
  });

  it('the default limit is still 3 days', () => {
    const w = tower();
    expect(catchUp(w, HOURS(48))!.days).toBe(BALANCE.OFFLINE_MAX_DAYS);
    expect(BALANCE.OFFLINE_DAY_CHOICES).toContain(BALANCE.OFFLINE_MAX_DAYS);
  });
});

/** Family homes on 1F–3F, a burger bar, café and corner shop on 4F, a lift; trading for a few days. */
function shopTower() {
  const w = World.create('Shops');
  w.funds = 1e7; w.stars = 3; w.level = 25; w.rng.state = 7; w.reputation = 70;
  w.paintRooms('lobby', 0, 10, 60);
  for (let l = 1; l <= 4; l++) w.buildFloor(l, 10, 60);
  for (let l = 1; l <= 3; l++) { for (let i = 0; i < 4; i++) w.placeRoom('apt3Bed', l, 16 + i * 8); w.placeRoom('officeSmall', l, 50); }
  w.placeRoom('fastFood', 4, 16); w.placeRoom('cafe', 4, 26); w.placeRoom('convenience', 4, 36);
  w.placeTransport('liftStd', 12, 0, 4, 1);
  w.afterConstruction();
  for (const r of w.rooms.values()) {
    if (r.kind === 'lobby') continue;
    r.status = 'occupied';
    r.closed = false;
    if (isVenue(r.kind)) continue;
    r.tenant = r.kind === 'apt3Bed' ? 'family' : 'startup';
    people.createOccupants(w, r);
  }
  runDays(w, 3);
  return w;
}
function runDays(w: W, days: number) { for (let t = 0; t < days * DAY; t += 2) w.advance(2); }
const shops = (w: W) => [...w.rooms.values()].filter((r) => isVenue(r.kind));
/** Wait (playing) until this hour of the day. */
function until(w: W, hour: number) { while (Math.abs(hourOf(w.t) - hour) > 0.05) w.advance(1); }

describe('shops while the game is closed', () => {
  it('coming back in the evening, shops keep their usual day: no "0 customers" and no unhappy tenants', () => {
    const w = shopTower();
    until(w, 9);
    const usual = new Map(shops(w).map((r) => [r.id, r.customersYesterday]));
    const sat = new Map(shops(w).map((r) => [r.id, r.sat]));
    for (const n of usual.values()) expect(n).toBeGreaterThan(20);
    catchUp(w, 3600 * 1.5, 3); // back at 21:00 the next day
    expect(hourOf(w.t)).toBeCloseTo(21, 1);
    for (const r of shops(w)) {
      const u = usual.get(r.id)!;
      expect(r.customersYesterday, r.kind).toBe(u);
      // most of today's trade had already happened by 9pm
      expect(r.customersToday, r.kind).toBe(Math.round(u * shareOfDayBy(r.kind, hourOf(w.t))));
      expect(r.customersToday, r.kind).toBeGreaterThan(u * 0.5);
    }
    // the first midnight back records a whole day, and nobody's satisfaction crashes
    const day = dayOf(w.t);
    while (dayOf(w.t) === day) w.advance(2);
    for (const r of shops(w)) {
      expect(r.customersYesterday, r.kind).toBeGreaterThan(usual.get(r.id)! * 0.7);
      expect(r.sat, r.kind).toBeGreaterThan(sat.get(r.id)! - 10);
    }
  });

  it('back the same day, the hours you missed are added to today\'s count', () => {
    const w = shopTower();
    until(w, 11);
    const before = new Map(shops(w).map((r) => [r.id, { y: r.customersYesterday, t: r.customersToday }]));
    catchUp(w, 3600 * 0.25, 3); // six hours: back at 17:00
    for (const r of shops(w)) {
      const b = before.get(r.id)!;
      expect(r.customersYesterday).toBe(b.y);
      expect(r.customersToday).toBe(b.t + Math.round(b.y * (shareOfDayBy(r.kind, 17) - shareOfDayBy(r.kind, 11))));
    }
  });

  it('a business you run: its till keeps filling, and nothing is paid twice', () => {
    const usual = { revenue: 2000, stock: 600, wages: 500, utilities: 100, served: 160, lost: 4, noSale: 6, sold: { burger: 120 } };
    const left = { revenue: 300, stock: 90, wages: 80, utilities: 15, served: 24, lost: 0, noSale: 1, sold: { burger: 18 } };
    /** The same tower, with the burger bar run by you (with or without a usual day on its books). */
    const trip = (withUsual: boolean) => {
      const w = shopTower();
      const r = shops(w).find((v) => v.kind === 'fastFood')!;
      people.evictRoom(w, r); r.status = 'vacant';
      expect(business.startRunning(w, r)).toBeNull();
      w.t = at(dayOf(w.t) + 1, 9);
      r.bizY = withUsual ? structuredClone(usual) : undefined;
      r.biz = structuredClone(left);
      const funds = w.funds;
      const rep = catchUp(w, 3600 * 1.5, 3)!;
      return { w, r, rep, gained: w.funds - funds + r.biz!.revenue - (r.biz!.stock + r.biz!.wages + r.biz!.utilities) };
    };
    const a = trip(true), b = trip(false);
    // with a usual day: today's till is that day's share up to 9pm, and yesterday's numbers stay put
    const share = shareOfDayBy('fastFood', 21);
    expect(a.r.biz!.revenue).toBeCloseTo(usual.revenue * share, 6);
    expect(a.r.biz!.served).toBe(Math.round(usual.served * share));
    expect(a.r.bizY).toEqual(usual);
    // the money over the trip, counting what's waiting in the till, is exactly 1.5 usual days more
    const profit = usual.revenue - usual.stock - usual.wages - usual.utilities;
    expect(a.gained - b.gained).toBeCloseTo(profit * a.rep.days, 4);
  });
});

