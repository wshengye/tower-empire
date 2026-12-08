/**
 * Offline catch-up: when you come back, the tower earns (and loses) money for the time you were away,
 * worked out in bulk rather than simulating every person.
 */
import { BALANCE, RENT_TIERS } from '../data/balance';
import { ROOMS, isHotelRoom, isOperated, isVenue, type RoomKind } from '../data/rooms';
import { transportUpkeep } from '../data/transport';
import { CLEANING } from '../data/cleaning';
import { HOTEL } from '../data/hotel';
import { DAY, dayOf, hourOf, isWeekend } from './time';
import type { World } from './world';
import type { BizDay } from './types';
import * as utilities from './utilities';
import * as waste from './waste';
import * as liftService from './liftService';
import * as progress from './progress';
import { XP } from '../data/levels';
import * as people from './people';
import * as economy from './economy';
import * as lobby from './lobby';
import * as pets from './pets';
import * as brands from './brands';
import * as business from './business';
import * as units from './units';
import * as loans from './loans';
import * as hotel from './hotel';
import * as functions from './functions';
import * as seasons from './seasons';
import * as structure from './structure';
import * as city from './city';
import * as racing from './racing';

export interface AwayReport {
  realSeconds: number;
  days: number;
  income: number;
  expenses: number;
  movedIn: number;
  movedOut: number;
}

/** `maxDays`: the player's limit (0 = paused while away: nothing happens). */
/** The whole site while you were away (site plan): each tower catches up, the first one last. */
export function catchUpSite(site: World, realSeconds: number, maxDays: number = BALANCE.OFFLINE_MAX_DAYS): AwayReport | null {
  const reps: AwayReport[] = [];
  for (const t of [...site.annex, site]) { const r = catchUp(t, realSeconds, maxDays); if (r) reps.push(r); }
  if (!reps.length) return null;
  const sum = (f: (r: AwayReport) => number) => reps.reduce((n, r) => n + f(r), 0);
  return { realSeconds, days: reps[0].days, income: sum((r) => r.income), expenses: sum((r) => r.expenses), movedIn: sum((r) => r.movedIn), movedOut: sum((r) => r.movedOut) };
}

export function catchUp(w: World, realSeconds: number, maxDays: number = BALANCE.OFFLINE_MAX_DAYS): AwayReport | null {
  if (maxDays <= 0) return null;
  const days = Math.min(maxDays, realSeconds / BALANCE.OFFLINE_SECONDS_PER_DAY);
  if (days < 0.05) return null;
  let income = 0, expenses = 0, movedIn = 0, movedOut = 0;
  for (const r of w.rooms.values()) {
    const def = ROOMS[r.kind];
    expenses += (def.upkeep + units.bonus(r, 'upkeep')) * days;
    if (r.status === 'vacant') continue;
    if (business.isRun(r)) {
      // a business you run keeps trading roughly like yesterday
      const y = r.bizY;
      if (y) { income += y.revenue * days; expenses += (y.stock + y.wages + y.utilities) * days; }
      continue;
    }
    // (hotel rooms earn from guests instead, below)
    if (def.rent && !isHotelRoom(r.kind)) income += economy.fairRent(w, r).total * RENT_TIERS[r.tier].income * days;
  }
  for (const tr of w.transports.values()) expenses += transportUpkeep(tr) * days;
  // the city's utility bill
  expenses += utilities.cityBill(w) * days;
  expenses += lobby.upkeep(w) * days;
  // the rubbish truck came every morning
  expenses += waste.awayCost(w, days);
  // cleaners keep working their shifts
  for (const c of w.cleaners.values()) expenses += c.wage * 8 * days;
  expenses += w.contract.count * CLEANING.CONTRACT_RATE * 8 * days;
  expenses += w.hkContract.count * HOTEL.CONTRACT_RATE * 8 * days;
  // parking, metro and the hotel earn about what they did yesterday
  const last = w.stats[w.stats.length - 1];
  if (last) {
    income += ((last.breakdown['Parking'] ?? 0) + (last.breakdown['Metro tickets'] ?? 0) + (last.breakdown['Hotel rooms'] ?? 0)) * days;
    expenses += -(last.breakdown['Hotel supplies'] ?? 0) * days;
  }

  // tenants come and go
  const hours = days * 24;
  const fresh = new Set<number>();
  for (const r of [...w.rooms.values()]) {
    if (isOperated(r.kind) || r.noAccess || business.isRun(r)) continue;
    if (r.status === 'occupied' && r.sat < BALANCE.MOVE_OUT_BELOW && w.rng.chance(Math.min(0.9, days * 0.35))) {
      people.evictRoom(w, r);
      r.status = 'vacant'; r.occupants = []; r.lowDays = 0; r.tenant = undefined;
      pets.onVacate(r);
      brands.onVacate(r);
      movedOut++;
    } else if (r.status === 'vacant') {
      const p = 1 - Math.pow(1 - BALANCE.LEASE_CHANCE_PER_HOUR * RENT_TIERS[r.tier].lease * (0.5 + w.reputation / 100) * city.effects(w).lease, hours);
      if (w.rng.chance(p * 0.8)) {
        r.status = 'occupied'; r.tripScore = 80; r.waitAvg = undefined; r.travelOver = undefined; r.custMood = undefined; r.sat = 65; r.lowDays = 0;
        r.tenant = units.pickTenant(w, r)?.id;
        pets.onLease(w, r);
        brands.onLease(w, r, undefined, undefined, true);
        people.createOccupants(w, r);
        fresh.add(r.id);
        movedIn++;
      }
    }
  }
  if (!w.host) expenses += loans.catchUp(w, days);
  // shops, restaurants and attractions keep their customer counts (and a business you run, its till)
  const till = carryVenueDays(w, w.t, w.t + days * DAY, fresh);
  income += till.income; expenses += till.expenses;
  w.funds += income - expenses;
  w.t += days * DAY;
  // your racehorses trained, and raced if you'd entered one (the stable pays its own bills and takes its prizes)
  if (!w.host) {
    const before = w.funds;
    racing.catchUp(w, w.t - days * DAY, w.t);
    const d = w.funds - before;
    if (d > 0) income += d; else expenses -= d;
  }
  // a tenant who opened while you were away: satisfaction from that first estimate, not a blank day
  for (const id of fresh) { const r = w.rooms.get(id); if (r && isVenue(r.kind)) r.sat = economy.computeSat(w, r).total; }
  waste.afterAway(w);
  pets.afterAway(w);
  liftService.afterAway(w, days);
  // rooms wore while you were away (going by yesterday's customers), and worn plant rooms supply less
  structure.age(w, days, true);
  utilities.refresh(w);
  // XP: the tenants who moved in, and each day's profit (visitors aren't counted while you're away)
  const perDay = Math.min(XP.PROFIT_MAX, Math.max(0, Math.floor((income - expenses) / days / XP.PROFIT_PER)));
  progress.gain(w, XP.TENANT * movedIn + perDay * Math.floor(days), 'While you were away');
  hotel.catchUp(w);
  // events booked in function rooms went ahead (and were paid for); the calendar fills up again
  const fn = functions.catchUp(w, days);
  w.funds += fn.income - fn.expenses;
  income += fn.income; expenses += fn.expenses;
  // season goals count what happened while you were away (visitors about as many as yesterday), and a season that ended pays out
  seasons.count(w, 'leases', movedIn);
  seasons.afterAway(w, (last?.visitors ?? 0) * days, income - expenses);
  w.resync();
  w.stateVersion++;
  return { realSeconds, days, income, expenses, movedIn, movedOut };
}

/**
 * How much of a usual day's customers a venue has had by this hour, going by its opening hours
 * (0 before it opens, 1 once it's closed for the night).
 */
export function shareOfDayBy(kind: RoomKind, hour: number): number {
  const hrs = ROOMS[kind].hours;
  if (!hrs) return hour / 24;
  return Math.max(0, Math.min(1, (hour - hrs[0]) / (hrs[1] - hrs[0])));
}

/** A business's day scaled down to part of a day (for a till that's only been open part of today). */
function partOfDay(d: BizDay, k: number): BizDay {
  const sold: Record<string, number> = {};
  for (const [id, n] of Object.entries(d.sold)) sold[id] = Math.round(n * k);
  return {
    revenue: d.revenue * k, stock: d.stock * k, wages: d.wages * k, utilities: d.utilities * k,
    served: Math.round(d.served * k), lost: Math.round(d.lost * k), noSale: Math.round(d.noSale * k), sold,
  };
}

/**
 * Coming back mid-day used to leave every venue's customer count at 0, so the first midnight back
 * saved only the hours since you returned as "yesterday" (a shop with 120 a day showed 8, and its
 * tenant got unhappy). Instead, each venue's usual day carries across:
 *  - yesterday = its last full day before you left (a new tenant who opened while you were away:
 *    60% of the customers it wants, the same guess the rent uses for an empty unit);
 *  - today = that usual day's share up to the hour you came back (0 if it's shut today).
 * A business you run gets its till filled the same way. The money for those hours is moved from
 * the bulk "while you were away" sum onto the till (paid at midnight as usual), so nothing is paid twice.
 * Returns money to add to (or, for that move, take from) the away report.
 */
function carryVenueDays(w: World, t0: number, t1: number, fresh: Set<number>): { income: number; expenses: number } {
  let income = 0, expenses = 0;
  const sameDay = dayOf(t0) === dayOf(t1);
  const h0 = hourOf(t0), h1 = hourOf(t1), today = dayOf(t1);
  for (const r of w.rooms.values()) {
    if (!isVenue(r.kind) || r.status === 'vacant') continue;
    const def = ROOMS[r.kind];
    const shut = !!r.closed || (def.weekdaysOnly && isWeekend(t1)) || !!seasons.outdoorClosed(w, r.kind, today);
    // the part of a usual day's trade that happened while you were away, today
    const done = shut ? 0 : shareOfDayBy(r.kind, h1) - (sameDay ? shareOfDayBy(r.kind, h0) : 0);
    const usual = r.closed ? 0 : fresh.has(r.id) ? Math.round((def.targetCustomers ?? 30) * 0.6) : (r.customersYesterday || r.customersToday);
    if (!sameDay) { r.customersYesterday = usual; r.customersToday = 0; }
    r.customersToday += Math.round(usual * done);
    const y = business.isRun(r) ? r.bizY : undefined;
    if (!y) continue;
    if (!sameDay) {
      // the day you left closes now: what the till took before you went is paid with the rest
      const left = r.biz;
      if (left) { income += left.revenue; expenses += left.stock + left.wages + left.utilities; }
      r.biz = business.emptyDay();
    }
    const add = partOfDay(y, done);
    const d = (r.biz ??= business.emptyDay());
    d.revenue += add.revenue; d.stock += add.stock; d.wages += add.wages; d.utilities += add.utilities;
    d.served += add.served; d.lost += add.lost; d.noSale += add.noSale;
    for (const [id, n] of Object.entries(add.sold)) d.sold[id] = (d.sold[id] ?? 0) + n;
    income -= add.revenue; expenses -= add.stock + add.wages + add.utilities;
  }
  return { income, expenses };
}
