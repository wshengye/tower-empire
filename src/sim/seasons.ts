/**
 * Seasons: which season it is, each day's weather, the seasonal demand and weather multipliers the rest
 * of the sim asks for, seasonal goals, and when the festival card comes. Numbers are in data/seasons.ts.
 *
 * - The calendar is worked out from the day: 30 days a season, spring first (day 1 of a new tower).
 * - Weather is a pure function of the tower's seed and the day, so the forecast never changes and
 *   nothing needs saving for it.
 * - Demand swings apply from day one; weather trouble from ★2 (`progress.has(w, 'weather')`).
 * - Outdoor places (terraces, the plaza, rooftop rooms) follow the season from day one and the weather
 *   from ★2, and can shut for a day or a whole season (`outdoorClosed`).
 * - Goals are set when a season starts (or at promotion to ★2, if enough of the season is left) and
 *   paid out when it ends. `count` keeps what each goal measures, reset every season.
 */
import { GOALS, OUTDOOR, SEASON, SEASONS, WEATHER, type GoalDef, type GoalMeasure, type SeasonDef, type SeasonId, type VenueKey, type Weather } from '../data/seasons';
import { EVENTS, EVENT_DEFS } from '../data/events';
import type { CrisisKind } from '../data/emergencies';
import { ROOMS, isAttraction, isFunctionRoom, isHotelRoom, isOutdoor, isTenantRoom, isVenue, type RoomKind } from '../data/rooms';
import { hash } from './rng';
import { DAY, dayOf, hourOf } from './time';
import type { World } from './world';
import * as progress from './progress';
import * as incidents from './incidents';
import * as hotel from './hotel';
import * as functions from './functions';
import * as utilities from './utilities';

export interface SeasonGoal {
  id: GoalMeasure;
  target: number;
  /** Cash paid if it's met (already scaled to the tower). */
  reward: number;
  xp: number;
  /** Set when the season ends. */
  met?: boolean;
}

export interface SeasonState {
  /** Seeds the weather (fixed for the tower). */
  seed: number;
  /** The season (counted from the start: 0 = the first spring) the goals and festival belong to. */
  index: number;
  goals: SeasonGoal[];
  /** What the goals measure, so far this season. */
  count: Partial<Record<GoalMeasure, number>>;
  /** The season whose festival card has come (−1: none yet). */
  festivalOffered: number;
  /** A festival you're hosting runs until this time (sim seconds; 0 = none). */
  festivalUntil: number;
  /** 0–1: snow lying on the ground (just for looks). */
  snow: number;
  /** How the last season's goals went, for the Season panel. */
  last?: { index: number; met: number; of: number; money: number; xp: number };
}

// ───────────────────────── the calendar ─────────────────────────
export const indexOfDay = (day: number) => Math.floor(day / SEASON.DAYS);
export const seasonOfIndex = (i: number): SeasonId => SEASON.ORDER[((i % 4) + 4) % 4];
export const seasonOfDay = (day: number): SeasonId => seasonOfIndex(indexOfDay(day));
export const seasonId = (w: World): SeasonId => seasonOfDay(dayOf(w.t));
export const season = (w: World): SeasonDef => SEASONS[seasonId(w)];
/** 1 for the first year. */
export const yearOf = (w: World) => Math.floor(indexOfDay(dayOf(w.t)) / 4) + 1;
/** 1 … SEASON.DAYS. */
export const dayInSeason = (w: World) => (dayOf(w.t) % SEASON.DAYS) + 1;
export const daysLeft = (w: World) => SEASON.DAYS - dayInSeason(w) + 1;

/** Seasons are on (tests switch them off so nothing else shifts: see testSetup). */
export const on = (w: World) => w.seasonsOn;
/** Weather brings trouble from ★2. */
export const trouble = (w: World) => on(w) && progress.has(w, 'weather');

export function freshState(w: World): SeasonState {
  // the snow on the ground matches the season (a winter save shouldn't start with bare pavements)
  const id = seasonId(w);
  return { seed: (w.rng.state ^ 0x5ea5011) >>> 0, index: indexOfDay(dayOf(w.t)), goals: [], count: {}, festivalOffered: -1, festivalUntil: 0, snow: id === 'winter' ? 0.6 : 0 };
}

// ───────────────────────── weather ─────────────────────────
/** The weather on a day (the first day of a tower is always fine). */
export function weatherOn(w: World, day: number): Weather {
  if (day <= 0) return 'clear';
  const odds = SEASONS[seasonOfDay(day)].weather;
  const keys = Object.keys(odds) as Weather[];
  const total = keys.reduce((t, k) => t + (odds[k] ?? 0), 0);
  let pick = hash((w.season.seed ^ Math.imul(day + 1, 0x9e3779b1)) >>> 0) * total;
  for (const k of keys) { pick -= odds[k] ?? 0; if (pick < 0) return k; }
  return keys[keys.length - 1];
}
export const weather = (w: World): Weather => weatherOn(w, dayOf(w.t));
/** Today and the next SEASON.FORECAST days. */
export function forecast(w: World): { day: number; weather: Weather; season: SeasonId }[] {
  const d0 = dayOf(w.t);
  return Array.from({ length: SEASON.FORECAST + 1 }, (_, i) => ({ day: d0 + i, weather: weatherOn(w, d0 + i), season: seasonOfDay(d0 + i) }));
}

// ───────────────────────── what the rest of the sim asks ─────────────────────────
export const festivalOn = (w: World) => w.season.festivalUntil > w.t;

/** × every visitor who comes: the season, and from ★2 the weather. */
export function visitorMul(w: World): number {
  if (!on(w)) return 1;
  return season(w).visitors * (trouble(w) ? WEATHER[weather(w)].visitors : 1);
}

function lookup(m: Partial<Record<VenueKey, number>>, k: RoomKind): number {
  return m[k] ?? (isAttraction(k) ? m.attraction : undefined) ?? m[ROOMS[k].category] ?? 1;
}
/** × how often people pick this kind of place: the season, and a festival you're hosting. */
export function venueMul(w: World, k: RoomKind, cover = 0): number {
  if (!on(w)) return 1;
  const s = season(w);
  return lookup(s.venues, k) * (festivalOn(w) ? lookup(s.festival.venues, k) : 1) * outdoorMul(w, k, dayOf(w.t), cover);
}

// ───────────────────────── outdoors ─────────────────────────
/** An outdoor place's number for some weather (its own, or the weather's). */
const outdoorWeather = (k: RoomKind, wx: Weather) => OUTDOOR.rooms[k]?.weather?.[wx] ?? WEATHER[wx].outdoor;
/** × customers and visitors drawn for an outdoor place: the season, and from ★2 the weather. 1 for indoor rooms. */
/** `cover`: a room's `weather` upgrades (a canopy, heaters …) win back that share of a poor day's loss. */
export function outdoorMul(w: World, k: RoomKind, day = dayOf(w.t), cover = 0): number {
  if (!on(w) || !isOutdoor(k)) return 1;
  const m = SEASONS[seasonOfDay(day)].outdoor * (trouble(w) ? outdoorWeather(k, weatherOn(w, day)) : 1);
  return m < 1 && cover > 0 ? m + (1 - m) * Math.min(1, cover) : m;
}
/** Shut for the whole season (the Rooftop Pool in winter)? */
export function closedForSeason(w: World, k: RoomKind, day = dayOf(w.t)): boolean {
  if (!on(w)) return false;
  if (ROOMS[k].termOnly && holidays(w, day)) return true; // the Tower School, in the summer holidays
  return isOutdoor(k) && !!OUTDOOR.rooms[k]?.closedIn?.includes(seasonOfDay(day));
}
/** The school summer holidays: all summer, when seasons are on (data/kids.ts). */
export const holidays = (w: World, day = dayOf(w.t)) => on(w) && seasonOfDay(day) === 'summer';
/** Why an outdoor place (or the Tower School) is shut on a day (the season, or from ★2 the weather), or null if it can open. */
export function outdoorClosed(w: World, k: RoomKind, day = dayOf(w.t)): string | null {
  if (!on(w)) return null;
  if (ROOMS[k].termOnly && holidays(w, day)) return 'Closed for the summer holidays';
  if (!isOutdoor(k)) return null;
  if (closedForSeason(w, k, day)) return `Closed for the ${seasonOfDay(day)}`;
  if (!trouble(w)) return null;
  const wx = weatherOn(w, day);
  if (OUTDOOR.shutIn.includes(wx) || OUTDOOR.rooms[k]?.shutIn?.includes(wx)) return `Closed today: ${WEATHER[wx].name.toLowerCase()}`;
  return null;
}
/**
 * How many of its usual customers a leased outdoor place could expect yesterday (0–1), so tenants
 * don't blame you for the weather or a quiet season: 0 = it was shut, 1 = a normal day (or indoors).
 */
export function outdoorExpect(w: World, k: RoomKind): number {
  if (!on(w) || (!isOutdoor(k) && !ROOMS[k].termOnly)) return 1;
  const day = Math.max(0, dayOf(w.t) - 1);
  if (outdoorClosed(w, k, day)) return 0;
  return Math.min(1, outdoorMul(w, k, day));
}
/** Added to hotel bookings (0.3 = +30%). */
export const hotelBoost = (w: World) => (on(w) ? season(w).hotel : 0);
/** × how often this event type gets booked on that day. */
export const functionMul = (w: World, day: number, type: string) => (on(w) ? SEASONS[seasonOfDay(day)].functions[type] ?? 1 : 1);
/** × power use (from ★2): air conditioning and heating. */
export function powerMul(w: World): number {
  if (!trouble(w)) return 1;
  return season(w).power * (WEATHER[weather(w)].power ?? 1);
}
/** Air taxis grounded today? */
export const grounded = (w: World) => trouble(w) && !!WEATHER[weather(w)].grounded;
/** Hours commuters may be late today (snow). */
export const lateHours = (w: World) => (trouble(w) ? WEATHER[weather(w)].late ?? 0 : 0);
/** × how often this emergency is picked. */
export const crisisMul = (w: World, k: CrisisKind) => (trouble(w) ? season(w).emergencies[k] ?? 1 : 1);
/** Can this event card come up today? Weather cards need the right weather, seasonal ones their season; festivals come only when sent. */
export function cardFits(w: World, def: (typeof EVENT_DEFS)[number]): boolean {
  if (def.festival) return false;
  if (def.seasons && (!on(w) || !def.seasons.includes(seasonId(w)))) return false;
  if (def.weather && (!trouble(w) || !def.weather.includes(weather(w)))) return false;
  return true;
}

// ───────────────────────── counting for goals ─────────────────────────
export function count(w: World, m: GoalMeasure, n = 1) {
  if (!w.season.goals.length) return;
  w.season.count[m] = (w.season.count[m] ?? 0) + n;
}

/** End of each day (economy.endOfDay): add the day's visitors, profit, shoppers and sightseers. */
export function endOfDay(w: World, visitors: number, profit: number) {
  if (!w.season.goals.length) return;
  count(w, 'visitors', visitors);
  count(w, 'profit', profit);
  let shoppers = 0, sightseers = 0;
  for (const r of w.rooms.values()) {
    if (!isVenue(r.kind)) continue;
    if (ROOMS[r.kind].category === 'retail') shoppers += r.customersYesterday ?? 0;
    if (isAttraction(r.kind)) sightseers += r.customersYesterday ?? 0;
  }
  count(w, 'shoppers', shoppers);
  count(w, 'sightseers', sightseers);
}

// ───────────────────────── goals ─────────────────────────
const recent = (w: World) => w.stats.slice(-7);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const nice = (v: number) => {
  if (v < 20) return Math.max(1, Math.round(v));
  const step = v < 200 ? 5 : v < 2000 ? 50 : v < 20000 ? 500 : 5000;
  return Math.max(step, Math.round(v / step) * step);
};

function has(w: World, need: GoalDef['needs']): boolean {
  const rooms = [...w.rooms.values()].filter((r) => !r.noAccess);
  switch (need) {
    case undefined: return true;
    case 'hotel': return hotel.frontDesks(w).length > 0 && rooms.some((r) => isHotelRoom(r.kind));
    case 'ballroom': return rooms.some((r) => r.kind === 'ballroom');
    case 'functionRoom': return rooms.some((r) => isFunctionRoom(r.kind));
    case 'retail': return rooms.some((r) => ROOMS[r.kind].category === 'retail' && isVenue(r.kind) && r.status !== 'vacant');
    case 'attraction': return rooms.some((r) => isAttraction(r.kind));
    case 'powerCuts': return progress.has(w, 'powerCuts');
  }
}

/** The target for a goal over `days` days, or null if it doesn't fit the tower right now. */
function targetFor(w: World, g: GoalDef, days: number): number | null {
  const st = recent(w);
  const rooms = [...w.rooms.values()];
  switch (g.id) {
    case 'visitors': { const v = avg(st.map((s) => s.visitors)); return v >= 10 ? nice(v * days * g.stretch) : null; }
    case 'profit': { const p = avg(st.map((s) => s.income - s.expenses)); return p >= 100 ? nice(p * days * g.stretch) : null; }
    case 'leases': {
      // about a tenth of your homes, offices and shops (more as the tower grows), over a whole season
      const units = rooms.filter((r) => isTenantRoom(r.kind) || (isVenue(r.kind) && ROOMS[r.kind].rent > 0)).length;
      return units >= 10 ? Math.max(3, Math.round(units * 0.1 * (days / SEASON.DAYS) * g.stretch)) : null;
    }
    case 'happy': { const s = st.length ? st[st.length - 1].avgSat : 0; return s > 0 ? Math.max(55, Math.min(85, Math.round(s + 4))) : null; }
    case 'noMoveOut': return rooms.filter((r) => isTenantRoom(r.kind) && r.status === 'occupied').length >= 8 ? 0 : null;
    case 'noPowerCut': return 0;
    case 'guestNights': { const n = hotel.hotelRooms(w).reduce((t, r) => t + hotel.occupancy(w, r), 0); return n >= 1 ? nice(n * days * g.stretch) : null; }
    case 'weddings': { const n = rooms.filter((r) => r.kind === 'ballroom' && !r.noAccess).reduce((t, r) => t + functions.expected(w, r, days, 'wedding'), 0); return n >= 1 ? Math.max(2, Math.round(n * g.stretch)) : null; }
    case 'events': { const n = rooms.filter((r) => isFunctionRoom(r.kind) && !r.noAccess).reduce((t, r) => t + functions.expected(w, r, days), 0); return n >= 2 ? Math.max(2, Math.round(n * g.stretch)) : null; }
    case 'shoppers': case 'sightseers': {
      const pick = g.id === 'shoppers' ? (k: RoomKind) => ROOMS[k].category === 'retail' : isAttraction;
      const n = rooms.filter((r) => isVenue(r.kind) && pick(r.kind)).reduce((t, r) => t + (r.customersYesterday ?? 0), 0);
      return n >= 10 ? nice(n * days * g.stretch) : null;
    }
  }
}

/** Pick this season's goals: one that suits the season if there is one, then any others that fit. */
export function setGoals(w: World) {
  const s = w.season;
  s.index = indexOfDay(dayOf(w.t));
  s.goals = []; s.count = {};
  if (!on(w) || w.stars < SEASON.GOALS_STAR) return;
  const days = daysLeft(w);
  if (days < SEASON.GOALS_MIN_DAYS) return;
  const id = seasonId(w);
  const fits = GOALS.map((g) => ({ g, n: has(w, g.needs) ? targetFor(w, g, days) : null })).filter((x) => x.n !== null && (!x.g.seasons || x.g.seasons.includes(id)));
  const seasonal = fits.filter((x) => x.g.seasons);
  const picks: typeof fits = [];
  const take = (pool: typeof fits) => {
    const left = pool.filter((x) => !picks.includes(x));
    if (left.length) picks.push(left[Math.floor(w.rng.next() * left.length)]);
  };
  take(seasonal);
  while (picks.length < SEASON.GOALS && picks.length < fits.length) take(fits);
  const scale = incidents.moneyScale(w);
  s.goals = picks.map(({ g, n }) => ({ id: g.id, target: n!, reward: incidents.tidy(g.reward * scale), xp: SEASON.GOAL_XP_PER_STAR * w.stars }));
}

/** How a goal is going: progress 0–1, a short "1,240 / 3,000" line, and whether it's met (or still on track, for the "nobody…" goals). */
export function goalStatus(w: World, g: SeasonGoal): { progress: number; text: string; met: boolean } {
  const c = w.season.count[g.id] ?? 0;
  if (g.id === 'happy') {
    const s = w.stats.length ? w.stats[w.stats.length - 1].avgSat : 0;
    return { progress: Math.min(1, s / g.target), text: `${Math.round(s)}% now (needs ${g.target}%)`, met: s >= g.target };
  }
  if (g.id === 'noMoveOut' || g.id === 'noPowerCut') {
    const word = g.id === 'noMoveOut' ? (c === 1 ? 'tenant left' : 'tenants left') : (c === 1 ? 'power cut' : 'power cuts');
    return { progress: c ? 0 : 1, text: c ? `${c} ${word}` : 'So far, so good', met: c === 0 };
  }
  const money = g.id === 'profit';
  const fmt = (v: number) => (money ? `$${Math.round(v).toLocaleString()}` : Math.round(v).toLocaleString());
  return { progress: Math.max(0, Math.min(1, c / g.target)), text: `${fmt(c)} / ${fmt(g.target)}`, met: c >= g.target };
}

export function goalText(g: SeasonGoal): string {
  const def = GOALS.find((d) => d.id === g.id);
  const n = g.id === 'profit' ? `$${g.target.toLocaleString()}` : g.target.toLocaleString();
  return (def?.text ?? g.id).replace('{n}', n);
}

/** The season is over: pay for the goals met. */
function settle(w: World) {
  const s = w.season;
  if (!s.goals.length) { s.last = undefined; return; }
  let money = 0, xp = 0, met = 0;
  for (const g of s.goals) {
    g.met = goalStatus(w, g).met;
    if (!g.met) continue;
    met++; money += g.reward; xp += g.xp;
  }
  if (money) { w.funds += money; w.income('Season goals', money); }
  if (xp) progress.gain(w, xp, 'Season goals');
  s.last = { index: s.index, met, of: s.goals.length, money, xp };
  const name = SEASONS[seasonOfIndex(s.index)].name;
  w.notify(met ? 'good' : 'info', met ? `${name} is over: ${met} of ${s.goals.length} season goals met, +$${money.toLocaleString()} and +${xp} XP.` : `${name} is over: no season goals met this time.`);
}

// ───────────────────────── the flow ─────────────────────────
/** Midnight: a new day, maybe a new season. */
export function newDay(w: World, day: number) {
  // the site's season (shared, data/site.ts) moves on with its first tower; the others follow the weather
  if (w.host) { if (trouble(w)) utilities.refresh(w); w.stateVersion++; return; }
  const s = w.season;
  // snow settles on snowy days and melts on the others (faster once winter is over)
  const y = weatherOn(w, day - 1);
  s.snow = Math.max(0, Math.min(1, s.snow + (y === 'snow' ? SEASON.SNOW_SETTLE : -SEASON.SNOW_MELT * (seasonOfDay(day) === 'winter' ? 1 : 2))));
  const i = indexOfDay(day);
  if (i !== s.index) {
    settle(w);
    setGoals(w);
    if (on(w)) w.emit('season', seasonOfIndex(i));
  }
  // power use follows the weather from ★2 (heatwaves, heating)
  if (trouble(w)) utilities.refresh(w);
  w.stateVersion++;
}

/** Promoted: seasonal goals can start now if enough of the season is left. */
export function onStarUp(w: World) {
  if (!w.season.goals.length && w.stars >= SEASON.GOALS_STAR) setGoals(w);
}

/** Each game hour: offer the season's festival once, about a week in (from ★3). */
export function hourly(w: World) {
  const s = w.season;
  if (!on(w) || w.stars < SEASON.FESTIVAL_STAR || s.festivalOffered === s.index) return;
  if (dayInSeason(w) < SEASON.FESTIVAL_DAY || w.incidents.pending || w.incidents.crises.length) return;
  const h = hourOf(w.t);
  if (h < EVENTS.HOURS[0] || h >= EVENTS.HOURS[1]) return;
  s.festivalOffered = s.index;
  const def = EVENT_DEFS.find((d) => d.festival === seasonId(w));
  if (def) incidents.start(w, def.id);
}

/** A festival effect from the card: it runs for this many days. */
export function startFestival(w: World, days: number) {
  w.season.festivalUntil = Math.max(w.season.festivalUntil, w.t) + days * DAY;
  w.stateVersion++;
}

/** After a long time away: settle any seasons that ended, and set up the current one. */
export function afterAway(w: World, visitors: number, profit: number) {
  if (w.host) { if (w.season.goals.length) { count(w, 'visitors', visitors); count(w, 'profit', profit); } return; }
  const s = w.season;
  if (s.goals.length) { count(w, 'visitors', visitors); count(w, 'profit', profit); }
  const i = indexOfDay(dayOf(w.t));
  if (i !== s.index) { settle(w); setGoals(w); }
}

export function fromSave(w: World, d: Partial<SeasonState> | undefined): SeasonState {
  const fresh = freshState(w);
  return d ? { ...fresh, ...d, goals: (d.goals ?? []).map((g) => ({ ...g })), count: { ...(d.count ?? {}) } } : fresh;
}
