import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BUSINESS } from '../data/business';
import { CLEANING } from '../data/cleaning';
import { ROOMS, isOperated, isVenue, type RoomKind } from '../data/rooms';
import { AMENITY_OF } from '../data/tenants';
import { DAY, HOUR, hourOf, isWeekend } from './time';
import * as business from './business';
import * as people from './people';
import type { Room } from './types';
import manifest from '../../public/assets/manifest.json';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
// venues a tenant or you run (the Sky Garden is the tower's own, free to visit)
const VENUES = (Object.keys(ROOMS) as RoomKind[]).filter((k) => isVenue(k) && !isOperated(k));

/** Run a business with its minimum crew (skill 3). */
function runWithCrew(w: World, r: Room) {
  expect(business.startRunning(w, r)).toBeNull();
  for (const rd of BUSINESS[r.kind]!.roles) {
    for (let i = 0; i < rd.min; i++) {
      const c = business.candidates(w, r, rd.id)[i % 3];
      const s = business.hire(w, r, rd.id, { ...c, name: `${c.name} ${i}`, skill: 3, wage: business.fairWage(rd, 3) });
      expect(typeof s).not.toBe('string');
    }
  }
}

function runDays(w: World, days: number) { for (let t = 0; t < days * DAY; t += 2) w.advance(2); }

/** A floor of homes on 1F with a venue right after them, reachable by stairs. */
function street(venue: RoomKind, tenant = 'family', homes: RoomKind[] = ['apt3Bed', 'apt3Bed']) {
  const w = World.create('Venues');
  w.funds = 1e7; w.stars = 3; w.rng.state = 99;
  ok(w.paintRooms('lobby', 0, 10, 60));
  ok(w.buildFloor(1, 10, 59));
  let x = 16;
  const hs: Room[] = [];
  for (const k of homes) { ok(w.placeRoom(k, 1, x)); hs.push(w.roomAt(1, x)!); x += ROOMS[k].tiles; }
  ok(w.placeRoom(venue, 1, x));
  ok(w.placeTransport('stairs', 12, 0, 1));
  w.afterConstruction();
  for (const h of hs) { h.status = 'occupied'; h.tenant = tenant; people.createOccupants(w, h); }
  return { w, homes: hs, venue: w.roomAt(1, x)! };
}

describe('new business types', () => {
  it('every venue has a business, an amenity, dirt, a model and a crew it can open with', () => {
    const man = manifest.assets as Record<string, { size: number[] }>;
    for (const k of VENUES) {
      const def = BUSINESS[k];
      expect(def, k).toBeDefined();
      expect(AMENITY_OF[k]?.length, k).toBeGreaterThan(0);
      expect(CLEANING.PER_CUSTOMER[k], k).toBeGreaterThan(0);
      expect(man[ROOMS[k].asset], ROOMS[k].asset).toBeDefined();
      expect(man[ROOMS[k].asset].size[0], k).toBeCloseTo(ROOMS[k].tiles * 2, 3);
      for (const m of def!.menu) expect(m.price, `${k} ${m.id}`).toBeGreaterThan(m.cost);
      expect(ROOMS[k].hours![1]).toBeLessThanOrEqual(24);
    }
  });

  it('a family shops for groceries at the supermarket next door', () => {
    const { w, venue } = street('supermarket');
    runWithCrew(w, venue);
    runDays(w, 3);
    expect(venue.customersToday + venue.customersYesterday).toBeGreaterThan(0);
  });

  it('the daycare takes drop-offs on weekdays and is closed at weekends', () => {
    const { w, venue } = street('daycare', 'family', ['apt3Bed', 'apt3Bed', 'apt3Bed']);
    runWithCrew(w, venue);
    runDays(w, 3);
    const weekday = venue.bizY!;
    expect(venue.customersYesterday).toBeGreaterThan(0);
    expect(weekday.revenue).toBeGreaterThan(0);
    // jump to Saturday noon: closed, staff stay home, no wages
    while (!isWeekend(w.t)) runDays(w, 1);
    for (let t = 0; t < 5 * HOUR; t += 2) w.advance(2);
    expect(business.isOpenNow(w, venue)).toBe(false);
    expect(business.staffOf(w, venue.id).every((s) => w.persons.get(s.personId!)!.where !== 'room')).toBe(true);
    expect(venue.biz?.wages ?? 0).toBe(0);
  });

  it('a self-service laundromat opens and serves with nobody on staff', () => {
    const { w, venue } = street('laundromat', 'student', ['aptStudio', 'aptStudio', 'aptStudio', 'aptStudio', 'apt1Bed', 'apt1Bed']);
    expect(business.startRunning(w, venue)).toBeNull();
    expect(business.staffingProblem(w, venue)).toBeNull();
    expect(business.capacityPerHour(w, venue)).toBe(Infinity);
    while (hourOf(w.t) < 12) w.advance(2); // midday, nobody hired
    expect(business.isOpenNow(w, venue)).toBe(true);
    expect(business.serveCustomer(w, venue)).toBe(true);
    runDays(w, 1);
    expect(venue.bizY!.served).toBeGreaterThan(0);
    expect(venue.bizY!.wages).toBe(0);
  });

  it('staff still on their way out from last night when the shift starts come in once they\'re out', () => {
    const { w, venue } = street('fastFood');
    runWithCrew(w, venue);
    runDays(w, 1);
    // just before the crew's morning call, put them all back in and send them home again, as if
    // they'd been stuck in a lift queue since closing
    while (hourOf(w.t) < 6.9) w.advance(2);
    for (const s of business.staffOf(w, venue.id)) {
      const p = w.persons.get(s.personId!)!;
      people.placeIn(w, p, venue);
      people.goExit(w, p, 'leave');
    }
    expect(business.staffOf(w, venue.id).some((s) => w.persons.get(s.personId!)!.where === 'moving')).toBe(true);
    while (hourOf(w.t) < 12) w.advance(2);
    expect(business.isOpenNow(w, venue)).toBe(true);
  });

  it('office workers go for a drink after work', () => {
    const w = World.create('Bar');
    w.funds = 1e7; w.stars = 3; w.rng.state = 3;
    ok(w.paintRooms('lobby', 0, 10, 60));
    ok(w.buildFloor(1, 10, 59));
    for (const x of [16, 26, 36]) ok(w.placeRoom('coworking', 1, x));
    ok(w.placeRoom('bar', 1, 46));
    ok(w.placeTransport('stairs', 12, 0, 1));
    w.afterConstruction();
    for (const x of [16, 26, 36]) { const r = w.roomAt(1, x)!; r.status = 'occupied'; r.tenant = 'startup'; people.createOccupants(w, r); }
    const bar = w.roomAt(1, 46)!;
    bar.status = 'occupied'; // leased: open whenever it's in hours
    let workers = 0;
    for (let d = 0; d < 3; d++) {
      runDays(w, 1);
      workers += bar.customersYesterday;
    }
    expect(workers).toBeGreaterThan(0);
  });

  it('a Sky Bar draws more visitors the higher it is', () => {
    const w = World.create('Sky');
    const low = { kind: 'rooftopBar', level: 1 } as Room, high = { kind: 'rooftopBar', level: 30 } as Room;
    expect(people.drawOf(high)).toBeGreaterThan(people.drawOf(low));
    expect(people.drawOf({ kind: 'cafe', level: 30 } as Room)).toBe(ROOMS.cafe.draw);
    void w;
  });
});
