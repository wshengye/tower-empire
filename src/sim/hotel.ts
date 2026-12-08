/**
 * The hotel: bookings, guests checking in and out at the Front Desk, what guests think of their
 * room (its "appeal"), and the hotel's rating from past guests. Housekeepers, who make rooms up
 * after guests leave, work like cleaners and live in cleaning.ts. Tunables are in data/hotel.ts.
 *
 * A booking puts its guests in the room's `occupants` straight away (so the room is taken), and
 * each guest gets a 'checkIn' event for when they turn up. They walk to the nearest Front Desk,
 * queue, and once one of them has checked in (and paid for the stay) the whole party goes up.
 * On their last morning each guest stops at the desk on the way out; when the last one has left,
 * the room needs making up before it can be booked again.
 */
import { BALANCE } from '../data/balance';
import { HOTEL } from '../data/hotel';
import { ROOMS, isHotelRoom } from '../data/rooms';
import { AMENITY, AMENITY_NAMES, type Amenity } from '../data/tenants';
import { at, dayOf, hourOf, weekdayOf, HOUR, MIN } from './time';
import type { HotelState, Person, Room } from './types';
import type { World } from './world';
import * as people from './people';
import * as units from './units';
import * as cleaning from './cleaning';
import * as utilities from './utilities';
import * as waste from './waste';
import * as structure from './structure';
import * as incidents from './incidents';
import * as functions from './functions';
import { noiseAround, type SatResult, type SatPart } from './economy';
import * as seasons from './seasons';
import * as upg from './upgrades';

const T = BALANCE.TILE_M;

export const freshState = (): HotelState => ({ rating: HOTEL.START_RATING, deskWait: 0, stays: 0 });

/** One Front Desk's line: guests waiting, and the ones being checked in now. Runtime only. */
export interface DeskLine { queue: { pid: number; since: number }[]; serving: { pid: number; since: number; until: number }[] }

// ───────────────────────── queries ─────────────────────────
export function hotelRooms(w: World): Room[] {
  const out: Room[] = [];
  for (const r of w.rooms.values()) if (isHotelRoom(r.kind)) out.push(r);
  return out;
}

export function frontDesks(w: World): Room[] {
  const out: Room[] = [];
  for (const r of w.rooms.values()) if (r.kind === 'frontDesk' && !r.noAccess) out.push(r);
  return out;
}

/** The guest's hotel room. */
export function roomOf(w: World, p: Person): Room | undefined {
  const r = p.home !== undefined ? w.rooms.get(p.home) : undefined;
  return r && isHotelRoom(r.kind) ? r : undefined;
}

/** Tonight's price at the room's rate level. */
export function nightlyRate(r: Room): number {
  return Math.round(ROOMS[r.kind].rent * HOTEL.RATES[r.tier].price * upg.mul(r, 'price'));
}

/** Left a mess by the last guests and not made up yet. */
export function needsMakeUp(r: Room): boolean {
  return isHotelRoom(r.kind) && !r.occupants.length && (r.dirt ?? 0) >= 1;
}

/** Free, made up and taking bookings. */
export function bookable(r: Room): boolean {
  return isHotelRoom(r.kind) && !r.closed && !r.noAccess && !r.occupants.length && (r.dirt ?? 0) < 1;
}

export type RoomState = 'guests' | 'arriving' | 'ready' | 'makeUp' | 'closed';

export function stateOf(r: Room): RoomState {
  if (r.occupants.length) return r.checkedIn ? 'guests' : 'arriving';
  if ((r.dirt ?? 0) >= 1) return 'makeUp';
  return r.closed ? 'closed' : 'ready';
}

/** Is anyone making up hotel rooms (in-house housekeepers or a contract)? */
export function hasHousekeeping(w: World): boolean {
  if (w.hkContract.count > 0) return true;
  for (const c of w.cleaners.values()) if (w.rooms.get(c.roomId)?.kind === 'linenRoom') return true;
  return false;
}

// ───────────────────────── appeal ─────────────────────────
export interface AmenityLine { amenity: Amenity; label: string; want: number; have: number; sat: number }

/** What guests think of the places to eat and drink near this room (`wants`: how much they care about each). */
export function amenityLines(w: World, r: Room, wants: Partial<Record<Amenity, number>> = HOTEL.WANTS): AmenityLine[] {
  const costs = w.amenity.get(w.amenityKey(r.level, r.x)) ?? {};
  const out: AmenityLine[] = [];
  for (const [a, want] of Object.entries(wants) as [Amenity, number][]) {
    const have = units.closeness(costs[a]);
    out.push({ amenity: a, label: AMENITY_NAMES[a], want, have, sat: want * (have * AMENITY.SAT_HAVE - (1 - have) * AMENITY.SAT_MISSING) });
  }
  return out.sort((a, b) => b.want - a.want);
}

/** Appeal lost to the Front Desk queue lately. */
export function deskPenalty(w: World): number {
  return Math.round(Math.min(HOTEL.DESK_MAX_PENALTY, Math.max(0, w.hotel.deskWait - HOTEL.DESK_PATIENCE_MIN)));
}

/** How much guests like this room, 0–100, and why. It decides how often the room is booked. */
export function appeal(w: World, r: Room): SatResult {
  const parts: SatPart[] = [{ label: 'Base', value: 50 }];
  parts.push({ label: 'Lift waits & trips', value: Math.round((r.tripScore - 70) * BALANCE.SAT_COMMUTE_WEIGHT) });
  const noise = noiseAround(w, r);
  if (noise) parts.push({ label: 'Noisy neighbours', value: -Math.round(noise) });
  parts.push({ label: 'Height & view', value: Math.round(Math.min(15, Math.max(0, r.level) * 0.5)) });
  const lines = amenityLines(w, r);
  const am = Math.round(Math.max(AMENITY.SAT_MIN, Math.min(AMENITY.SAT_MAX, lines.reduce((t, l) => t + l.sat, 0))));
  const food = lines[0];
  if (am) parts.push({ label: food.have >= 0.99 ? 'Restaurants & bars nearby' : food.have > 0 ? 'Restaurants: a long trip' : 'No restaurants nearby', value: am });
  const desk = deskPenalty(w);
  if (desk) parts.push({ label: 'Front Desk queue', value: -desk });
  const reviews = Math.round((w.hotel.rating - HOTEL.START_RATING) * HOTEL.RATING_APPEAL);
  if (reviews) parts.push({ label: 'Guest reviews', value: reviews });
  const rate = HOTEL.RATES[r.tier];
  if (rate.appeal) parts.push({ label: `Rate: ${rate.name}`, value: rate.appeal });
  const lobby = cleaning.lobbyPenalty(w);
  if (lobby) parts.push({ label: 'Grubby lobby', value: -lobby });
  if (w.stars > 1) parts.push({ label: `★${w.stars} tower prestige`, value: (w.stars - 1) * 2 });
  const up = upg.bonus(r, 'sat');
  if (up) parts.push({ label: 'Upgrades', value: up });
  parts.push(...incidents.satParts(w, r));
  parts.push(...utilities.satParts(w, r));
  parts.push(...waste.satParts(w, r));
  parts.push(...structure.satParts(w, r));
  if (r.noAccess) parts.push({ label: 'No route from the street!', value: -40 });
  return { total: Math.max(0, Math.min(100, parts.reduce((t, p) => t + p.value, 0))), parts };
}

/** Chance this room is booked tonight (if it's free and made up), 0–1. */
export function occupancy(w: World, r: Room, appealNow = appeal(w, r).total): number {
  const rep = 0.6 + w.reputation / 125;
  const wd = weekdayOf(w.t);
  const weekend = wd === 4 || wd === 5 ? HOTEL.WEEKEND_BOOST : 1;
  const extra = functions.hotelBoost(w) + incidents.bookingBoost(w) + seasons.hotelBoost(w);
  const p = HOTEL.BASE_OCCUPANCY * (appealNow / HOTEL.APPEAL_PAR) ** 2 * HOTEL.RATES[r.tier].demand * rep * weekend * (1 + w.reviews.buzz) * (1 + extra);
  return Math.max(0, Math.min(HOTEL.MAX_OCCUPANCY, p));
}

// ───────────────────────── bookings ─────────────────────────
/** Every hour: refresh each room's appeal, and in the afternoon take bookings for tonight. */
export function hourly(w: World) {
  const rooms = hotelRooms(w);
  if (!rooms.length) return;
  for (const r of rooms) r.sat = appeal(w, r).total;
  const h = Math.floor(hourOf(w.t));
  if (h < HOTEL.BOOK_FROM || h > HOTEL.BOOK_TO || !frontDesks(w).length) return;
  const checks = HOTEL.BOOK_TO - HOTEL.BOOK_FROM + 1;
  for (const r of rooms) {
    if (!bookable(r)) continue;
    if (w.rng.chance(1 - Math.pow(1 - occupancy(w, r, r.sat), 1 / checks))) book(w, r);
  }
}

function pickNights(w: World): number {
  let x = w.rng.next() * HOTEL.NIGHT_WEIGHTS.reduce((a, b) => a + b, 0);
  for (let i = 0; i < HOTEL.NIGHTS.length; i++) { x -= HOTEL.NIGHT_WEIGHTS[i]; if (x <= 0) return HOTEL.NIGHTS[i]; }
  return HOTEL.NIGHTS[0];
}

/** Book the room for tonight: its guests are on their way. */
export function book(w: World, r: Room, nights = pickNights(w)): Person[] {
  // a sofa bed (a `cap` upgrade) makes room for bigger parties
  const cap = upg.capacity(r);
  const [lo, hi0] = HOTEL.PARTY[r.kind] ?? [1, ROOMS[r.kind].capacity];
  const hi = Math.max(lo, Math.round(hi0 * upg.mul(r, 'cap')));
  const n = Math.max(1, Math.min(cap, w.rng.int(lo, hi)));
  const today = dayOf(w.t);
  const arrive = Math.min(HOTEL.ARRIVE_BY, Math.max(HOTEL.CHECK_IN_FROM, hourOf(w.t) + w.rng.range(HOTEL.ARRIVE_AFTER[0], HOTEL.ARRIVE_AFTER[1])));
  const t0 = Math.max(w.t + MIN, at(today, arrive));
  const mode = people.assignMode(w);
  const party: Person[] = [];
  for (let i = 0; i < n; i++) {
    const p = people.newPerson(w, 'guest', { home: r.id, until: today + nights, mode });
    r.occupants.push(p.id);
    w.events.push(t0 + (i ? w.rng.range(0, 4) * MIN : 0), { pid: p.id, act: 'checkIn' });
    people.planPerson(w, p, today, w.t);
    party.push(p);
  }
  r.checkedIn = false;
  w.stateVersion++;
  return party;
}

/** A booking that fell through (nowhere to check in, the room's gone): the guests go elsewhere. */
function cancel(w: World, r: Room) {
  for (const pid of [...r.occupants]) people.removePerson(w, pid);
  r.occupants = [];
  r.checkedIn = false;
  r.rateMul = undefined;
  w.stateVersion++;
}

/** The Front Desk that makes the guest's whole trip shortest: street → desk → room. */
export function pickDesk(w: World, r: Room): Room | undefined {
  const desks = frontDesks(w);
  if (desks.length <= 1) return desks[0];
  const street = people.streetSources(w);
  const fromStreet = street.length ? w.graph.search(w, street) : null;
  const fromRoom = w.graph.search(w, [{ level: r.level, x: (r.x + r.w / 2) * T, cost: 0 }]);
  let best: Room | undefined, bc = Infinity;
  for (const d of desks) {
    const x = (d.x + d.w / 2) * T;
    const c = (fromStreet ? fromStreet.costTo(d.level, x).cost : 0) + fromRoom.costTo(d.level, x).cost;
    if (c < bc) { bc = c; best = d; }
  }
  return best ?? desks[0];
}

// ───────────────────────── checking in ─────────────────────────
/** A guest turns up at the tower ('checkIn' event): off to the Front Desk, or straight up if their party has checked in. */
export function arrive(w: World, p: Person) {
  const r = roomOf(w, p);
  if (!r) { people.removePerson(w, p.id); return; }
  if (r.checkedIn) { people.arriveFromOutside(w, p, r, 'home'); return; }
  const desk = pickDesk(w, r);
  if (!desk) {
    cancel(w, r);
    w.notify('warn', 'Hotel guests turned away: there\'s no Front Desk they can reach to check in.', { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
    return;
  }
  people.arriveFromOutside(w, p, desk, 'checkIn');
}

function lineOf(w: World, deskId: number): DeskLine {
  let d = w.deskLines.get(deskId);
  if (!d) { d = { queue: [], serving: [] }; w.deskLines.set(deskId, d); }
  return d;
}

function leaveLine(w: World, deskId: number, pid: number) {
  const d = w.deskLines.get(deskId);
  if (!d) return;
  d.queue = d.queue.filter((q) => q.pid !== pid);
  d.serving = d.serving.filter((s) => s.pid !== pid);
}

/** Guests in line at a desk right now (waiting or being served). */
export function lineLength(w: World, deskId: number): number {
  const d = w.deskLines.get(deskId);
  return d ? d.queue.length + d.serving.length : 0;
}

/** Reached the Front Desk to check in: join the line (unless someone in the party already has). */
export function atDesk(w: World, p: Person, desk: Room) {
  const r = roomOf(w, p);
  if (!r) { people.goExit(w, p, 'leave'); return; }
  if (r.checkedIn) { people.goTo(w, p, r, 'home'); return; }
  people.enterRoom(w, p, desk);
  lineOf(w, desk.id).queue.push({ pid: p.id, since: w.t });
}

/** Per sim step: clerks check guests in, two at a time per desk. */
export function update(w: World) {
  if (!w.deskLines.size) return;
  for (const [id, d] of w.deskLines) {
    const desk = w.rooms.get(id);
    if (!desk) { w.deskLines.delete(id); continue; }
    for (const s of [...d.serving]) {
      if (s.until > w.t) continue;
      d.serving = d.serving.filter((x) => x !== s);
      const p = w.persons.get(s.pid);
      if (p) checkIn(w, p, desk, s.since);
    }
    while (d.serving.length < HOTEL.CLERKS && d.queue.length) {
      const q = d.queue.shift()!;
      const p = w.persons.get(q.pid);
      if (!p || p.where !== 'room' || p.roomId !== id) continue;
      const r = roomOf(w, p);
      if (!r) { people.goExit(w, p, 'leave'); continue; }
      if (r.checkedIn) { people.goTo(w, p, r, 'home'); continue; }
      d.serving.push({ pid: q.pid, since: q.since, until: w.t + (HOTEL.CHECK_IN_MIN * MIN * w.rng.range(0.7, 1.3)) / upg.mul(desk, 'speed') });
    }
    if (!d.queue.length && !d.serving.length) w.deskLines.delete(id);
  }
}

function checkIn(w: World, p: Person, desk: Room, since: number) {
  const r = roomOf(w, p);
  if (!r) { people.goExit(w, p, 'leave'); return; }
  const waited = (w.t - since) / MIN;
  w.hotel.deskWait += (waited - w.hotel.deskWait) * 0.2;
  if (!r.checkedIn) {
    r.checkedIn = true;
    const nights = Math.max(1, (p.until ?? dayOf(w.t) + 1) - dayOf(w.t));
    w.income('Hotel rooms', Math.round(nightlyRate(r) * (r.rateMul ?? 1)) * nights);
    seasons.count(w, 'guestNights', nights);
    w.charge(HOTEL.SUPPLIES_PER_NIGHT * nights, 'Hotel supplies');
    w.stateVersion++;
  }
  // the whole party goes up together
  for (const pid of r.occupants) {
    const g = w.persons.get(pid);
    if (g && g.where === 'room' && g.roomId === desk.id) { leaveLine(w, desk.id, pid); people.goTo(w, g, r, 'home'); }
  }
}

// ───────────────────────── the stay ─────────────────────────
/** A guest's day: breakfast, maybe a day out, dinner and a drink, or checking out on their last morning. */
export function planGuest(w: World, p: Person, day: number, fromT: number) {
  if (p.until === undefined) return;
  const rng = w.rng;
  const push = (h: number, act: string) => { const t = at(day, h); if (t > fromT) w.events.push(t, { pid: p.id, act }); };
  if (day >= p.until) {
    // their last morning (or already past it, after a reload): check out
    w.events.push(Math.max(at(day, rng.range(HOTEL.CHECK_OUT[0], HOTEL.CHECK_OUT[1])), fromT + 0.05 * HOUR), { pid: p.id, act: 'checkout' });
    return;
  }
  // the day they arrive, they only have the evening (and may not have checked in yet)
  const arriving = !roomOf(w, p)?.checkedIn && day === dayOf(fromT);
  if (!arriving && rng.chance(HOTEL.BREAKFAST)) push(rng.range(7, 9.5), 'trip:coffee');
  if (!arriving && rng.chance(HOTEL.DAY_OUT)) { push(rng.range(9.5, 11.5), 'out'); push(rng.range(15, 18.5), 'back'); }
  if (rng.chance(HOTEL.DINNER)) push(rng.range(18.5, 20.5), 'trip:food');
  if (rng.chance(HOTEL.NIGHTCAP)) push(rng.range(20.75, 22.5), 'trip:nightlife');
}

/** After loading: guests who'd checked in are in their room; the rest are still on their way. */
export function placeGuest(w: World, p: Person) {
  const r = roomOf(w, p);
  if (!r) { w.persons.delete(p.id); return; }
  if (r.checkedIn) people.enterRoom(w, p, r);
  else w.events.push(w.t + w.rng.range(0.05, 0.5) * HOUR, { pid: p.id, act: 'checkIn' });
}

// ───────────────────────── checking out ─────────────────────────
/** Their last morning ('checkout' event): leave the room and stop at the desk on the way out. */
export function checkOut(w: World, p: Person) {
  const r = roomOf(w, p);
  if (p.where === 'outside') { leaveRoom(w, p, r); people.removePerson(w, p.id); return; }
  if (p.where !== 'room') return;
  leaveRoom(w, p, r);
  const desk = r ? pickDesk(w, r) : undefined;
  if (desk && people.goTo(w, p, desk, 'checkOut')) return;
  people.goExit(w, p, 'leave');
}

/** At the desk to check out: a minute, then out of the building. */
export function atDeskOut(w: World, p: Person, desk: Room) {
  people.enterRoom(w, p, desk);
  w.events.push(w.t + HOTEL.CHECK_OUT_MIN * MIN * w.rng.range(0.6, 1.4), { pid: p.id, act: 'deskDone' });
}

function leaveRoom(w: World, p: Person, r: Room | undefined) {
  p.home = undefined;
  p.until = undefined;
  if (!r) return;
  const i = r.occupants.indexOf(p.id);
  if (i >= 0) r.occupants.splice(i, 1);
  if (!r.occupants.length) endStay(w, r);
}

/** The last guest has gone: their verdict goes into the hotel's rating, and the room needs making up. */
function endStay(w: World, r: Room) {
  if (r.checkedIn) {
    r.dirt = 100;
    w.hotel.stays++;
    w.hotel.rating += (appeal(w, r).total - w.hotel.rating) * HOTEL.RATING_WEIGHT;
  }
  r.checkedIn = false;
  r.rateMul = undefined;
  w.stateVersion++;
}

/** The guests are asked to leave now (an event card): they head out the way they would on their last morning. */
export function throwOut(w: World, r: Room) {
  for (const pid of [...r.occupants]) {
    const p = w.persons.get(pid);
    if (!p) continue;
    // on their way somewhere: they head straight out instead (no stop at the desk)
    if (p.where === 'moving') { leaveRoom(w, p, r); people.goExit(w, p, 'leave'); continue; }
    checkOut(w, p);
  }
}

/** The Front Desk is being demolished: anyone waiting there is let up to their room (on the house). */
export function deskGone(w: World, desk: Room) {
  w.deskLines.delete(desk.id);
  for (const p of w.persons.values()) {
    if (p.kind !== 'guest' || p.where !== 'room' || p.roomId !== desk.id) continue;
    const r = roomOf(w, p);
    desk.inside = Math.max(0, (desk.inside ?? 0) - 1);
    p.where = 'outside'; p.roomId = undefined;
    if (!r) { w.persons.delete(p.id); continue; }
    r.checkedIn = true;
    people.enterRoom(w, p, r);
  }
}

// ───────────────────────── away & advisor ─────────────────────────
/** Coming back after time away: stays that ended are over; rooms were made up if anyone does housekeeping. */
export function catchUp(w: World) {
  const today = dayOf(w.t);
  const house = hasHousekeeping(w);
  for (const r of hotelRooms(w)) {
    for (const pid of [...r.occupants]) {
      const p = w.persons.get(pid);
      if (!p || (p.until ?? 0) <= today) { if (p) leaveRoom(w, p, r); people.removePerson(w, pid); }
    }
    r.occupants = r.occupants.filter((pid) => w.persons.has(pid));
    if (!r.occupants.length) { r.checkedIn = false; if (house) r.dirt = 0; }
  }
}

/** Midnight tips for the advisor feed. */
export function advise(w: World) {
  const rooms = hotelRooms(w);
  if (!rooms.length) return;
  if (!frontDesks(w).length) {
    const r = rooms[0];
    w.notify('warn', 'Your hotel rooms can\'t take bookings without a Front Desk (Build → Hotel, on the ground floor or a sky lobby floor).', { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
    return;
  }
  const unmade = rooms.filter(needsMakeUp);
  if (unmade.length && !hasHousekeeping(w)) {
    const r = unmade[0];
    w.notify('warn', `${unmade.length} hotel room${unmade.length > 1 ? 's need' : ' needs'} making up before new guests can book. Build a Linen Room and hire housekeepers, or book contract housekeepers in the Cleaning panel.`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
  }
  if (deskPenalty(w) >= 5) {
    const d = frontDesks(w)[0];
    w.notify('warn', `Guests are queuing at the Front Desk (about ${Math.round(w.hotel.deskWait)} min). Build another Front Desk, or one on a sky lobby floor nearer the rooms.`, { roomId: d.id, focus: { level: d.level, x: d.x + d.w / 2 } });
  }
}

/** For the 4★ checklist: hotel rooms that count (only once there's a Front Desk). */
export function roomsForRank(w: World): number {
  if (![...w.rooms.values()].some((r) => r.kind === 'frontDesk')) return 0;
  return hotelRooms(w).length;
}

/** Hotel numbers for the Front Desk panel. */
export function summary(w: World) {
  const rooms = hotelRooms(w);
  let guests = 0, taken = 0, unmade = 0;
  for (const r of rooms) { guests += r.occupants.length; if (r.occupants.length) taken++; if (needsMakeUp(r)) unmade++; }
  const y = w.stats[w.stats.length - 1];
  return { rooms: rooms.length, guests, taken, unmade, revenueYesterday: y?.breakdown['Hotel rooms'] ?? 0, rating: w.hotel.rating, stays: w.hotel.stays };
}

/** Rating 0–100 as stars out of 5, to one decimal. */
export const ratingStars = (rating: number) => Math.round(rating / 2) / 10;
