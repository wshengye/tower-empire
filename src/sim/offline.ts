/**
 * Offline catch-up: when you come back, the tower earns (and loses) money for the time you were away,
 * worked out in bulk rather than simulating every person.
 */
import { BALANCE, RENT_TIERS } from '../data/balance';
import { ROOMS, isHotelRoom, isOperated } from '../data/rooms';
import { TRANSPORT } from '../data/transport';
import { CLEANING } from '../data/cleaning';
import { HOTEL } from '../data/hotel';
import { DAY, HOUR } from './time';
import type { World } from './world';
import * as utilities from './utilities';
import * as waste from './waste';
import * as liftService from './liftService';
import * as progress from './progress';
import { XP } from '../data/levels';
import * as people from './people';
import * as economy from './economy';
import * as business from './business';
import * as units from './units';
import * as loans from './loans';
import * as hotel from './hotel';
import * as functions from './functions';
import * as seasons from './seasons';

export interface AwayReport {
  realSeconds: number;
  days: number;
  income: number;
  expenses: number;
  movedIn: number;
  movedOut: number;
}

/** `maxDays`: the player's limit (0 = paused while away: nothing happens). */
export function catchUp(w: World, realSeconds: number, maxDays: number = BALANCE.OFFLINE_MAX_DAYS): AwayReport | null {
  if (maxDays <= 0) return null;
  const days = Math.min(maxDays, realSeconds / BALANCE.OFFLINE_SECONDS_PER_DAY);
  if (days < 0.05) return null;
  let income = 0, expenses = 0, movedIn = 0, movedOut = 0;
  for (const r of w.rooms.values()) {
    const def = ROOMS[r.kind];
    expenses += def.upkeep * days;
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
  for (const tr of w.transports.values()) {
    const def = TRANSPORT[tr.kind];
    expenses += def.upkeep * (def.isLift ? tr.cars : 1) * days;
  }
  // the city's utility bill
  expenses += utilities.cityBill(w) * days;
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
  for (const r of [...w.rooms.values()]) {
    if (isOperated(r.kind) || r.noAccess || business.isRun(r)) continue;
    if (r.status === 'occupied' && r.sat < BALANCE.MOVE_OUT_BELOW && w.rng.chance(Math.min(0.9, days * 0.35))) {
      people.evictRoom(w, r);
      r.status = 'vacant'; r.occupants = []; r.lowDays = 0; r.tenant = undefined;
      movedOut++;
    } else if (r.status === 'vacant') {
      const p = 1 - Math.pow(1 - BALANCE.LEASE_CHANCE_PER_HOUR * RENT_TIERS[r.tier].lease * (0.5 + w.reputation / 100), hours);
      if (w.rng.chance(p * 0.8)) {
        r.status = 'occupied'; r.tripScore = 80; r.sat = 65; r.lowDays = 0;
        r.tenant = units.pickTenant(w, r)?.id;
        people.createOccupants(w, r);
        movedIn++;
      }
    }
  }
  expenses += loans.catchUp(w, days);
  w.funds += income - expenses;
  w.t += days * DAY;
  waste.afterAway(w);
  liftService.afterAway(w, days);
  // XP: the tenants who moved in, and each day's profit (visitors aren't counted while you're away)
  const perDay = Math.min(XP.PROFIT_MAX, Math.max(0, Math.floor((income - expenses) / days / XP.PROFIT_PER)));
  progress.gain(w, XP.TENANT * movedIn + perDay * Math.floor(days), 'While you were away');
  void HOUR;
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
