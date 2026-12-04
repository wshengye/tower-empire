/**
 * Parking: the hourly fee drivers pay when they drive out, how many visitors it puts off, and how
 * tenants who drive feel about it. Numbers are in data/parking.ts.
 */
import { PARKING } from '../data/parking';
import { isTenantRoom } from '../data/rooms';
import { HOUR, hourOf } from './time';
import type { Person, Room } from './types';
import type { World } from './world';

export interface ParkDay {
  /** Cars that came in. */
  cars: number;
  /** Fees taken (dollars). */
  income: number;
  /** Visitors who would have driven but the fee put off: took the metro or walked instead … */
  switched: number;
  /** … or didn't come at all. */
  lost: number;
}
export interface ParkingState { fee: number; today: ParkDay; yesterday?: ParkDay }

const day = (): ParkDay => ({ cars: 0, income: 0, switched: 0, lost: 0 });
export const fresh = (): ParkingState => ({ fee: PARKING.FAIR_RATE, today: day() });
export function fromSave(d?: Partial<ParkingState>): ParkingState {
  return { fee: d?.fee ?? PARKING.FAIR_RATE, today: { ...day(), ...d?.today }, ...(d?.yesterday ? { yesterday: { ...day(), ...d.yesterday } } : {}) };
}
export const isDefault = (s: ParkingState) => s.fee === PARKING.FAIR_RATE && !s.yesterday && !s.today.cars;

export function setFee(w: World, fee: number) {
  w.parking.fee = Math.max(PARKING.MIN_RATE, Math.min(PARKING.MAX_RATE, Math.round(fee / PARKING.STEP) * PARKING.STEP));
  w.emit('changed');
}

/** Share of would-be drivers who still drive at this fee (1 = as many as at the fair fee). */
export function demandAt(fee: number): number {
  const k = fee / PARKING.FAIR_RATE;
  return PARKING.FREE_DEMAND / (1 + PARKING.CURVE * k * k);
}
export const demand = (w: World) => demandAt(w.parking.fee);

let cache = { version: -1, w: null as World | null, has: false };
/** Does the tower have a car park anyone can reach? (Cached until something is built or demolished.) */
export function hasCarPark(w: World): boolean {
  if (cache.w !== w || cache.version !== w.version) {
    let has = false;
    for (const r of w.rooms.values()) if (r.kind === 'carPark' && !r.noAccess) { has = true; break; }
    cache = { version: w.version, w, has };
  }
  return cache.has;
}

/** Extra visitors a car park brings (a share): more with cheap parking, never less than at the fair fee. */
export function accessBonus(w: World): number {
  return PARKING.ACCESS * Math.max(1, demand(w));
}

/** A visitor who planned to drive: still driving, or put off by the fee (metro, on foot, or not coming at all)? */
export function visitorMode(w: World, metro: boolean): 'car' | 'metro' | 'walk' | null {
  const d = demand(w);
  if (d >= 1 || !w.rng.chance(1 - d)) return 'car';
  if (metro ? w.rng.chance(PARKING.PUT_OFF_METRO) : w.rng.chance(PARKING.PUT_OFF_WALK)) { w.parking.today.switched++; return metro ? 'metro' : 'walk'; }
  w.parking.today.lost++;
  return null;
}

/** A car takes a bay in this car park (t = when it parked; defaults to now). */
export function park(w: World, p: Person, cp: Room, t = w.t) {
  cp.parked = (cp.parked ?? 0) + 1;
  p.parkedAt = cp.id;
  p.parkT = t;
  w.parking.today.cars++;
}

/** What a stay of this many game hours costs at the current fee. */
export function stayCost(w: World, hours: number): number {
  return w.parking.fee * Math.min(PARKING.DAY_CAP_HOURS, Math.max(1, Math.ceil(hours - 0.01)));
}

/** Driving out: pay for the stay. */
export function payOnExit(w: World, p: Person) {
  const hours = p.parkT !== undefined ? (w.t - p.parkT) / HOUR : 1;
  p.parkT = undefined;
  const v = stayCost(w, hours);
  if (v <= 0) return;
  w.income('Parking', v);
  w.parking.today.income += v;
}

/** Workers already at their desk after loading a save: their car came in when they did. */
export function parkedSince(w: World, arriveHour: number): number {
  return w.t - Math.max(0, hourOf(w.t) - arriveHour) * HOUR;
}

/** Share of a home's or office's people who drive. */
function driverShare(w: World, r: Room): number {
  if (!r.occupants.length) return 0;
  let n = 0;
  for (const pid of r.occupants) if (w.persons.get(pid)?.mode === 'car') n++;
  return n / r.occupants.length;
}

const dollars = (v: number) => `$${v % 1 ? v.toFixed(2) : v}`;

/** The parking line in a tenant's happiness: grumbling above the fair fee, a little thanks for cheap or free parking. */
export function satPart(w: World, r: Room): { label: string; value: number } | null {
  if (!isTenantRoom(r.kind) || r.status === 'vacant' || !hasCarPark(w)) return null;
  const share = driverShare(w, r);
  if (!share) return null;
  const fee = w.parking.fee, fair = PARKING.FAIR_RATE;
  const raw = fee <= fair ? PARKING.TENANT_FREE * (1 - fee / fair) : -Math.min(PARKING.TENANT_MAX, PARKING.TENANT_PER_FAIR * (fee - fair) / fair);
  const value = Math.round(raw * share);
  if (!value) return null;
  const label = fee === 0 ? 'Free parking for the drivers here' : fee < fair ? `Cheap parking (${dollars(fee)}/h)` : `Parking fee ${dollars(fee)}/h (fair is ${dollars(fair)})`;
  return { label, value };
}

/** Midnight: today's numbers become yesterday's. */
export function endOfDay(w: World) {
  w.parking.yesterday = w.parking.today;
  w.parking.today = day();
}

