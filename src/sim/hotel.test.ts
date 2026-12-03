import { describe, expect, it } from 'vitest';
import { World } from './world';
import { HOTEL } from '../data/hotel';
import { DAY, HOUR, at, dayOf } from './time';
import * as hotel from './hotel';
import * as cleaning from './cleaning';
import * as economy from './economy';
import { STAR_RANKS } from '../data/stars';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
function run(w: World, seconds: number) { for (let t = 0; t < seconds; t += 2) w.advance(2); }
function runTo(w: World, day: number, hour: number) { run(w, at(day, hour) - w.t); }

/** A small hotel: 12 Standard Rooms on floors 1–3, a lift, a café and a restaurant. Front Desk optional. */
function tower(desk = true): World {
  const w = World.create('Hotel');
  w.funds = 2_000_000; w.stars = 3; w.reputation = 70; w.rng.state = 4242;
  ok(w.paintRooms('lobby', 0, 0, 19));
  if (desk) ok(w.placeRoom('frontDesk', 0, 20));
  for (let l = 1; l <= 3; l++) for (const x of [0, 4, 8, 12]) ok(w.placeRoom('hotelStandard', l, x));
  ok(w.placeRoom('cafe', 1, 20)); ok(w.placeRoom('restaurant', 2, 20));
  ok(w.placeTransport('liftStd', 16, 0, 3, 2));
  // the café and restaurant are let and trading
  for (const v of [w.roomAt(1, 20)!, w.roomAt(2, 20)!]) v.status = 'occupied';
  w.afterConstruction();
  return w;
}

const guests = (w: World) => [...w.persons.values()].filter((p) => p.kind === 'guest');

describe('the hotel', () => {
  it('takes no bookings without a Front Desk, and only floor 0 or sky lobby floors take one', () => {
    const w = tower(false);
    runTo(w, 0, 21);
    expect(guests(w).length).toBe(0);
    expect(w.checkRoom('frontDesk', 1, 30).ok).toBe(false);
    expect(w.checkRoom('frontDesk', 15, 30).reason).not.toBe('Ground floor or a sky lobby floor (15, 30, 45 …)');
    expect(w.checkRoom('frontDesk', 0, 30).ok).toBe(true);
  });

  it('books rooms in the afternoon; guests queue at the desk, pay, go up and count as population', () => {
    const w = tower();
    const pop0 = w.population;
    runTo(w, 0, 16);
    const booked = hotel.hotelRooms(w).filter((r) => r.occupants.length);
    expect(booked.length).toBeGreaterThan(3);
    expect(w.population).toBe(pop0 + guests(w).length);
    // someone is in line at the desk at some point
    let sawLine = false;
    for (let i = 0; i < 1800 && !sawLine; i++) { w.advance(2); sawLine = hotel.lineLength(w, w.roomAt(0, 20)!.id) > 0; }
    expect(sawLine).toBe(true);
    runTo(w, 0, 23.5);
    const taken = hotel.hotelRooms(w).filter((r) => r.occupants.length);
    expect(taken.every((r) => r.checkedIn)).toBe(true);
    // everyone checked in is in their room (or out at dinner)
    const inRoom = guests(w).filter((p) => p.where === 'room' && p.roomId === p.home);
    expect(inRoom.length).toBeGreaterThan(guests(w).length * 0.6);
    // they paid for their whole stay at check-in
    const paid = w.ledger.income['Hotel rooms'] ?? 0;
    const expected = taken.reduce((t, r) => t + hotel.nightlyRate(r) * ((w.persons.get(r.occupants[0])!.until ?? 0) - dayOf(w.t)), 0);
    expect(paid).toBe(expected);
    expect(w.ledger.expenses['Hotel supplies']).toBeGreaterThan(0);
  });

  it('guests check out in the morning; rooms need making up and housekeepers do it', () => {
    const w = tower();
    runTo(w, 0, 23);
    const firstNight = hotel.hotelRooms(w).filter((r) => r.occupants.length).map((r) => r.id);
    expect(firstNight.length).toBeGreaterThan(0);
    runTo(w, 1, 12);
    // some leave after one night: their rooms are waiting to be made up, and nobody does it
    const unmade = hotel.hotelRooms(w).filter(hotel.needsMakeUp);
    expect(unmade.length).toBeGreaterThan(0);
    expect(w.hotel.stays).toBeGreaterThan(0);
    expect(unmade.every((r) => !hotel.bookable(r))).toBe(true);
    // checked-out guests have left the building for good
    for (const p of guests(w)) expect(p.home).toBeDefined();
    // contract housekeepers on the late shift make them up
    cleaning.setContract(w, 2, 'late', true);
    runTo(w, 1, 21.5);
    expect(hotel.hotelRooms(w).filter(hotel.needsMakeUp).length).toBeLessThan(unmade.length);
    expect(w.ledger.expenses['Housekeeping contract']).toBeGreaterThan(0);
    // and new guests book the made-up rooms
    expect(hotel.hotelRooms(w).filter((r) => r.occupants.length).length).toBeGreaterThan(0);
  });

  it('in-house housekeepers work from a Linen Room; cleaners leave hotel rooms alone', () => {
    const w = tower();
    ok(w.placeRoom('linenRoom', 1, 24));
    w.afterConstruction();
    const linen = w.roomAt(1, 24)!;
    const hk = cleaning.hireCleaner(w, linen.id, 'early');
    expect(typeof hk).not.toBe('string');
    const p = w.persons.get((hk as { personId: number }).personId)!;
    expect(p.house).toBe(true);
    // a hotel room left messy: the housekeeper makes it up on the early shift
    const room = w.roomAt(3, 12)!;
    room.dirt = 100;
    w.stats.push({ day: 0, income: 0, expenses: 0, population: 0, avgSat: 0, visitors: 0, avgWait: 0, breakdown: {} });
    runTo(w, 1, 9);
    expect(room.dirt ?? 0).toBe(0);
    expect(w.ledger.expenses['Housekeeping wages']).toBeGreaterThan(0);
    // ordinary cleaners only clean (and wages are booked separately)
    expect(cleaning.dirtyPlaces(w).some((d) => d.key === room.id)).toBe(false);
  });

  it('appeal sets bookings: higher rates book less, noise and no restaurants hurt', () => {
    const w = tower();
    w.reputation = 30; // so a good room doesn't fill up at every rate
    const r = w.roomAt(2, 4)!;
    const base = hotel.appeal(w, r).total;
    const occStd = hotel.occupancy(w, r, base);
    r.tier = 3;
    expect(hotel.occupancy(w, r)).toBeLessThan(occStd * 0.6);
    r.tier = 0;
    expect(hotel.occupancy(w, r)).toBeGreaterThan(occStd);
    expect(hotel.nightlyRate(r)).toBe(Math.round(140 * HOTEL.RATES[0].price));
    r.tier = 1;
    // computeSat shows the same thing for hotel rooms
    expect(economy.computeSat(w, r).total).toBe(base);
    // a karaoke lounge upstairs is bad for sleep
    const noiseOf = () => hotel.appeal(w, w.roomAt(3, 12)!).parts.find((p) => p.label === 'Noisy neighbours')?.value ?? 0;
    const quiet = noiseOf();
    ok(w.placeRoom('karaoke', 4, 10));
    w.afterConstruction();
    expect(noiseOf()).toBeLessThan(quiet - 5);
    // with no restaurant or café nearby, guests are less keen
    const far = tower();
    far.reputation = 30;
    far.demolishRoom(far.roomAt(1, 20)!.id); far.demolishRoom(far.roomAt(2, 20)!.id);
    expect(hotel.appeal(far, far.roomAt(2, 4)!).total).toBeLessThan(base);
  });

  it('survives a save mid-stay, and the 4★ checklist counts rooms once there is a desk', () => {
    const w = tower();
    runTo(w, 0, 23);
    const n = guests(w).length;
    expect(n).toBeGreaterThan(0);
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(guests(w2).length).toBe(n);
    expect(w2.population).toBe(w.population);
    const taken = hotel.hotelRooms(w2).filter((r) => r.occupants.length);
    expect(taken.every((r) => r.checkedIn)).toBe(true);
    // they still check out after a reload
    runTo(w2, dayOf(w2.t) + 3, 12);
    expect(guests(w2).filter((p) => (p.until ?? 99) < dayOf(w2.t)).length).toBe(0);
    // checklist
    const req = STAR_RANKS[4].requirements.find((q) => q.hotelRooms)!;
    expect(economy.reqStatus(w, req)).toMatchObject({ met: true });
    const noDesk = tower(false);
    expect(economy.reqStatus(noDesk, req)).toMatchObject({ met: false, text: 'Needs a Front Desk' });
  });

  it('demolishing the Front Desk lets waiting guests up; demolishing a room sends its guests away', () => {
    const w = tower();
    runTo(w, 0, 15);
    const desk = w.roomAt(0, 20)!;
    for (let i = 0; i < 3000 && hotel.lineLength(w, desk.id) === 0; i++) w.advance(2);
    expect(hotel.lineLength(w, desk.id)).toBeGreaterThan(0);
    w.demolishRoom(desk.id);
    expect(guests(w).some((p) => p.roomId === desk.id)).toBe(false);
    const r = hotel.hotelRooms(w).find((x) => x.occupants.length)!;
    const ids = [...r.occupants];
    w.demolishRoom(r.id);
    for (const id of ids) expect(w.persons.has(id)).toBe(false);
    run(w, HOUR);
  });

  it('away time: stays that ended are over and rooms made up if there is housekeeping', async () => {
    const { catchUp } = await import('./offline');
    const w = tower();
    cleaning.setContract(w, 1, 'early', true);
    runTo(w, 0, 23.9);
    runTo(w, 1, 0.1);
    catchUp(w, 5 * 3600, 7);
    for (const r of hotel.hotelRooms(w)) {
      for (const pid of r.occupants) expect((w.persons.get(pid)?.until ?? 0)).toBeGreaterThan(dayOf(w.t));
      if (!r.occupants.length) expect(r.dirt ?? 0).toBe(0);
    }
    void DAY;
  });
});
