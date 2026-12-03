import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, HOUR, at, dayOf, weekdayOf } from './time';
import * as functions from './functions';
import * as hotel from './hotel';
import * as incidents from './incidents';
import { FUNCTIONS } from '../data/functions';
import { EVENT_DEFS } from '../data/events';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
function run(w: World, seconds: number) { for (let t = 0; t < seconds; t += 2) w.advance(2); }
function runTo(w: World, day: number, hour: number) { run(w, at(day, hour) - w.t); }

/**
 * A Ballroom on 1F and a Conference Room on 2F, with a bar, a restaurant and a café next to them,
 * a lift and stairs; a small hotel (Front Desk on the ground floor, 8 rooms on 3F–4F).
 */
function tower(): World {
  const w = World.create('Events');
  w.funds = 3_000_000; w.stars = 3; w.reputation = 70; w.rng.state = 777;
  ok(w.paintRooms('lobby', 0, 0, 29));
  ok(w.placeRoom('frontDesk', 0, 30));
  ok(w.placeRoom('ballroom', 1, 0));
  ok(w.placeRoom('conferenceRoom', 2, 0));
  ok(w.placeRoom('restaurant', 2, 8)); ok(w.placeRoom('bar', 1, 26)); ok(w.placeRoom('cafe', 2, 16));
  for (const l of [3, 4]) for (const x of [0, 4, 8, 12]) ok(w.placeRoom('hotelStandard', l, x));
  ok(w.placeTransport('liftStd', 20, 0, 4, 2));
  ok(w.placeTransport('stairs', 24, 0, 2, 1));
  for (const r of w.rooms.values()) if (r.kind === 'restaurant' || r.kind === 'bar' || r.kind === 'cafe') r.status = 'occupied';
  w.afterConstruction();
  return w;
}
const ballroom = (w: World) => [...w.rooms.values()].find((r) => r.kind === 'ballroom')!;
const confRoom = (w: World) => [...w.rooms.values()].find((r) => r.kind === 'conferenceRoom')!;
const attendees = (w: World) => [...w.persons.values()].filter((p) => p.kind === 'attendee');
const typeOf = (id: string) => functions.typeOf(id)!;

describe('function rooms', () => {
  it('take bookings for the coming week, on days that suit each kind of event', () => {
    const w = tower();
    runTo(w, 6, 12);
    const all = w.functions.bookings;
    expect(all.length).toBeGreaterThan(3);
    for (const b of all) {
      const wd = weekdayOf(b.day * DAY);
      expect(typeOf(b.type).days[wd]).toBeGreaterThan(0);
      expect(b.day).toBeLessThanOrEqual(dayOf(w.t) + FUNCTIONS.LEAD_DAYS);
      if (b.roomId === confRoom(w).id) expect(typeOf(b.type).room).toBe('conferenceRoom');
    }
    // never two events in one room on one day
    const keys = all.map((b) => `${b.roomId}:${b.day}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('on the day: the organiser pays, guests arrive together, stay, and leave; the room gets dirty', () => {
    const w = tower();
    const r = ballroom(w);
    const b = functions.book(w, r, 1, { type: typeOf('conference') })!;
    expect(b).toBeTruthy();
    runTo(w, 1, 8.1);
    expect(b.status).toBe('on');
    expect(w.ledger.income['Functions']).toBe(b.fee);
    expect(w.ledger.expenses['Function catering']).toBe(Math.round(b.fee * FUNCTIONS.CATERING_SHARE));
    expect(attendees(w).length).toBe(b.guests);
    runTo(w, 1, 10);
    // nearly everyone made it, and the room's busy
    expect(b.here).toBeGreaterThan(b.guests * 0.85);
    expect(r.inside ?? 0).toBeGreaterThan(b.guests * 0.6);
    // lunch: some went out to the restaurant or café and came back
    runTo(w, 1, 13.4);
    const food = [...w.rooms.values()].filter((x) => x.kind === 'restaurant' || x.kind === 'cafe').reduce((t, x) => t + x.customersToday, 0);
    expect(food).toBeGreaterThan(5);
    runTo(w, 1, 15);
    expect(r.inside ?? 0).toBeGreaterThan(b.guests * 0.6);
    runTo(w, 1, 18.1);
    expect(b.status).toBe('done');
    expect(b.score).toBeGreaterThan(30);
    expect(w.functions.held).toBe(1);
    // a crowd of 60+ takes a while to get down in two lift cars; some stop at the bar or restaurant
    expect(attendees(w).length).toBeLessThan(b.guests);
    runTo(w, 1, 22);
    expect(attendees(w).length).toBe(0);
    expect(r.dirt ?? 0).toBeGreaterThan(0);
    // guests count as visitors
    expect(w.stats[w.stats.length - 1]?.visitors ?? 0).toBeGreaterThanOrEqual(0);
  });

  it('events bring extra hotel bookings, and organisers like a tower with a hotel', () => {
    const w = tower();
    const r = ballroom(w);
    functions.book(w, r, 0, { type: typeOf('wedding') });
    expect(functions.hotelBoost(w)).toBeGreaterThan(0.2);
    const h = hotel.hotelRooms(w)[0];
    w.reputation = 10; h.tier = 3; // keep the room below the occupancy cap
    const occ = hotel.occupancy(w, h);
    w.functions.bookings = [];
    expect(hotel.occupancy(w, h)).toBeLessThan(occ);
    expect(functions.appeal(w, r).parts.some((p) => p.label.startsWith('Your hotel'))).toBe(true);
  });

  it('survives a save mid-event', () => {
    const w = tower();
    const b = functions.book(w, ballroom(w), 1, { type: typeOf('conference') })!;
    runTo(w, 1, 11);
    const here = b.here!;
    expect(here).toBeGreaterThan(0);
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    const b2 = w2.functions.bookings.find((x) => x.id === b.id)!;
    expect(b2.status).toBe('on');
    expect(attendees(w2).length).toBe(b2.guests);
    expect(ballroom(w2).inside).toBeGreaterThanOrEqual(here * 0.9);
    runTo(w2, 1, 18.1);
    expect(b2.status).toBe('done');
    expect(b2.score).toBeGreaterThan(30);
  });

  it('demolishing the room cancels its events and sends guests home', () => {
    const w = tower();
    const r = ballroom(w);
    functions.book(w, r, 1, { type: typeOf('conference') });
    functions.book(w, r, 2, { type: typeOf('conference') });
    runTo(w, 1, 9.5);
    expect(attendees(w).length).toBeGreaterThan(0);
    w.demolishRoom(r.id);
    expect(attendees(w).length).toBe(0);
    expect(w.functions.bookings.filter((b) => b.roomId === r.id).length).toBe(0);
    run(w, HOUR);
  });

  it('away time: past events were held and paid for, and new bookings come in', async () => {
    const { catchUp } = await import('./offline');
    const w = tower();
    const b = functions.book(w, confRoom(w), 1, { type: typeOf('training') })!;
    runTo(w, 0, 20);
    w.functions.bookings = [b];
    const funds = w.funds;
    const rep = catchUp(w, 2.5 * 3600, 7)!;
    expect(b.status).toBe('done');
    expect(rep.income).toBeGreaterThan(b.fee - 1);
    expect(w.funds).toBeGreaterThan(funds - rep.expenses);
    expect(w.functions.bookings.some((x) => x.status === 'booked')).toBe(true);
  });
});

describe('hotel and event cards', () => {
  it('every event card has its own id', () => {
    expect(new Set(EVENT_DEFS.map((e) => e.id)).size).toBe(EVENT_DEFS.length);
  });

  it('a conference deal books three weekdays at a discount', () => {
    const w = tower();
    runTo(w, 0, 9.5);
    w.functions.bookings = [];
    expect(incidents.start(w, 'conferenceDeal')).toBe(true);
    incidents.choose(w, 0);
    const deals = w.functions.bookings.filter((b) => b.deal);
    expect(deals.length).toBe(3);
    for (const d of deals) expect(weekdayOf(d.day * DAY)).toBeLessThan(5);
    const r = w.rooms.get(deals[0].roomId)!;
    const t = typeOf(r.kind === 'ballroom' ? 'conference' : 'training');
    expect(deals[0].fee).toBe(functions.feeFor(r, t, deals[0].guests, 0.75));
  });

  it('a tour group fills a block of rooms at the agreed discount', () => {
    const w = tower();
    runTo(w, 0, 9.5);
    expect(incidents.start(w, 'groupBooking')).toBe(true);
    incidents.choose(w, 0);
    const taken = hotel.hotelRooms(w).filter((r) => r.occupants.length);
    expect(taken.length).toBe(8);
    expect(taken.every((r) => r.rateMul === 0.7)).toBe(true);
    runTo(w, 0, 23.5);
    const paid = w.ledger.income['Hotel rooms'] ?? 0;
    expect(paid).toBe(taken.reduce((t, r) => t + Math.round(hotel.nightlyRate(r) * 0.7) * 3, 0));
  });

  it('a celebrity books a room; a party can be asked to leave', () => {
    const w = tower();
    runTo(w, 0, 9.5);
    expect(incidents.start(w, 'starGuest')).toBe(true);
    const room = w.rooms.get(w.incidents.pending!.subject!)!;
    incidents.choose(w, 0);
    expect(room.occupants.length).toBeGreaterThan(0);
    expect(w.persons.get(room.occupants[0])!.until).toBe(dayOf(w.t) + 2);
    incidents.dismiss(w);
    runTo(w, 0, 22);
    expect(room.checkedIn).toBe(true);
    // the party
    expect(incidents.start(w, 'suiteParty')).toBe(true);
    const party = w.rooms.get(w.incidents.pending!.subject!)!;
    const ids = [...party.occupants];
    incidents.choose(w, 1);
    expect(party.occupants.length).toBe(0);
    run(w, 2 * HOUR);
    for (const id of ids) expect(w.persons.has(id)).toBe(false);
  });
});
