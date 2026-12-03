import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, HOUR, at, dayOf } from './time';
import * as seasons from './seasons';
import * as incidents from './incidents';
import * as utilities from './utilities';
import { SEASON, SEASONS, WEATHER, type Weather } from '../data/seasons';
import { EVENT_DEFS } from '../data/events';
import type { DayStats } from './types';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A small tower with seasons on: offices, homes, a shop and a café, a lift. */
function tower(stars = 2): World {
  const w = World.create('Seasons');
  w.seasonsOn = true;
  w.sandbox = false; w.stars = stars; w.level = 25;
  w.funds = 1_000_000; w.reputation = 70; w.rng.state = 777;
  ok(w.paintRooms('lobby', 0, 0, 39));
  for (let l = 1; l <= 4; l++) { ok(w.placeRoom('office', l, 0)); ok(w.placeRoom('apartment', l, 12)); ok(w.placeRoom('apartment', l, 20)); }
  ok(w.placeRoom('shop', 1, 28));
  ok(w.placeRoom('cafe', 2, 28));
  ok(w.placeTransport('liftStd', 36, 0, 4, 2));
  for (const r of w.rooms.values()) if (r.kind !== 'lobby') r.status = 'occupied';
  w.afterConstruction();
  return w;
}
/** A week of steady days, so goals have something to set targets from. */
function history(w: World, visitors = 300, profit = 2000, avgSat = 70) {
  for (let d = 0; d < 7; d++) w.stats.push({ day: d, income: profit + 1000, expenses: 1000, population: 40, avgSat, visitors, avgWait: 10, breakdown: {} } as DayStats);
}
/** The first day at or after `from` with this weather. */
function dayWith(w: World, kind: Weather, from = 1): number {
  for (let d = from; d < from + 400; d++) if (seasons.weatherOn(w, d) === kind) return d;
  throw new Error(`no ${kind} day`);
}
/** Jump to a day (at an hour) and let midnight do its work. */
function goTo(w: World, day: number, hour = 9) {
  const clock = w as unknown as { lastHour: number };
  w.t = at(day, 0) - 1;
  clock.lastHour = Math.floor(w.t / HOUR);
  w.advance(1.5);
  w.t = at(day, hour);
  clock.lastHour = Math.floor(w.t / HOUR);
}

describe('seasons', () => {
  it('runs spring, summer, autumn, winter, 30 days each, and starts the year again', () => {
    const w = tower();
    const at0 = (d: number) => { w.t = at(d, 12); return [seasons.seasonId(w), seasons.yearOf(w), seasons.dayInSeason(w)]; };
    expect(at0(0)).toEqual(['spring', 1, 1]);
    expect(at0(29)).toEqual(['spring', 1, 30]);
    expect(at0(30)).toEqual(['summer', 1, 1]);
    expect(at0(75)).toEqual(['autumn', 1, 16]);
    expect(at0(119)).toEqual(['winter', 1, 30]);
    expect(at0(120)).toEqual(['spring', 2, 1]);
  });

  it('rolls weather from the season\'s odds, the same every time it\'s asked', () => {
    const w = tower();
    expect(seasons.weatherOn(w, 0)).toBe('clear'); // a fine first day
    const year = Array.from({ length: 120 }, (_, d) => seasons.weatherOn(w, d));
    expect(Array.from({ length: 120 }, (_, d) => seasons.weatherOn(w, d))).toEqual(year);
    const inSeason = (s: number) => year.slice(s * 30, s * 30 + 30);
    expect(inSeason(3)).toContain('snow');
    expect(inSeason(1)).toContain('heat');
    expect(inSeason(0)).toContain('rain');
    for (const s of [0, 1, 2]) expect(inSeason(s)).not.toContain('snow');
    expect(inSeason(3)).not.toContain('heat');
    // the forecast is today and the next three days
    w.t = at(10, 12);
    expect(seasons.forecast(w).map((f) => f.weather)).toEqual(year.slice(10, 10 + SEASON.FORECAST + 1));
  });

  it('shifts demand: summer tourists, winter shoppers, spring weddings', () => {
    const w = tower();
    w.t = at(2, 12);
    expect(seasons.venueMul(w, 'florist')).toBe(SEASONS.spring.venues.florist);
    expect(seasons.functionMul(w, 3, 'wedding')).toBe(SEASONS.spring.functions.wedding);
    w.t = at(dayWith(w, 'clear', 31), 12);
    expect(seasons.seasonId(w)).toBe('summer');
    expect(seasons.visitorMul(w)).toBeCloseTo(SEASONS.summer.visitors, 5);
    expect(seasons.hotelBoost(w)).toBe(SEASONS.summer.hotel);
    expect(seasons.venueMul(w, 'observationDeck')).toBe(SEASONS.summer.venues.attraction);
    w.t = at(95, 12);
    expect(seasons.venueMul(w, 'shop')).toBe(SEASONS.winter.venues.retail); // by its category
    expect(seasons.venueMul(w, 'skyGarden')).toBe(SEASONS.winter.venues.attraction);
    expect(seasons.venueMul(w, 'office')).toBe(1);
  });

  it('keeps weather trouble for ★2: heatwaves push power use up, storms ground air taxis', () => {
    const w = tower(1);
    const heat = dayWith(w, 'heat', 30);
    goTo(w, heat);
    expect(seasons.weather(w)).toBe('heat');
    expect(seasons.powerMul(w)).toBe(1);
    expect(seasons.visitorMul(w)).toBeCloseTo(SEASONS.summer.visitors, 5); // the season still counts
    utilities.refresh(w);
    const calm = w.util.nets.power.totals.demand;
    w.stars = 2;
    expect(seasons.powerMul(w)).toBeCloseTo(SEASONS.summer.power * WEATHER.heat.power!, 5);
    utilities.refresh(w);
    expect(w.util.nets.power.totals.demand).toBeGreaterThan(calm * 1.2);
    const storm = dayWith(w, 'storm', heat + 1);
    w.t = at(storm, 12);
    expect(seasons.grounded(w)).toBe(true);
    expect(seasons.visitorMul(w)).toBeLessThan(seasons.season(w).visitors);
    w.stars = 1;
    expect(seasons.grounded(w)).toBe(false);
  });

  it('weather cards only come in their weather, seasonal cards in their season, festivals never at random', () => {
    const w = tower(2);
    const heatwave = EVENT_DEFS.find((d) => d.id === 'heatwave')!;
    const tree = EVENT_DEFS.find((d) => d.id === 'lobbyTree')!;
    const fest = EVENT_DEFS.find((d) => d.festival === 'summer')!;
    w.t = at(dayWith(w, 'heat', 30), 12);
    expect(seasons.cardFits(w, heatwave)).toBe(true);
    expect(seasons.cardFits(w, tree)).toBe(false);
    expect(seasons.cardFits(w, fest)).toBe(false);
    w.t = at(dayWith(w, 'clear', 30), 12);
    expect(seasons.cardFits(w, heatwave)).toBe(false);
    w.t = at(100, 12);
    expect(seasons.cardFits(w, tree)).toBe(true);
    w.stars = 1;
    w.t = at(dayWith(w, 'heat', 30), 12);
    expect(seasons.cardFits(w, heatwave)).toBe(false); // weather trouble waits for ★2
  });

  it('sets three goals at ★2 when a season starts, counts toward them, and pays for the ones met', () => {
    const w = tower(2);
    history(w);
    goTo(w, 30);
    expect(seasons.seasonId(w)).toBe('summer');
    const goals = w.season.goals;
    expect(goals.length).toBe(SEASON.GOALS);
    expect(new Set(goals.map((g) => g.id)).size).toBe(goals.length);
    for (const g of goals) { expect(g.reward).toBeGreaterThan(0); expect(g.xp).toBe(SEASON.GOAL_XP_PER_STAR * 2); }
    // meet every goal (the "nobody…" goals are met by doing nothing)
    for (const g of goals) {
      if (g.id === 'happy') g.target = 0; // (measured on the season's last day: this tower's real happiness)
      else if (g.id !== 'noMoveOut' && g.id !== 'noPowerCut') w.season.count[g.id] = g.target;
    }
    const funds = w.funds, xp = w.xp;
    const pay = goals.reduce((t, g) => t + g.reward, 0);
    goTo(w, 60);
    expect(seasons.seasonId(w)).toBe('autumn');
    expect(w.season.last).toMatchObject({ met: goals.length, of: goals.length, money: pay });
    expect(w.funds - funds).toBeGreaterThan(pay * 0.9); // (less a night's running costs)
    expect(w.xp - xp).toBeGreaterThanOrEqual(goals.length * SEASON.GOAL_XP_PER_STAR * 2);
    expect(w.season.goals.length).toBe(SEASON.GOALS); // autumn's goals are set
    expect(w.season.count).toEqual({});
  });

  it('has no goals before ★2, and a promotion mid-season starts them', () => {
    const w = tower(1);
    history(w);
    goTo(w, 30);
    expect(w.season.goals).toEqual([]);
    w.stars = 2;
    seasons.onStarUp(w);
    expect(w.season.goals.length).toBe(SEASON.GOALS);
  });

  it('offers the season\'s festival once, from ★3, and hosting it brings decorations and customers', () => {
    const w = tower(3);
    const pending = () => w.incidents.pending;
    goTo(w, 30 + SEASON.FESTIVAL_DAY - 2, 10);
    w.incidents.pending = undefined; w.incidents.crises = [];
    seasons.hourly(w);
    expect(w.incidents.pending).toBeUndefined(); // too early in the season
    goTo(w, 30 + SEASON.FESTIVAL_DAY - 1, 10);
    w.incidents.pending = undefined; w.incidents.crises = [];
    seasons.hourly(w);
    expect(pending()?.id).toBe('festSummer');
    const before = seasons.venueMul(w, 'rooftopBar');
    w.rng.state = 1;
    incidents.choose(w, 0);
    expect(pending()?.result).toBeTruthy();
    expect(seasons.festivalOn(w)).toBe(true);
    expect(seasons.venueMul(w, 'rooftopBar')).toBeCloseTo(before * SEASONS.summer.festival.venues.rooftopBar!, 5);
    expect(incidents.visitorBoost(w)).toBeGreaterThan(0);
    incidents.dismiss(w);
    seasons.hourly(w);
    expect(w.incidents.pending).toBeUndefined(); // once a season
    w.t += 5 * DAY;
    expect(seasons.festivalOn(w)).toBe(false);
  });

  it('keeps the goals through a save, and gives older saves a fresh season', () => {
    const w = tower(2);
    history(w);
    goTo(w, 30);
    w.season.count.visitors = 123;
    const d = w.toSave();
    World.seasonsDefault = true;
    const back = World.fromSave(JSON.parse(JSON.stringify(d)));
    World.seasonsDefault = false;
    expect(back.season.goals).toEqual(w.season.goals);
    expect(back.season.count.visitors).toBe(123);
    expect(seasons.weatherOn(back, 50)).toBe(seasons.weatherOn(w, 50));
    const old = JSON.parse(JSON.stringify(d));
    delete old.season;
    const fresh = World.fromSave(old);
    expect(fresh.season.index).toBe(Math.floor(dayOf(fresh.t) / SEASON.DAYS));
    expect(fresh.season.goals.length).toBe(0); // (seasons are off in tests; in the game a ★2 tower gets its goals here)
  });
});
