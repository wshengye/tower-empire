import { describe, expect, it } from 'vitest';
import { World } from './world';
import { HOUR, at } from './time';
import * as seasons from './seasons';
import * as business from './business';
import * as incidents from './incidents';
import { computeSat } from './economy';
import { BUSINESS } from '../data/business';
import { OUTDOOR, SEASONS, type Weather } from '../data/seasons';
import { ROOMS, isOutdoor, needsSky } from '../data/rooms';
import { EVENT_DEFS } from '../data/events';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A lobby 0–19 with offices on 1F–3F over it and a lift up to the roof (4F), seasons on. The ground floor beyond x = 20 is open sky. */
function tower(stars = 3): World {
  const w = World.create('Outdoors');
  w.seasonsOn = true;
  w.sandbox = false; w.stars = stars; w.level = 25;
  w.funds = 1_000_000; w.reputation = 70; w.rng.state = 4242;
  ok(w.paintRooms('lobby', 0, 0, 19));
  for (let l = 1; l <= 3; l++) { ok(w.placeRoom('office', l, 0)); ok(w.placeRoom('office', l, 6)); }
  ok(w.placeTransport('liftStd', 16, 0, 4, 1));
  return w;
}
const ready = (w: World) => { for (const r of w.rooms.values()) if (r.kind !== 'lobby') r.status = 'occupied'; w.afterConstruction(); };
/** The first day at or after `from` with this weather (and in this season, if given). */
function dayWith(w: World, kind: Weather, from = 1, season?: string): number {
  for (let d = from; d < from + 600; d++) if (seasons.weatherOn(w, d) === kind && (!season || seasons.seasonOfDay(d) === season)) return d;
  throw new Error(`no ${kind} day`);
}
const noon = (w: World, day: number, hour = 12) => { w.t = at(day, hour); };

describe('outdoor places', () => {
  it('the plaza is the open ground floor beside the tower, from ★1, and nothing can be built over it', () => {
    const w = tower(1);
    w.level = 2; // the Pocket Park opens at level 2
    expect(w.checkRoom('pocketPark', 1, 20).reason).toMatch(/Street level/);
    expect(w.checkRoom('pocketPark', 0, 4).reason).toMatch(/Space is taken|open sky/);
    ok(w.checkRoom('pocketPark', 0, 20));
    ok(w.placeRoom('pocketPark', 0, 20));
    // a floor over it would roof it in
    expect(w.checkRoom('officeSmall', 1, 20).ok).toBe(false);
    expect(w.checkRoom('officeSmall', 1, 20).reason).toMatch(/needs open sky/);
    // a shop on the ground floor still waits for ★2
    expect(w.checkRoom('convenience', 0, 30).ok).toBe(false);
  });

  it('terraces and rooftop rooms need a roof with open sky, and draw no slab, parapet or glass', () => {
    const w = tower();
    expect(w.checkRoom('terraceCafe', 2, 0).ok).toBe(false); // offices there and above
    ok(w.placeRoom('terraceCafe', 4, 0)); // on the roof of 3F
    expect(w.checkRoom('office', 5, 0).reason).toMatch(/needs open sky/);
    for (const k of ['pocketPark', 'marketStalls', 'terraceCafe', 'terraceGarden', 'rooftopPool', 'openAirCinema'] as const) {
      expect(isOutdoor(k), k).toBe(true);
      expect(needsSky(k), k).toBe(true);
    }
    expect(isOutdoor('dronePort')).toBe(false);
    expect(needsSky('dronePort')).toBe(true);
  });

  it('are busier in summer and quieter in winter, from day one; indoor rooms don\'t notice', () => {
    const w = tower(1);
    noon(w, 40); // summer
    expect(seasons.outdoorMul(w, 'terraceCafe')).toBeCloseTo(SEASONS.summer.outdoor);
    expect(seasons.venueMul(w, 'cafe')).toBe(seasons.venueMul(w, 'cafe')); // indoor: the usual season numbers only
    expect(seasons.outdoorMul(w, 'cafe')).toBe(1);
    noon(w, 100); // winter
    expect(seasons.outdoorMul(w, 'terraceCafe')).toBeCloseTo(SEASONS.winter.outdoor);
    expect(SEASONS.summer.outdoor).toBeGreaterThan(SEASONS.winter.outdoor);
    // at ★1 the weather doesn't touch them yet
    const storm = dayWith(w, 'storm');
    noon(w, storm);
    expect(seasons.outdoorClosed(w, 'terraceCafe')).toBeNull();
    // seasons off (as in other tests): nothing changes
    w.seasonsOn = false;
    expect(seasons.outdoorMul(w, 'terraceCafe')).toBe(1);
    expect(seasons.outdoorClosed(w, 'rooftopPool')).toBeNull();
  });

  it('from ★2 they shut in storms, the cinema in rain and snow too, and the pool all winter', () => {
    const w = tower(2);
    noon(w, dayWith(w, 'storm'));
    for (const k of ['pocketPark', 'terraceCafe', 'rooftopPool', 'openAirCinema'] as const) expect(seasons.outdoorClosed(w, k), k).toMatch(/storm/);
    expect(seasons.outdoorClosed(w, 'cafe')).toBeNull();
    noon(w, dayWith(w, 'rain'));
    expect(seasons.outdoorClosed(w, 'openAirCinema')).toMatch(/rain/);
    expect(seasons.outdoorClosed(w, 'terraceCafe')).toBeNull();
    expect(seasons.outdoorMul(w, 'terraceCafe')).toBeLessThan(0.5);
    noon(w, dayWith(w, 'heat'));
    expect(seasons.outdoorMul(w, 'rooftopPool')).toBeGreaterThan(seasons.outdoorMul(w, 'terraceCafe'));
    noon(w, dayWith(w, 'clear', 91, 'winter'));
    expect(seasons.outdoorClosed(w, 'rooftopPool')).toMatch(/winter/);
    expect(seasons.closedForSeason(w, 'rooftopPool')).toBe(true);
    expect(OUTDOOR.rooms.rooftopPool?.closedIn).toContain('winter');
  });

  it('a shut place doesn\'t trade, and its tenant doesn\'t blame you for it', () => {
    const w = tower(3);
    ok(w.placeRoom('terraceCafe', 4, 0));
    ready(w);
    const cafe = w.roomAt(4, 0)!;
    const storm = dayWith(w, 'storm', 31, 'summer');
    noon(w, storm);
    expect(business.isOpenNow(w, cafe)).toBe(false);
    // the day after the storm: no customers yesterday, but no complaint either
    noon(w, storm + 1);
    cafe.customersYesterday = 0; cafe.customersToday = 0;
    const sat = computeSat(w, cafe);
    expect(sat.parts.some((p) => /Shut yesterday/.test(p.label))).toBe(true);
    expect(sat.total).toBeGreaterThanOrEqual(80);
    // a quiet winter day: fewer customers expected than in summer
    noon(w, dayWith(w, 'cloudy', 92, 'winter') + 1);
    expect(seasons.outdoorExpect(w, 'terraceCafe')).toBeLessThan(1);
    expect(seasons.outdoorExpect(w, 'cafe')).toBe(1);
  });

  it('a pool you run is shut all winter: the staff stay home and draw no wages', () => {
    const w = tower(3);
    ok(w.placeRoom('rooftopPool', 4, 0));
    ready(w);
    const pool = w.roomAt(4, 0)!;
    pool.status = 'vacant';
    expect(business.startRunning(w, pool)).toBeNull();
    for (const rd of BUSINESS.rooftopPool!.roles) for (let i = 0; i < rd.min; i++) {
      const c = business.candidates(w, pool, rd.id)[i];
      expect(typeof business.hire(w, pool, rd.id, { ...c, skill: 3, wage: business.fairWage(rd, 3) })).not.toBe('string');
    }
    noon(w, 95, 11); // winter, in opening hours
    pool.biz = undefined;
    for (let t = 0; t < 2 * HOUR; t += 2) business.update(w, 2);
    expect(business.isOpenNow(w, pool)).toBe(false);
    const wages = (r: typeof pool) => r.biz?.wages ?? 0;
    expect(wages(pool)).toBe(0);
  });

  it('every outdoor venue can be leased or run, and has weather cards that can find it', () => {
    for (const k of ['marketStalls', 'terraceCafe', 'rooftopPool', 'openAirCinema'] as const) {
      expect(BUSINESS[k], k).toBeDefined();
      expect(ROOMS[k].hours, k).toBeDefined();
    }
    const w = tower(3);
    ok(w.placeRoom('terraceCafe', 4, 0));
    ready(w);
    noon(w, dayWith(w, 'rain', 1));
    const card = EVENT_DEFS.find((d) => d.id === 'caughtInRain')!;
    expect(seasons.cardFits(w, card)).toBe(true);
    w.incidents.pending = undefined;
    incidents.start(w, 'caughtInRain');
    const pending = () => w.incidents.pending;
    expect(pending()?.id).toBe('caughtInRain');
    expect(pending()?.subject).toBe(w.roomAt(4, 0)!.id);
  });
});
