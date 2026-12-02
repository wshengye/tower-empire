import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BALANCE } from '../data/balance';
import { AMENITY, TENANTS, tenantsFor } from '../data/tenants';
import { upgradeById } from '../data/upgrades';
import { ROOMS } from '../data/rooms';
import * as units from './units';
import * as economy from './economy';
import * as business from './business';
import * as people from './people';
import type { Room } from './types';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Homes on 1F (and a café there or up on 6F), connected by a lift. */
function homeTower(cafeOn: 1 | 6 | null) {
  const w = World.create('Units');
  w.funds = 1_000_000; w.rng.state = 777; w.stars = 3;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.placeRoom('apt1Bed', 1, 10));
  ok(w.placeRoom('apt3Bed', 1, 16));
  ok(w.buildFloor(1, 26, 35));
  ok(w.placeRoom('officeSmall', 2, 10));
  ok(w.buildFloor(2, 14, 35));
  for (let l = 3; l <= 6; l++) ok(w.buildFloor(l, 26, 35));
  if (cafeOn) ok(w.placeRoom('cafe', cafeOn, cafeOn === 1 ? 32 : 31));
  ok(w.placeTransport('liftStd', 27, 0, 6, 2));
  w.afterConstruction();
  const cafe = cafeOn ? w.roomAt(cafeOn, cafeOn === 1 ? 32 : 31)! : undefined;
  if (cafe) { cafe.status = 'occupied'; cafe.noAccess = false; }
  economy.refreshAmenities(w);
  return { w, apt: w.roomAt(1, 10)!, big: w.roomAt(1, 16)!, office: w.roomAt(2, 10)!, cafe };
}

function lease(w: World, r: Room, tenant: string) {
  r.status = 'occupied'; r.tenant = tenant; r.lowDays = 0;
  people.createOccupants(w, r);
}

describe('unit types and tenants', () => {
  it('every home and office kind has at least one tenant type, and picks only from those', () => {
    const { w, apt, big, office } = homeTower(null);
    for (const r of [apt, big, office]) {
      const allowed = tenantsFor(r.kind).map((o) => o.t.id);
      expect(allowed.length).toBeGreaterThan(0);
      for (let i = 0; i < 30; i++) expect(allowed).toContain(units.pickTenant(w, r)!.id);
    }
    for (const t of TENANTS) for (const k of Object.keys(t.units)) expect(tenantsFor(k as Room['kind']).some((o) => o.t === t)).toBe(true);
  });

  it('a family moves in with 3–5 people; an office tenant keeps its own hours', () => {
    const { w, big, office } = homeTower(null);
    lease(w, big, 'family');
    expect(big.occupants.length).toBeGreaterThanOrEqual(3);
    expect(big.occupants.length).toBeLessThanOrEqual(5);
    lease(w, office, 'startup');
    expect(units.tenantOf(office)!.hours).toEqual([9.5, 19]);
    expect(office.occupants.length).toBe(4);
  });

  it('an old save gets a tenant guessed from who lives there', () => {
    const { w, apt } = homeTower(null);
    lease(w, apt, 'couple');
    apt.tenant = undefined;
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    const r = back.rooms.get(apt.id)!;
    expect(r.tenant).toBeDefined();
    const t = units.tenantOf(r)!;
    expect(r.occupants.length).toBeGreaterThanOrEqual(t.people![0]);
    expect(r.occupants.length).toBeLessThanOrEqual(t.people![1]);
  });
});

describe('amenities', () => {
  it('closeness is full nearby and fades to nothing far away', () => {
    expect(units.closeness(10)).toBe(1);
    expect(units.closeness(AMENITY.FULL_S)).toBe(1);
    expect(units.closeness((AMENITY.FULL_S + AMENITY.NONE_S) / 2)).toBeCloseTo(0.5, 6);
    expect(units.closeness(AMENITY.NONE_S + 1)).toBe(0);
    expect(units.closeness(undefined)).toBe(0);
  });

  it('a café on the same floor beats one up the lift, which beats none, for rent and happiness', () => {
    const score = (c: 1 | 6 | null) => {
      const { w, apt } = homeTower(c);
      apt.tenant = 'student'; // wants coffee most
      apt.status = 'occupied';
      return { have: units.amenityLines(w, apt).find((l) => l.amenity === 'coffee')!.have, score: units.amenityScore(w, apt), sat: units.amenitySat(w, apt), rent: economy.fairRent(w, apt).total };
    };
    const near = score(1), up = score(6), none = score(null);
    expect(near.have).toBe(1);
    expect(none.have).toBe(0);
    expect(up.have).toBeLessThanOrEqual(near.have);
    expect(near.score).toBeGreaterThan(none.score);
    expect(near.sat).toBeGreaterThan(none.sat);
    expect(near.rent).toBeGreaterThan(none.rent);
    expect(near.score).toBeGreaterThanOrEqual(up.score);
  });

  it('shows amenities in the satisfaction breakdown', () => {
    const { w, apt } = homeTower(1);
    lease(w, apt, 'student');
    const parts = economy.computeSat(w, apt).parts.map((p) => p.label);
    expect(parts.some((l) => l.startsWith('Coffee'))).toBe(true);
  });

  it('a closed or empty café does not count', () => {
    const { w, apt, cafe } = homeTower(1);
    apt.tenant = 'student';
    cafe!.status = 'vacant';
    economy.refreshAmenities(w);
    expect(units.amenityLines(w, apt).find((l) => l.amenity === 'coffee')!.have).toBe(0);
  });
});

describe('upgrades', () => {
  it('small upgrades install any time; big ones need the home empty', () => {
    const { w, apt } = homeTower(null);
    lease(w, apt, 'couple');
    const funds = w.funds;
    expect(units.install(w, apt, 'smartHome')).toBeNull();
    expect(w.funds).toBeCloseTo(funds - upgradeById('smartHome')!.cost, 6);
    expect(w.ledger.expenses['Renovation']).toBeCloseTo(upgradeById('smartHome')!.cost, 6);
    expect(units.install(w, apt, 'smartHome')).toBe('Installed');
    expect(units.install(w, apt, 'kitchen')).toBe('Needs the unit empty');
    expect(units.install(w, apt, 'fibre')).toBe('Not for this kind of unit');
    people.evictRoom(w, apt); apt.status = 'vacant'; apt.occupants = []; apt.tenant = undefined;
    expect(units.install(w, apt, 'kitchen')).toBeNull();
    expect(apt.upgradeCost).toBe(upgradeById('smartHome')!.cost + upgradeById('kitchen')!.cost);
    w.funds = 10;
    expect(units.install(w, apt, 'bathroom')).toBe('Not enough funds');
  });

  it('upgrades raise rent and happiness, soundproofing cuts noise', () => {
    const { w, apt } = homeTower(1);
    lease(w, apt, 'couple');
    const rent0 = economy.fairRent(w, apt).total, sat0 = economy.computeSat(w, apt).total;
    expect(units.install(w, apt, 'smartHome')).toBeNull();
    const rent1 = economy.fairRent(w, apt).total;
    expect(rent1).toBeGreaterThan(rent0);
    expect(units.install(w, apt, 'soundproofing')).toBeNull();
    // the café below is noisy: soundproofing lifts rent a little too
    expect(economy.fairRent(w, apt).total).toBeGreaterThan(rent1);
    expect(economy.computeSat(w, apt).total).toBeGreaterThanOrEqual(sat0 + upgradeById('smartHome')!.sat! - 0.001);
    expect(units.noiseFactor(apt)).toBe(0.5);
    expect(units.bonus(apt, 'upkeep')).toBe(upgradeById('smartHome')!.upkeep);
  });

  it('a business you run must close for big jobs; a pro kitchen serves faster', () => {
    const { w, cafe } = homeTower(1);
    cafe!.status = 'vacant';
    expect(business.startRunning(w, cafe!)).toBeNull();
    expect(units.install(w, cafe!, 'fastPay')).toBeNull();
    expect(units.install(w, cafe!, 'kitchenPro')).toBe('Close the business first');
    w.setRoomOpen(cafe!.id, false);
    expect(cafe!.closed).toBe(true);
    expect(units.install(w, cafe!, 'kitchenPro')).toBeNull();
    expect(units.bonus(cafe!, 'speed')).toBeCloseTo(0.28, 6);
    expect(units.install(w, cafe!, 'windows')).toBe('Not for this kind of unit');
  });

  it('demolishing refunds part of the upgrades too', () => {
    const { w, apt } = homeTower(null);
    expect(units.install(w, apt, 'kitchen')).toBeNull();
    const funds = w.funds;
    w.demolishRoom(apt.id);
    expect(w.funds - funds).toBeCloseTo((ROOMS.apt1Bed.cost + upgradeById('kitchen')!.cost) * BALANCE.DEMOLISH_REFUND, 6);
  });
});
