import { describe, expect, it } from 'vitest';
import { World } from './world';
import { ROOMS, isFunctionRoom, isHotelRoom, isOperated, isOutdoor, isTenantRoom, isTowerLink, isVenue, type RoomKind } from '../data/rooms';
import { UPGRADES, upgradesForKind, type UpgradeDef } from '../data/upgrades';
import { AMENITY_OF } from '../data/tenants';
import { PLANTS } from '../data/utilities';
import { WASTE } from '../data/waste';
import { UTILITIES } from '../data/utilities';
import { FUNCTION_TYPES } from '../data/functions';
import * as business from './business';
import * as units from './units';
import * as upg from './upgrades';
import * as hotel from './hotel';
import * as functions from './functions';
import * as guide from './guide';
import * as utilities from './utilities';
import * as waste from './waste';
import * as security from './security';
import * as seasons from './seasons';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

const STAFF = ['janitor', 'linenRoom', 'maintenance', 'security', 'securityHq', 'medicalBay', 'frontDesk'];
const OUTPUT = [...Object.keys(PLANTS), 'generator', 'binStore', 'cargoHub', 'outrigger', 'windDamper'];

/** Does this effect do anything for this kind of room? (Each is wired somewhere: see data/upgrades.ts.) */
function meaningful(k: RoomKind, key: keyof UpgradeDef): boolean {
  const leasable = isVenue(k) && !isOperated(k);
  switch (key) {
    case 'rent': return isTenantRoom(k) || leasable;
    case 'sat': return isTenantRoom(k) || leasable || isHotelRoom(k) || isFunctionRoom(k);
    case 'noise': return ROOMS[k].noiseSensitivity > 0;
    case 'speed': return leasable || STAFF.includes(k);
    case 'price': return leasable || isHotelRoom(k) || isFunctionRoom(k) || k === 'metro' || k === 'dronePort';
    case 'footfall': return isVenue(k);
    case 'quality': return ROOMS[k].category === 'food';
    case 'draw': return (isVenue(k) && ROOMS[k].draw > 0) || k === 'metro' || k === 'carPark' || k === 'dronePort';
    case 'cap': return ((isVenue(k) || isHotelRoom(k) || isFunctionRoom(k) || k === 'carPark') && ROOMS[k].capacity > 0) || k === 'dronePort';
    case 'output': return OUTPUT.includes(k);
    case 'reach': return !!AMENITY_OF[k] || isTowerLink(k);
    case 'weather': return isOutdoor(k);
    case 'safety': return k === 'securityHq';
    case 'tiring': case 'injury': case 'heal': case 'allWeather': return k === 'stableBlock';
    default: return true;
  }
}
const EFFECTS: (keyof UpgradeDef)[] = ['rent', 'sat', 'noise', 'speed', 'price', 'footfall', 'quality', 'draw', 'cap', 'output', 'reach', 'weather', 'safety', 'tiring', 'injury', 'heal', 'allWeather'];

describe('the upgrade catalogue (data/upgrades.ts)', () => {
  it('every kind of room has 2–3 of its own, about 200 in all, with unique ids', () => {
    const ids = new Set(UPGRADES.map((u) => u.id));
    expect(ids.size).toBe(UPGRADES.length);
    expect(UPGRADES.length).toBeGreaterThanOrEqual(200);
    const skip: RoomKind[] = ['lobby', 'skyLobby', 'skyBridge'];
    for (const k of Object.keys(ROOMS) as RoomKind[]) {
      const own = UPGRADES.filter((u) => u.kind === k).length;
      if (skip.includes(k)) expect(own, k).toBe(0);
      else { expect(own, k).toBeGreaterThanOrEqual(2); expect(own, k).toBeLessThanOrEqual(3); }
    }
  });

  it('each of a kind\'s own upgrades changes something that kind actually has', () => {
    for (const u of UPGRADES.filter((x) => x.kind)) {
      const keys = EFFECTS.filter((e) => u[e] !== undefined);
      expect(keys.length || u.upkeep < 0, `${u.id} does nothing`).toBeTruthy();
      for (const e of keys) expect(meaningful(u.kind!, e), `${u.id}: ${e}`).toBe(true);
      expect(u.cost).toBeGreaterThan(0);
    }
  });

  it('free parks the tower runs get only their own (no tills or décor)', () => {
    expect(upgradesForKind('pocketPark').every((u) => u.kind === 'pocketPark')).toBe(true);
    expect(upgradesForKind('cafe').some((u) => u.id === 'decor')).toBe(true);
    expect(upgradesForKind('cafe')[0].kind).toBe('cafe'); // its own first
  });
});

/** A tower with a lobby, ★5 and plenty of money (sandbox off, so stars and the rules count). */
function tower(): World {
  const w = World.create('U');
  w.sandbox = false; w.stars = 5; w.level = 25; w.funds = 50_000_000; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 0, 79));
  return w;
}
const room = (w: World, kind: RoomKind) => [...w.rooms.values()].find((r) => r.kind === kind)!;

describe('installing (sim/units.ts)', () => {
  it('rooms the tower runs take big jobs any time; homes need the tenant gone; hotel rooms need the guests gone', () => {
    const w = tower();
    ok(w.placeRoom('substation', 1, 0));
    ok(w.placeRoom('apartment', 1, 10));
    ok(w.placeRoom('hotelStandard', 2, 0));
    const sub = room(w, 'substation'), apt = room(w, 'apartment'), hr = room(w, 'hotelStandard');
    expect(units.install(w, sub, 'substation.transformer')).toBeNull();
    apt.status = 'occupied';
    expect(units.install(w, apt, 'apartment.openPlan')).toMatch(/empty/);
    expect(units.install(w, apt, 'apartment.planters')).toBeNull(); // a quick job
    hr.occupants.push(999);
    expect(units.install(w, hr, 'hotelStandard.rainShower')).toBeNull(); // quick
    expect(units.cannotInstall(w, hr, UPGRADES.find((u) => u.id === 'hotelTwin.sofaBed')!)).toMatch(/kind/);
  });

  it('some open at a star rank', () => {
    const w = tower();
    w.stars = 3;
    ok(w.placeRoom('cinema', 1, 0));
    expect(units.install(w, room(w, 'cinema'), 'cinema.bigScreen')).toMatch(/★4/);
  });
});

describe('what upgrades do', () => {
  it('capacity: car stackers add bays, a sofa bed sleeps more', () => {
    const w = tower();
    ok(w.placeRoom('carPark', -1, 0));
    const cp = room(w, 'carPark');
    expect(upg.capacity(cp)).toBe(ROOMS.carPark.capacity);
    expect(units.install(w, cp, 'carPark.stackers')).toBeNull();
    expect(upg.capacity(cp)).toBe(Math.round(ROOMS.carPark.capacity * 1.4));
  });

  it('plant output: a bigger transformer supplies 35% more power, at once', () => {
    const w = tower();
    ok(w.placeRoom('substation', 1, 0));
    const before = w.util.nets.power.totals.capacity;
    expect(units.install(w, room(w, 'substation'), 'substation.transformer')).toBeNull();
    expect(w.util.nets.power.totals.capacity).toBeCloseTo(before * 1.35);
    expect(utilities.plantInfo(w, room(w, 'substation'))!.supply).toBeCloseTo(PLANTS.substation!.supply * 1.35);
  });

  it('a generator keeps more cars going; a compactor holds more bags', () => {
    const w = tower();
    ok(w.placeRoom('generator', 1, 0));
    ok(w.placeRoom('binStore', -1, 10));
    expect(units.install(w, room(w, 'generator'), 'generator.secondEngine')).toBeNull();
    expect(utilities.generatorCars(room(w, 'generator'))).toBe(Math.round(UTILITIES.GENERATOR.CARS * 1.5));
    const bags = waste.storeBags(w);
    expect(units.install(w, room(w, 'binStore'), 'binStore.compactor')).toBeNull();
    expect(waste.storeBags(w)).toBe(Math.round(bags * 1.5));
    expect(bags).toBe(WASTE.BIN_STORE_BAGS);
  });

  it('a hotel room charges more and guests like it more; a function room charges more', () => {
    const w = tower();
    ok(w.placeRoom('hotelSuite', 2, 0));
    ok(w.placeRoom('conferenceRoom', 3, 0));
    const hs = room(w, 'hotelSuite'), cr = room(w, 'conferenceRoom');
    const rate = hotel.nightlyRate(hs), appeal = hotel.appeal(w, hs).total;
    expect(units.install(w, hs, 'hotelSuite.hotTub')).toBeNull();
    expect(hotel.nightlyRate(hs)).toBe(Math.round(rate * 1.08));
    expect(hotel.appeal(w, hs).total).toBe(appeal + 2);
    const t = FUNCTION_TYPES.find((x) => x.room === 'conferenceRoom')!;
    const fee = functions.feeFor(cr, t, 10);
    expect(units.install(w, cr, 'conferenceRoom.av')).toBeNull();
    expect(functions.feeFor(cr, t, 10)).toBeGreaterThan(fee);
  });

  it('food quality: a café\'s espresso machine adds its own points', () => {
    const w = tower();
    ok(w.placeRoom('cafe', 1, 0));
    const c = room(w, 'cafe');
    c.status = 'occupied';
    const sum = () => guide.qualityParts(w, c).parts.reduce((t, p) => t + p.value, 0);
    const q = sum();
    expect(units.install(w, c, 'cafe.espresso')).toBeNull();
    expect(sum()).toBe(q + 5);
  });

  it('a venue that pulls visitors pulls harder', () => {
    const w = tower();
    ok(w.placeRoom('cinema', 1, 0));
    const c = room(w, 'cinema');
    const d = people.drawOf(c);
    expect(units.install(w, c, 'cinema.bigScreen')).toBeNull();
    expect(people.drawOf(c)).toBeCloseTo(d * 1.15);
  });

  it('weather cover wins back part of a poor day outdoors', () => {
    const w = tower();
    w.seasonsOn = true;
    const k: RoomKind = 'openAirCinema';
    // find a day the open-air cinema does badly (winter, or bad weather)
    let day = 0;
    while (seasons.outdoorMul(w, k, day) >= 0.99 && day < 400) day++;
    const m = seasons.outdoorMul(w, k, day);
    expect(m).toBeLessThan(1);
    expect(seasons.outdoorMul(w, k, day, 0.5)).toBeCloseTo(m + (1 - m) * 0.5);
  });

  it('a Security HQ\'s control room cuts trouble further', () => {
    const w = tower();
    ok(w.placeRoom('securityHq', 1, 0));
    ok(w.placeTransport('stairs', 40, 0, 1));
    w.afterConstruction();
    const before = security.crimeMul(w);
    expect(units.install(w, room(w, 'securityHq'), 'securityHq.controlRoom')).toBeNull();
    expect(security.crimeMul(w)).toBeCloseTo(before * 0.8);
  });

  it('reach: a fountain makes a pocket park count as nearer for the homes', () => {
    const w = World.create('P');
    w.sandbox = false; w.stars = 5; w.level = 25; w.funds = 5_000_000;
    ok(w.paintRooms('lobby', 0, 10, 49));
    ok(w.placeRoom('pocketPark', 0, 52));
    ok(w.placeRoom('apartment', 1, 10));
    ok(w.placeTransport('stairs', 40, 0, 1));
    w.afterConstruction();
    const apt = room(w, 'apartment');
    const before = w.amenity.get(w.amenityKey(apt.level, apt.x))?.green ?? Infinity;
    expect(before).toBeLessThan(Infinity);
    expect(units.install(w, room(w, 'pocketPark'), 'pocketPark.fountain')).toBeNull();
    const after = w.amenity.get(w.amenityKey(apt.level, apt.x))!.green!;
    expect(after).toBeCloseTo(before / 1.2);
  });

  it('a leased shop\'s tenant pays a `price` upgrade as rent', () => {
    const w = tower();
    ok(w.placeRoom('jewellery', 1, 0));
    const j = room(w, 'jewellery');
    j.status = 'occupied';
    expect(units.install(w, j, 'jewellery.engraving')).toBeNull();
    const line = business.venueFairRent(w, j, 20).parts.find((p) => p.label === 'Engraving bench');
    expect(line?.value ?? 0).toBeGreaterThan(0);
  });
});
