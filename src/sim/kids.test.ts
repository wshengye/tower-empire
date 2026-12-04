import { describe, expect, it } from 'vitest';
import { World } from './world';
import { at, hourOf, isWeekend } from './time';
import * as kids from './kids';
import * as people from './people';
import * as seasons from './seasons';
import * as units from './units';
import { computeSat } from './economy';
import { ROOMS, type RoomKind } from '../data/rooms';
import { KIDS } from '../data/kids';
import { EVENT_DEFS } from '../data/events';
import type { Person, Room } from './types';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/**
 * Three family homes on 2F, kids' places on 1F (leased and open), a lift, and the roof of 2F
 * free for a playground. Starts at 05:00 on `day` (day 0 is a Monday in spring; days 30–59 are summer).
 */
function tower(day: number, places: RoomKind[] = []) {
  const w = World.create('Kids');
  w.seasonsOn = true;
  w.funds = 1e7; w.stars = 3; w.level = 25; w.sandbox = true; w.rng.state = 77;
  // the weather is seeded when a tower is made (at random): pin it so every run has the same summer days
  w.season.seed = 77;
  w.t = at(day, 5);
  ok(w.paintRooms('lobby', 0, 10, 60));
  ok(w.buildFloor(1, 10, 59));
  ok(w.buildFloor(2, 10, 59));
  const homes: Room[] = [];
  let hx = 16;
  for (let i = 0; i < 3; i++) { ok(w.placeRoom('apt3Bed', 2, hx)); homes.push(w.roomAt(2, hx)!); hx += ROOMS.apt3Bed.tiles; }
  let x = 16;
  const placed = new Map<RoomKind, Room>();
  for (const k of places) {
    if (k === 'playground') { ok(w.placeRoom(k, 3, 40)); placed.set(k, w.roomAt(3, 40)!); continue; }
    ok(w.placeRoom(k, 1, x)); placed.set(k, w.roomAt(1, x)!); x += ROOMS[k].tiles;
  }
  ok(w.placeTransport('liftStd', 12, 0, 3, 2));
  w.afterConstruction();
  for (const r of placed.values()) { r.status = 'occupied'; r.closed = false; }
  for (const h of homes) {
    h.status = 'occupied'; h.tenant = 'family';
    people.createOccupants(w, h);
    while (h.occupants.length < 4) { const p = people.newPerson(w, 'resident', { home: h.id }); h.occupants.push(p.id); people.enterRoom(w, p, h); people.planPerson(w, p, day, w.t); }
  }
  units.refreshAmenities(w);
  return { w, homes, places: placed };
}
const until = (w: World, day: number, h: number) => { while (w.t < at(day, h)) w.advance(2); };
const kidsOf = (w: World, homes: Room[]): Person[] => homes.flatMap((h) => h.occupants.slice(KIDS.PARENTS).map((id) => w.persons.get(id)!));
const inRoom = (ps: Person[], r: Room) => ps.filter((p) => p.where === 'room' && p.roomId === r.id).length;
const atHome = (w: World, ps: Person[]) => ps.filter((p) => p.where === 'room' && p.roomId === p.home).length;

describe('kids', () => {
  it('in a family home everyone after the two parents is a school-age kid, and kids don\'t commute', () => {
    const { w, homes } = tower(0);
    for (const h of homes) {
      expect(kids.hasKids(h)).toBe(true);
      expect(kids.kidsIn(h)).toBe(h.occupants.length - 2);
      h.occupants.forEach((id, i) => expect(kids.isKid(w, w.persons.get(id)!)).toBe(i >= 2));
    }
    for (const p of kidsOf(w, homes)) { expect(p.commuter).toBe(false); expect(p.mode).not.toBe('car'); }
    // a couple has no kids
    homes[0].tenant = 'couple';
    expect(kids.hasKids(homes[0])).toBe(false);
    expect(kids.isKid(w, w.persons.get(homes[0].occupants[2])!)).toBe(false);
  });

  it('on a school day the kids go to the Tower School and stay until it closes, then come home', () => {
    const { w, homes, places } = tower(0, ['school']);
    const school = places.get('school')!;
    expect(isWeekend(w.t)).toBe(false);
    const ks = kidsOf(w, homes);
    until(w, 0, 10);
    expect(inRoom(ks, school)).toBe(ks.length);
    expect(school.customersToday).toBe(ks.length);
    until(w, 0, 17);
    expect(inRoom(ks, school)).toBe(0);
    expect(atHome(w, ks) + ks.filter((p) => p.where === 'moving').length).toBeGreaterThanOrEqual(ks.length - 1);
    // the families like the short school run
    const lines = computeSat(w, homes[0]).parts.map((p) => p.label);
    expect(lines.some((l) => /Tower School nearby/.test(l))).toBe(true);
  });

  it('without a Tower School they set off for a school in town and are back in the afternoon', () => {
    const { w, homes } = tower(0);
    const ks = kidsOf(w, homes);
    until(w, 0, 10);
    expect(ks.filter((p) => p.where === 'outside').length).toBe(ks.length);
    until(w, 0, 17.5);
    expect(atHome(w, ks)).toBeGreaterThanOrEqual(ks.length - 1);
    expect(computeSat(w, homes[0]).parts.some((p) => /Tower School/.test(p.label))).toBe(false);
  });

  it('a full Tower School sends the rest to school in town', () => {
    const { w, homes, places } = tower(0, ['school']);
    const school = places.get('school')!;
    const ks = kidsOf(w, homes);
    // pretend most seats are taken
    school.inside = ROOMS.school.capacity - 2;
    until(w, 0, 10);
    expect(inRoom(ks, school)).toBe(2);
    expect(ks.filter((p) => p.where === 'outside').length).toBe(ks.length - 2);
  });

  it('kids whose grown-ups both work outside the tower go to the Kids\' Club after school', () => {
    const { w, homes, places } = tower(0, ['school', 'kidsClub']);
    const club = places.get('kidsClub')!;
    for (const pid of homes[0].occupants.slice(0, 2)) w.persons.get(pid)!.commuter = true;
    for (const pid of homes[1].occupants.slice(0, 2)) w.persons.get(pid)!.commuter = false;
    expect(kids.working(w, homes[0])).toBe(true);
    const working = kidsOf(w, [homes[0]]), others = kidsOf(w, [homes[1]]);
    until(w, 0, 16.6);
    expect(inRoom(working, club)).toBe(working.length);
    expect(inRoom(others, club)).toBe(0);
    // and they're home once the club closes
    until(w, 0, 19.5);
    expect(inRoom(working, club)).toBe(0);
    expect(computeSat(w, homes[0]).parts.some((p) => /Kids' Club/.test(p.label))).toBe(true);
    expect(computeSat(w, homes[1]).parts.some((p) => /Kids' Club/.test(p.label))).toBe(false);
  });

  it('the summer holidays: the Tower School shuts, kids stay home, and with nowhere to play they get bored', () => {
    const { w, homes, places } = tower(35, ['school']); // a Monday in summer
    const school = places.get('school')!;
    expect(seasons.holidays(w)).toBe(true);
    expect(kids.schoolDay(w)).toBe(false);
    expect(seasons.outdoorClosed(w, 'school')).toMatch(/summer holidays/);
    const ks = kidsOf(w, homes);
    until(w, 35, 10);
    expect(inRoom(ks, school)).toBe(0);
    expect(ks.filter((p) => p.where === 'outside').length).toBe(0);
    units.refreshAmenities(w);
    const parts = computeSat(w, homes[0]).parts;
    expect(parts.find((p) => /Bored kids/.test(p.label))?.value).toBe(KIDS.SAT.bored);
    expect(parts.some((p) => /Tower School/.test(p.label))).toBe(false);
    // a shut school doesn't upset its tenant
    expect(seasons.outdoorExpect(w, 'school')).toBe(0);
    // with seasons off there are no summer holidays
    w.seasonsOn = false;
    expect(kids.schoolDay(w)).toBe(true);
  });

  it('a playground in reach: kids go out to play in the holidays, and families are glad of it', () => {
    const { w, homes, places } = tower(35, ['playground']);
    const pg = places.get('playground')!;
    expect(seasons.outdoorClosed(w, 'playground', 35)).toBeNull(); // not a stormy day (outdoor places shut)
    const ks = kidsOf(w, homes);
    let most = 0;
    while (w.t < at(35, 18.5)) { w.advance(2); most = Math.max(most, inRoom(ks, pg)); }
    expect(most).toBeGreaterThan(0);
    expect(pg.customersToday).toBeGreaterThan(0);
    units.refreshAmenities(w);
    const parts = computeSat(w, homes[0]).parts;
    expect(parts.find((p) => /Somewhere for the kids to play/.test(p.label))?.value).toBe(KIDS.SAT.play);
    expect(parts.some((p) => /Bored/.test(p.label))).toBe(false);
  });

  it('the holiday camp: working families send the kids to the Kids\' Club on summer weekdays', () => {
    const { w, homes, places } = tower(35, ['kidsClub']);
    const club = places.get('kidsClub')!;
    // tomorrow's plans use who works: make every parent a commuter, then run into the next day
    for (const h of homes) for (const pid of h.occupants.slice(0, 2)) w.persons.get(pid)!.commuter = true;
    until(w, 36, 11);
    const ks = kidsOf(w, homes);
    expect(inRoom(ks, club)).toBeGreaterThanOrEqual(Math.min(ks.length, ROOMS.kidsClub.capacity) - 1);
    expect(hourOf(w.t)).toBeGreaterThanOrEqual(11);
  });

  it('kid event cards have subjects the game can find', () => {
    const { w, homes, places } = tower(0, ['playground']);
    void homes; void places;
    for (const id of ['walkingBus', 'birthdayParty', 'chalkMural']) expect(EVENT_DEFS.some((e) => e.id === id), id).toBe(true);
    expect(kids.homeNote(w, homes[0])).toMatch(/school in town/);
  });
});
