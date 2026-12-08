/**
 * Rubbish: what the tower makes, where it waits (your Bin Stores, then the city's kerbside bins),
 * and the truck that takes it all away each morning. Numbers live in data/waste.ts.
 *
 *   • Every few seconds the tower's rubbish rate is worked out again from who's living, working,
 *     staying and shopping here; the pile grows by that rate as time passes.
 *   • At TRUCK_HOUR a truck drives up the back street, stops beside the tower, loads up and drives
 *     off. The pile goes to zero and the city charges per bag.
 *   • If the pile outgrows the bins (now, or it did before the truck last came), people grumble.
 *     Building a Bin Store counts straight away: the check uses today's capacity.
 */
import * as progress from './progress';
import { WASTE } from '../data/waste';
import { CARGO } from '../data/cargo';
import { ROOMS, isFunctionRoom, isHome, isHotelRoom, isOffice, isPlant, isVenue } from '../data/rooms';
import { DAY, dayOf, hourOf } from './time';
import type { Room } from './types';
import type { World } from './world';
import * as upg from './upgrades';

export type TruckPhase = 'none' | 'in' | 'load' | 'out';

export interface WasteState {
  /** Bags waiting for the truck. */
  pile: number;
  /** The last day (dayOf) the truck took the rubbish away. */
  lastPickup: number;
  /** Bags the truck took last time: the most the pile reached in a day. */
  lastLoad: number;
  /** Rubbish doesn't bother anyone before this sim time (towers from before rubbish existed). */
  grace: number;
  // ── runtime (not saved) ──
  /** Bags a day the tower is making right now. */
  rate: number;
  /** When to work the rate out again. */
  rateT: number;
  /** The truck's visit: phase, seconds into it, and which side of the tower it stops (+1 right, −1 left). */
  truck: { phase: TruckPhase; t: number; side: 1 | -1 };
}

export type WasteSave = Pick<WasteState, 'pile' | 'lastPickup' | 'lastLoad' | 'grace'>;

/** A new tower: nothing yet, and the truck's first visit is tomorrow morning (or this morning, if it's early). */
export function freshState(w: World): WasteState {
  return {
    pile: 0, lastPickup: hourOf(w.t) >= WASTE.TRUCK_HOUR ? dayOf(w.t) : dayOf(w.t) - 1, lastLoad: 0, grace: 0,
    rate: 0, rateT: 0, truck: { phase: 'none', t: 0, side: 1 },
  };
}

export const toSave = (s: WasteState): WasteSave => ({ pile: s.pile, lastPickup: s.lastPickup, lastLoad: s.lastLoad, grace: s.grace });

/** A saved tower; one from before rubbish existed gets a few days' grace. */
export function fromSave(w: World, d: WasteSave | undefined): WasteState {
  const s = freshState(w);
  if (!d) { s.grace = w.t + WASTE.GRACE_DAYS * DAY; return s; }
  return { ...s, ...d };
}

const todaysEventGuests = (w: World, r: Room) =>
  w.functions.bookings.reduce((t, b) => t + (b.roomId === r.id && b.day === dayOf(w.t) && b.status !== 'booked' ? b.guests : 0), 0);

/** Bags a day this room makes, as things stand. */
export function bagsPerDay(w: World, r: Room): number {
  if (isHome(r.kind)) return r.occupants.length * WASTE.PER_RESIDENT;
  if (isHotelRoom(r.kind)) return r.occupants.length * WASTE.PER_GUEST;
  if (isOffice(r.kind)) return r.occupants.length * WASTE.PER_WORKER;
  if (isFunctionRoom(r.kind)) return todaysEventGuests(w, r) * (WASTE.PER_CUSTOMER.hotel ?? 0);
  if (isVenue(r.kind)) return r.customersYesterday * (WASTE.PER_CUSTOMER[ROOMS[r.kind].category] ?? 0);
  return 0;
}

/** Bags a day the whole tower makes. */
export function production(w: World): number {
  let t = 0;
  for (const r of w.rooms.values()) t += bagsPerDay(w, r);
  return t;
}

export const binStores = (w: World) => [...w.rooms.values()].filter((r) => r.kind === 'binStore');
/** Bags your Bin Stores hold (more with a compactor upgrade; twice as many with a Cargo Hub compacting the rubbish: data/cargo.ts). */
export const storeBags = (w: World) => Math.round(binStores(w).reduce((t, r) => t + WASTE.BIN_STORE_BAGS * upg.mul(r, 'output'), 0) * (w.cargoHub ? CARGO.BIN_MUL : 1));
/** Bags the tower can hold before rubbish spills onto the pavement: your Bin Stores plus the kerbside bins. */
export const capacity = (w: World) => storeBags(w) + WASTE.KERB_BAGS;

export const inGrace = (w: World) => w.t < w.waste.grace;

/** Bags with nowhere to go: now, or the most the pile reached before the truck last came (whichever is worse). */
export function overflow(w: World): number {
  if (!progress.has(w, 'rubbish')) return 0; // before ★2 the city takes everything
  const s = w.waste;
  return Math.max(0, Math.max(s.pile, s.lastLoad) - capacity(w));
}

/** 0 (fine) … 1 (as bad as it gets): how much the overflow bothers people. */
export function severity(w: World): number {
  const over = overflow(w);
  if (over < 0.5) return 0;
  const day = Math.max(w.waste.rate, w.waste.lastLoad, 1);
  return Math.min(1, over / Math.max(4, day * WASTE.FULL_PENALTY_SHARE));
}

export function satParts(w: World, r: Room): { label: string; value: number }[] {
  if (isPlant(r.kind) || inGrace(w)) return [];
  const v = -Math.round(WASTE.OVERFLOW_SAT * severity(w));
  return v ? [{ label: WASTE.OVERFLOW_LABEL, value: v }] : [];
}

/** Which side of the tower the truck stops and the kerbside bins stand: the side nearer the first Bin Store. */
export function kerbSide(w: World): 1 | -1 {
  const s0 = w.strips.get(0);
  const store = binStores(w)[0];
  if (!s0 || !store) return 1;
  return store.x + store.w / 2 < (s0.x0 + s0.x1) / 2 ? -1 : 1;
}

/** The truck takes everything, and the city bills for it. */
function collect(w: World) {
  const s = w.waste;
  s.lastLoad = s.pile;
  if (s.pile > 0.01) w.charge(s.pile * WASTE.PER_BAG, 'Rubbish collection');
  s.pile = 0;
  s.lastPickup = dayOf(w.t);
}

export function update(w: World, dt: number) {
  const s = w.waste;
  if (w.t >= s.rateT) { s.rate = production(w); s.rateT = w.t + 5; }
  s.pile += (s.rate * dt) / DAY;
  const tr = s.truck;
  if (tr.phase === 'none') {
    if (dayOf(w.t) > s.lastPickup && hourOf(w.t) >= WASTE.TRUCK_HOUR) {
      // nothing to take (an empty tower): it doesn't bother coming
      if (s.pile < 0.5) { s.lastLoad = s.pile; s.pile = 0; s.lastPickup = dayOf(w.t); return; }
      s.truck = { phase: 'in', t: 0, side: kerbSide(w) };
    }
    return;
  }
  tr.t += dt;
  if (tr.phase === 'in' && tr.t >= WASTE.TRUCK_IN_S) { tr.phase = 'load'; tr.t = 0; }
  else if (tr.phase === 'load' && tr.t >= WASTE.TRUCK_LOAD_S) { collect(w); tr.phase = 'out'; tr.t = 0; }
  else if (tr.phase === 'out' && tr.t >= WASTE.TRUCK_OUT_S) { tr.phase = 'none'; tr.t = 0; }
}

/** Away: what the collections cost (worked out before the clock moves on). */
export function awayCost(w: World, days: number): number {
  w.waste.rate = production(w);
  return w.waste.rate * days * WASTE.PER_BAG;
}

/** Back from being away (after the clock moved on): the truck came every morning; the pile is whatever built up since. */
export function afterAway(w: World) {
  const s = w.waste;
  const h = hourOf(w.t);
  const since = h >= WASTE.TRUCK_HOUR ? h - WASTE.TRUCK_HOUR : h + 24 - WASTE.TRUCK_HOUR;
  s.lastLoad = s.rate;
  s.pile = (s.rate * since) / 24;
  s.lastPickup = h >= WASTE.TRUCK_HOUR ? dayOf(w.t) : dayOf(w.t) - 1;
  s.truck = { phase: 'none', t: 0, side: s.truck.side };
}

/** The bags expected by the time the truck comes: whatever's the most of a day's rate, the last load, and what's there now. */
export const expected = (w: World) => Math.max(w.waste.rate, w.waste.lastLoad, w.waste.pile);

/** End-of-day tip when the bins can't hold a day's rubbish. */
export function advise(w: World) {
  if (!progress.has(w, 'rubbish')) return;
  const need = expected(w), cap = capacity(w);
  if (need <= cap + 0.5) return;
  const stores = binStores(w).length;
  const days = Math.max(1, Math.ceil((w.waste.grace - w.t) / DAY));
  const grace = inGrace(w) ? ` Tenants start to mind in ${days} day${days === 1 ? '' : 's'}.` : '';
  w.notify('warn', `Rubbish is piling up: the tower makes about ${Math.round(need)} bags a day but its bins hold ${cap}, so it spills onto the pavement before the ${WASTE.TRUCK_HOUR}:00 truck. ${stores ? 'Build another Bin Store' : 'Build a Bin Store'} (Build → Utilities) on the ground floor or in a basement.${grace}`);
}
