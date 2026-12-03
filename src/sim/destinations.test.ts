import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, at, dayOf, weekdayOf } from './time';
import * as functions from './functions';
import * as incidents from './incidents';
import * as economy from './economy';
import * as people from './people';
import * as units from './units';
import { STAR_RANKS } from '../data/stars';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
function run(w: World, seconds: number) { for (let t = 0; t < seconds; t += 2) w.advance(2); }
function runTo(w: World, day: number, hour: number) { run(w, at(day, hour) - w.t); }

/** A Sky Arena on 1F (an escalator and stairs up from the lobby), an Expo Hall and a restaurant on 2F, a lift. */
function tower(): World {
  const w = World.create('Destinations');
  w.funds = 5_000_000; w.stars = 4; w.reputation = 70; w.rng.state = 4242;
  ok(w.paintRooms('lobby', 0, 0, 59));
  ok(w.placeRoom('skyArena', 1, 0));
  ok(w.placeRoom('expoHall', 2, 0));
  ok(w.placeRoom('restaurant', 2, 30));
  ok(w.placeTransport('escalator', 44, 0, 1));
  ok(w.placeTransport('stairs', 48, 0, 1));
  ok(w.placeTransport('liftStd', 52, 0, 2, 4));
  for (const r of w.rooms.values()) if (r.kind === 'restaurant') r.status = 'occupied';
  w.afterConstruction();
  return w;
}
const room = (w: World, kind: string) => [...w.rooms.values()].find((r) => r.kind === kind)!;
const here = (w: World, roomId: number) => [...w.persons.values()].filter((p) => p.kind === 'attendee' && p.where === 'room' && p.roomId === roomId).length;

describe('destinations', () => {
  it('an Expo Hall\'s visitors drift in over the day, and leave a few hours later', () => {
    const w = tower();
    const expo = room(w, 'expoHall');
    w.functions.bookings = [];
    const day = dayOf(w.t) + 1;
    const b = functions.book(w, expo, day, { type: functions.typeOf('tradeFair'), quiet: true })!;
    expect(b.guests).toBeGreaterThanOrEqual(140);
    runTo(w, day, 11.5);
    const early = b.here ?? 0;
    runTo(w, day, 15);
    const later = b.here ?? 0;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(b.guests * 0.5); // not everyone at once
    expect(later).toBeGreaterThan(early);
    expect(here(w, expo.id)).toBeLessThan(later); // some have been and gone
    runTo(w, day, 18);
    expect(b.status).toBe('done');
    expect(b.here).toBeGreaterThan(b.guests * 0.8);
  });

  it('a Sky Arena concert brings hundreds of fans at once, and pays per fan', () => {
    const w = tower();
    const arena = room(w, 'skyArena');
    w.functions.bookings = [];
    const day = dayOf(w.t) + 1;
    const t = functions.typeOf('concert')!;
    const b = functions.book(w, arena, day, { type: t, quiet: true })!;
    expect(b.guests).toBeGreaterThanOrEqual(320);
    expect(b.fee).toBe(functions.feeFor(arena, t, b.guests));
    runTo(w, day, 20.25);
    expect(b.status).toBe('on'); // doors open, fee paid
    expect(here(w, arena.id)).toBeGreaterThan(b.guests * 0.5); // with only an escalator, stairs and one lift: most, not all
    runTo(w, day, 23.5);
    expect(b.status).toBe('done');
    expect(here(w, arena.id)).toBe(0); // everyone went home together
  });

  it('a promoter\'s flat-fee tour date books a Friday or Saturday concert', () => {
    const w = tower();
    runTo(w, 0, 9.5);
    w.functions.bookings = [];
    expect(incidents.start(w, 'tourDate')).toBe(true);
    incidents.choose(w, 0);
    const deal = w.functions.bookings.find((b) => b.deal)!;
    expect(deal.type).toBe('concert');
    expect([4, 5]).toContain(weekdayOf(deal.day * DAY));
  });

  it('a weekend expo pitch books Saturday and Sunday', () => {
    const w = tower();
    runTo(w, 0, 9.5);
    w.functions.bookings = [];
    expect(incidents.start(w, 'expoPitch')).toBe(true);
    incidents.choose(w, 0);
    const days = w.functions.bookings.filter((b) => b.deal).map((b) => weekdayOf(b.day * DAY)).sort();
    expect(days).toEqual([5, 6]);
  });

  it('★5 asks for an event venue: either one counts', () => {
    const w = World.create('Venue');
    w.funds = 5_000_000; w.stars = 4;
    const q = STAR_RANKS[5].requirements.find((r) => r.anyRoom)!;
    expect(economy.reqStatus(w, q).met).toBe(false);
    ok(w.paintRooms('lobby', 0, 0, 40));
    ok(w.placeRoom('expoHall', 1, 0));
    expect(economy.reqStatus(w, q).met).toBe(true);
  });

  it('a Sky Garden is green space for homes that can reach it, and an Observation Deck draws more the higher it is', () => {
    const w = World.create('Garden');
    w.funds = 5_000_000; w.stars = 4;
    ok(w.paintRooms('lobby', 0, 0, 40));
    ok(w.placeRoom('skyGarden', 1, 0));
    ok(w.placeRoom('apartment', 1, 20));
    ok(w.placeTransport('stairs', 30, 0, 1));
    w.afterConstruction();
    units.refreshAmenities(w);
    expect(w.amenity.get(1)?.green).toBeDefined();
    ok(w.placeRoom('observationDeck', 2, 0));
    ok(w.placeRoom('observationDeck', 30, 0));
    const low = w.roomAt(2, 0)!, high = w.roomAt(30, 0)!;
    expect(people.drawOf(high)).toBeGreaterThan(people.drawOf(low) * 2);
  });
});
