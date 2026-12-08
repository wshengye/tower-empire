/**
 * Function rooms: the Conference Room and the Ballroom. Groups book them days ahead (one event
 * per room per day); on the day their guests ("attendees") arrive together in the hour before
 * the start, stay for the event and leave together at the end. Tunables and the kinds of event
 * are in data/functions.ts.
 *
 * Attendees are people like visitors (not saved): `work` is their function room and `fn` their
 * booking. Their trips count toward the room's "getting there" score, the way commutes count
 * for an office. When an event ends, how it went (the room's appeal, the guests' trips and any
 * who never made it) moves the organisers' rating, which brings more bookings or fewer.
 */
import { BALANCE } from '../data/balance';
import { CLEANING } from '../data/cleaning';
import { COMPANIES, FUNCTIONS, FUNCTION_TYPES, TOPICS, type FunctionRoomKind, type FunctionType } from '../data/functions';
import { ROOMS, isFunctionRoom } from '../data/rooms';
import { AMENITY } from '../data/tenants';
import { DAY, HOUR, MIN, at, dayOf, hourOf, weekdayOf } from './time';
import type { Booking, FunctionsState, Person, Room } from './types';
import { levelName, type World } from './world';
import type { SatPart, SatResult } from './economy';
import { randomName, randomSurname } from './names';
import * as people from './people';
import * as cleaning from './cleaning';
import * as utilities from './utilities';
import * as waste from './waste';
import * as structure from './structure';
import * as incidents from './incidents';
import * as hotel from './hotel';
import * as seasons from './seasons';
import * as upg from './upgrades';

export const freshState = (): FunctionsState => ({ bookings: [], rating: FUNCTIONS.START_RATING, held: 0, nextId: 1 });

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How many finished events to keep for the history list. */
const KEEP_DONE = 40;

// ───────────────────────── queries ─────────────────────────
export function functionRooms(w: World): Room[] {
  const out: Room[] = [];
  for (const r of w.rooms.values()) if (isFunctionRoom(r.kind)) out.push(r);
  return out;
}

export const typeOf = (id: string): FunctionType | undefined => FUNCTION_TYPES.find((t) => t.id === id);
export const typesFor = (kind: Room['kind']) => FUNCTION_TYPES.filter((t) => t.room === kind);
export const bookingById = (w: World, id: number | undefined) => (id === undefined ? undefined : w.functions.bookings.find((b) => b.id === id));

/** Events still to come (or running) in this room, soonest first. */
export function upcoming(w: World, roomId: number): Booking[] {
  return w.functions.bookings.filter((b) => b.roomId === roomId && b.status !== 'done').sort((a, b) => a.day - b.day);
}

/** Finished events, most recent first (all rooms, or one). */
export function history(w: World, roomId?: number): Booking[] {
  return w.functions.bookings.filter((b) => b.status === 'done' && (roomId === undefined || b.roomId === roomId)).sort((a, b) => b.day - a.day || b.id - a.id);
}

/** The event booked in this room on this day, if any. */
export function onDay(w: World, roomId: number, day: number): Booking | undefined {
  return w.functions.bookings.find((b) => b.roomId === roomId && b.day === day);
}

/** The event running in this room right now (guests on their way or there). */
export function current(w: World, r: Room): Booking | undefined {
  return w.functions.bookings.find((b) => b.roomId === r.id && b.status === 'on');
}

/** Is this attendee's event still going? */
export function running(w: World, p: Person): boolean {
  const b = bookingById(w, p.fn);
  return !!b && b.status === 'on' && w.t < at(b.day, b.end);
}

/** "today", "tomorrow" or the day of the week. */
export function dayLabel(w: World, day: number): string {
  const d = day - dayOf(w.t);
  return d === 0 ? 'today' : d === 1 ? 'tomorrow' : d < 0 ? `${-d} day${d === -1 ? '' : 's'} ago` : WEEKDAYS[weekdayOf(day * DAY)];
}

export function timeText(h: number): string {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ───────────────────────── appeal ─────────────────────────
/** What organisers think of the places to eat and drink near this room. */
export function amenityLines(w: World, r: Room) {
  return hotel.amenityLines(w, r, FUNCTIONS.WANTS[r.kind as FunctionRoomKind] ?? {});
}

/** How much organisers like this room, 0–100, and why. It decides how often the room is booked. */
export function appeal(w: World, r: Room): SatResult {
  const parts: SatPart[] = [{ label: 'Base', value: 50 }];
  parts.push({ label: 'Getting there (guests\' trips)', value: Math.round((r.tripScore - 70) * BALANCE.SAT_COMMUTE_WEIGHT) });
  // big rooms are sold on the view; a meeting room much less
  const big = r.kind !== 'conferenceRoom';
  const view = Math.round(Math.min(big ? 15 : 8, Math.max(0, r.level) * (big ? 0.5 : 0.3)));
  if (view) parts.push({ label: 'Height & view', value: view });
  const lines = amenityLines(w, r);
  const am = Math.round(clamp(lines.reduce((t, l) => t + l.sat, 0), AMENITY.SAT_MIN, AMENITY.SAT_MAX));
  const food = lines.find((l) => l.amenity === 'food');
  if (am) parts.push({ label: food && food.have >= 0.99 ? 'Places to eat & drink nearby' : food && food.have > 0 ? 'Restaurants: a long trip' : 'No restaurants nearby', value: am });
  const rooms = hotel.roomsForRank(w);
  if (rooms) parts.push({ label: 'Your hotel (for guests staying over)', value: Math.round(Math.min(10, rooms * 0.5)) });
  const reviews = Math.round((w.functions.rating - FUNCTIONS.START_RATING) * FUNCTIONS.RATING_APPEAL);
  if (reviews) parts.push({ label: 'Past events', value: reviews });
  const rate = FUNCTIONS.RATES[r.tier];
  if (rate.appeal) parts.push({ label: `Price: ${rate.name}`, value: rate.appeal });
  const dirt = r.dirt ?? 0;
  if (dirt > CLEANING.NOTICE_FROM) parts.push({ label: 'Dirty room', value: -Math.round((dirt - CLEANING.NOTICE_FROM) * CLEANING.ROOM_PENALTY) });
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
  return { total: clamp(parts.reduce((t, p) => t + p.value, 0), 0, 100), parts };
}

/** Chance this room ends up booked on `day` (given the whole booking window), 0–1. */
export function dayChance(w: World, r: Room, day: number, appealNow = appeal(w, r).total): number {
  const wd = weekdayOf(day * DAY);
  const base = typesFor(r.kind).reduce((t, x) => t + x.days[wd] * seasons.functionMul(w, day, x.id), 0);
  const rep = 0.6 + w.reputation / 125;
  const p = base * (appealNow / FUNCTIONS.APPEAL_PAR) ** 2 * FUNCTIONS.RATES[r.tier].demand * rep * (1 + w.reviews.buzz);
  return clamp(p, 0, FUNCTIONS.MAX_CHANCE);
}

/** About how many events (of one type, or all) this room should get over the next `days` days at its current appeal. */
export function expected(w: World, r: Room, days: number, type?: string): number {
  const today = dayOf(w.t);
  let n = 0;
  for (let d = today + 1; d <= today + days; d++) {
    const wd = weekdayOf(d * DAY);
    const all = typesFor(r.kind).map((x) => x.days[wd] * seasons.functionMul(w, d, x.id));
    const total = all.reduce((a, b) => a + b, 0);
    if (total <= 0) continue;
    const share = type ? all[typesFor(r.kind).findIndex((x) => x.id === type)] / total : 1;
    n += dayChance(w, r, d, r.sat) * (share || 0);
  }
  return n;
}

/** Roughly how many events a week this room gets at its current appeal. */
export function perWeek(w: World, r: Room): number {
  let n = 0;
  for (let d = 0; d < 7; d++) n += dayChance(w, r, d, r.sat);
  return n;
}

// ───────────────────────── bookings ─────────────────────────
/** Every hour: refresh each room's appeal, start and finish today's events, and once a day take bookings. */
export function hourly(w: World) {
  const rooms = functionRooms(w);
  if (!rooms.length && !w.functions.bookings.length) return;
  for (const r of rooms) r.sat = appeal(w, r).total;
  const today = dayOf(w.t), h = hourOf(w.t);
  for (const b of [...w.functions.bookings]) {
    if (b.status === 'done') continue;
    const r = w.rooms.get(b.roomId);
    if (!r) { drop(w, b); continue; }
    if (b.status === 'booked' && (b.day < today || (b.day === today && h >= b.end))) { drop(w, b); continue; }
    if (b.status === 'booked' && b.day === today && h >= Math.floor(b.start - (typeOf(b.type)?.doors ?? FUNCTIONS.ARRIVE_EARLY))) begin(w, b, r);
    if (b.status === 'on' && w.t >= at(b.day, b.end)) finish(w, b, r);
  }
  if (Math.floor(h) === FUNCTIONS.BOOK_HOUR) takeBookings(w, rooms, 1, false);
  const done = history(w);
  if (done.length > KEEP_DONE) { const old = new Set(done.slice(KEEP_DONE)); w.functions.bookings = w.functions.bookings.filter((b) => !old.has(b)); }
}

/** One round of bookings for the coming week (`share` < 1 for a partial round). */
function takeBookings(w: World, rooms: Room[], share: number, quiet: boolean) {
  const today = dayOf(w.t);
  for (const r of rooms) {
    if (r.closed || r.noAccess) continue;
    for (let k = 1; k <= FUNCTIONS.LEAD_DAYS; k++) {
      const day = today + k;
      if (onDay(w, r.id, day)) continue;
      const p = dayChance(w, r, day, r.sat);
      if (w.rng.chance(share * (1 - Math.pow(1 - p, 1 / FUNCTIONS.LEAD_DAYS)))) book(w, r, day, { quiet });
    }
  }
}

function pickType(w: World, r: Room, day: number): FunctionType | undefined {
  const wd = weekdayOf(day * DAY);
  const opts = typesFor(r.kind).map((t) => ({ v: t, wt: t.days[wd] * seasons.functionMul(w, day, t.id) }));
  return incidents.weighted(w, opts) ?? undefined;
}

function nameFor(w: World, t: FunctionType): string {
  const topic = w.rng.pick(TOPICS[t.id] ?? [t.name.toLowerCase()]);
  switch (t.host) {
    case 'company': return `${w.rng.pick(COMPANIES)} ${topic}`;
    case 'couple': { const a = randomSurname(w.rng); let b = randomSurname(w.rng); if (b === a) b = randomSurname(w.rng); return `${a}–${b} wedding`; }
    case 'charity': return `The ${topic}`;
    case 'person': return `${randomName(w.rng).split(' ')[0]}'s ${topic}`;
  }
}

/** Fee for an event of this type and size at the room's price level. */
export function feeFor(r: Room, t: FunctionType, guests: number, mul = 1): number {
  return Math.round((guests * t.fee * FUNCTIONS.RATES[r.tier].price * mul * upg.mul(r, 'price')) / 10) * 10;
}

/** Book an event in the room on `day` (a random kind that suits the day, unless given). */
export function book(w: World, r: Room, day: number, opts: { type?: FunctionType; feeMul?: number; deal?: boolean; quiet?: boolean; crowd?: number } = {}): Booking | null {
  if (onDay(w, r.id, day)) return null;
  const t = opts.type ?? pickType(w, r, day);
  if (!t) return null;
  // a `cap` upgrade (an extra seating tier) holds more, and more come
  const cap = upg.capacity(r);
  const guests = Math.min(cap, Math.round(w.rng.int(t.guests[0], t.guests[1]) * (opts.crowd ?? 1) * upg.mul(r, 'cap')));
  const b: Booking = {
    id: w.functions.nextId++, roomId: r.id, type: t.id, name: nameFor(w, t), day, start: t.start, end: t.end, guests,
    fee: feeFor(r, t, guests, opts.feeMul), status: 'booked', deal: opts.deal || undefined,
  };
  w.functions.bookings.push(b);
  w.stateVersion++;
  if (!opts.quiet) w.notify('info', `${t.emoji} New booking: ${b.name} in the ${ROOMS[r.kind].name} on ${levelName(r.level)}, ${dayLabel(w, day)} ${timeText(b.start)} (${guests} guests, $${b.fee.toLocaleString()}).`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
  return b;
}

/** Forget a booking that can't happen (its room is gone, or its day passed unnoticed). */
function drop(w: World, b: Booking) {
  w.functions.bookings = w.functions.bookings.filter((x) => x !== b);
  for (const p of [...w.persons.values()]) if (p.kind === 'attendee' && p.fn === b.id) people.removePerson(w, p.id);
  w.stateVersion++;
}

// ───────────────────────── on the day ─────────────────────────
/** The day has come: the organiser pays, and the guests set off. */
function begin(w: World, b: Booking, r: Room) {
  b.status = 'on'; b.here = 0; b.tripSum = 0;
  w.income('Functions', b.fee);
  w.charge(Math.round(b.fee * FUNCTIONS.CATERING_SHARE), 'Function catering');
  spawn(w, b, r, b.guests, false);
  w.stateVersion++;
}

/** Create `n` attendees: on their way (arriving around the start), or already in the room (after a reload). */
function spawn(w: World, b: Booking, r: Room, n: number, placed: boolean) {
  const t = typeOf(b.type);
  const t0 = at(b.day, b.start - (t?.doors ?? FUNCTIONS.ARRIVE_EARLY)), t1 = at(b.day, b.start + FUNCTIONS.ARRIVE_LATE);
  const end = at(b.day, b.end);
  for (let i = 0; i < n; i++) {
    const p = people.newPerson(w, 'attendee', { work: r.id, fn: b.id });
    // an expo's visitors drift in over the day and each stays a while; everyone else comes together and leaves at the end
    const come = t?.arrive ? at(b.day, b.start + w.rng.range(t.arrive[0], t.arrive[1])) : t0 + w.rng.next() * (t1 - t0);
    const go = t?.stay ? Math.min(end, come + w.rng.range(t.stay[0], t.stay[1]) * HOUR) : end + w.rng.range(0, 6) * MIN;
    if (placed) { p.came = true; people.enterRoom(w, p, r); }
    else w.events.push(Math.max(w.t + 0.2 * MIN, come), { pid: p.id, act: 'fnArrive' });
    if (t?.lunchOut && w.rng.chance(t.lunchOut)) {
      const lunch = at(b.day, FUNCTIONS.LUNCH + w.rng.range(0, 0.4));
      if (lunch > Math.max(w.t, come) && lunch < go) w.events.push(lunch, { pid: p.id, act: 'trip:food' });
    }
    w.events.push(Math.max(w.t + MIN, go), { pid: p.id, act: 'fnEnd' });
  }
}

/** An attendee's arrival time ('fnArrive'): off to the event. */
export function arrive(w: World, p: Person) {
  const b = bookingById(w, p.fn);
  const r = b ? w.rooms.get(b.roomId) : undefined;
  if (!b || !r || !running(w, p)) { people.removePerson(w, p.id); return; }
  people.arriveFromOutside(w, p, r, 'arrive');
}

/** Reached the function room (`score`: how the trip went, 0–100). */
export function arrived(w: World, p: Person, r: Room, score: number) {
  if (p.came) return;
  p.came = true;
  const b = bookingById(w, p.fn);
  if (!b) return;
  b.here = (b.here ?? 0) + 1;
  b.tripSum = (b.tripSum ?? 0) + score;
  w.ledger.visitors++;
  cleaning.addDirt(w, r, CLEANING.PER_CUSTOMER[r.kind] ?? 0);
}

/** The event is over ('fnEnd'): maybe a drink at a bar, then home. */
export function leave(w: World, p: Person) {
  if (p.where !== 'room') return;
  const t = typeOf(bookingById(w, p.fn)?.type ?? '');
  if (p.roomId === p.work && t?.drinksAfter && w.rng.chance(t.drinksAfter) && people.goOut(w, p, 'nightlife', 110)) return;
  people.goExit(w, p, 'leave');
}

/** How an event went, 0–100: the room, the guests' trips, and the share who never made it. */
export function judge(w: World, b: Booking, r: Room): number {
  const here = b.here ?? 0;
  const trips = here ? (b.tripSum ?? 0) / here : r.tripScore;
  const lost = Math.max(0, b.guests - here) / Math.max(1, b.guests);
  return Math.round(clamp(FUNCTIONS.JUDGE_APPEAL * appeal(w, r).total + FUNCTIONS.JUDGE_TRIPS * trips - FUNCTIONS.NO_SHOW_PENALTY * lost, 0, 100));
}

export function scoreWord(s: number): string {
  return s >= 80 ? 'a triumph' : s >= 65 ? 'a success' : s >= 50 ? 'fine' : s >= 35 ? 'disappointing' : 'a disaster';
}

/** The event is over: how it went moves the organisers' rating. */
function finish(w: World, b: Booking, r: Room) {
  b.status = 'done';
  b.score = judge(w, b, r);
  w.functions.held++;
  seasons.count(w, 'events');
  if (b.type === 'wedding') seasons.count(w, 'weddings');
  w.functions.rating += (b.score - w.functions.rating) * FUNCTIONS.RATING_WEIGHT;
  // anyone who never got going goes home
  for (const p of [...w.persons.values()]) if (p.kind === 'attendee' && p.fn === b.id && p.where === 'outside') people.removePerson(w, p.id);
  const t = typeOf(b.type);
  const lost = Math.max(0, b.guests - (b.here ?? 0));
  const why = lost > b.guests * 0.15 ? ` ${lost} of ${b.guests} guests never made it.` : b.score < 50 && (b.tripSum ?? 0) / Math.max(1, b.here ?? 0) < 60 ? ' Guests complained about the wait for the lifts.' : '';
  w.notify(b.score >= 65 ? 'good' : b.score < 45 ? 'warn' : 'info', `${t?.emoji ?? '📅'} ${b.name} was ${scoreWord(b.score)}.${why}`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
  w.stateVersion++;
}

// ───────────────────────── the hotel ─────────────────────────
/** Extra hotel bookings tonight from out-of-town guests at today's events (0.3 = +30%). */
export function hotelBoost(w: World): number {
  const today = dayOf(w.t);
  let want = 0;
  for (const b of w.functions.bookings) if (b.day === today && b.status !== 'done') want += b.guests * (typeOf(b.type)?.overnight ?? 0);
  if (!want) return 0;
  const rooms = hotel.hotelRooms(w).length;
  return rooms ? Math.min(FUNCTIONS.HOTEL_BOOST_MAX, want / 2 / rooms) : 0;
}

/** Today's events, for the hotel's booking note. */
export function todays(w: World): Booking[] {
  const today = dayOf(w.t);
  return w.functions.bookings.filter((b) => b.day === today && b.status !== 'done');
}

// ───────────────────────── demolition, reloads and away time ─────────────────────────
/** The room is being demolished: its events are cancelled and its guests go home. */
export function roomGone(w: World, r: Room) {
  const lost = upcoming(w, r.id);
  for (const b of lost) drop(w, b);
  w.functions.bookings = w.functions.bookings.filter((b) => b.roomId !== r.id || b.status === 'done');
  if (lost.length) w.notify('warn', `${lost.length} event${lost.length > 1 ? 's' : ''} booked in the ${ROOMS[r.kind].name} ${lost.length > 1 ? 'were' : 'was'} cancelled.`);
}

/** After a reload or time away (the events queue was cleared): attendees still here carry on, or go home. */
export function placeAttendee(w: World, p: Person) {
  const b = bookingById(w, p.fn);
  const r = b ? w.rooms.get(b.roomId) : undefined;
  if (!b || !r || b.status !== 'on' || w.t >= at(b.day, b.end) - 0.1 * HOUR) { w.persons.delete(p.id); return; }
  if (p.came) people.enterRoom(w, p, r);
  else w.events.push(w.t + w.rng.range(0.05, 0.4) * HOUR, { pid: p.id, act: 'fnArrive' });
  w.events.push(at(b.day, b.end) + w.rng.range(0, 6) * MIN, { pid: p.id, act: 'fnEnd' });
}

/** After loading a save (attendees aren't saved): put the guests of a running event back. */
export function resync(w: World) {
  for (const b of w.functions.bookings) {
    if (b.status !== 'on') continue;
    const r = w.rooms.get(b.roomId);
    if (!r || w.t >= at(b.day, b.end) - 0.1 * HOUR) continue;
    let have = 0;
    for (const p of w.persons.values()) if (p.kind === 'attendee' && p.fn === b.id) have++;
    if (have) continue;
    spawn(w, b, r, b.here ?? 0, true);
    // the rest are still on their way (arriving over the next half hour)
    const rest = b.guests - (b.here ?? 0);
    if (rest > 0) spawn(w, b, r, rest, false);
  }
}

/** Coming back after time away: events that fell in that time were held (and paid); the calendar fills up again. */
export function catchUp(w: World, days: number): { income: number; expenses: number } {
  let income = 0, expenses = 0;
  for (const b of [...w.functions.bookings]) {
    if (b.status === 'done' || at(b.day, b.end) > w.t) continue;
    const r = w.rooms.get(b.roomId);
    if (!r) { drop(w, b); continue; }
    if (b.status === 'booked') { income += b.fee; expenses += Math.round(b.fee * FUNCTIONS.CATERING_SHARE); }
    b.status = 'done';
    b.here = b.guests; b.tripSum = r.tripScore * b.guests;
    b.score = judge(w, b, r);
    w.functions.held++;
    w.functions.rating += (b.score - w.functions.rating) * FUNCTIONS.RATING_WEIGHT;
  }
  for (const p of [...w.persons.values()]) if (p.kind === 'attendee' && !running(w, p)) people.removePerson(w, p.id);
  const rooms = functionRooms(w);
  for (const r of rooms) r.sat = appeal(w, r).total;
  for (let i = 0; i < Math.min(FUNCTIONS.LEAD_DAYS, Math.ceil(days)); i++) takeBookings(w, rooms, Math.min(1, days - i), true);
  return { income, expenses };
}

/** Numbers for the function room panel. */
export function summary(w: World) {
  const y = w.stats[w.stats.length - 1];
  return { held: w.functions.held, rating: w.functions.rating, takingsYesterday: y?.breakdown['Functions'] ?? 0 };
}

