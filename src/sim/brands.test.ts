import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, HOUR, hourOf } from './time';
import { PARKING } from '../data/parking';
import { GUIDE } from '../data/guide';
import { VENDOR_LEVELS } from '../data/brands';
import type { Room } from './types';
import * as brands from './brands';
import * as business from './business';
import * as economy from './economy';
import * as guide from './guide';
import * as incidents from './incidents';
import * as parking from './parking';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Shops and restaurants on 1F, homes and offices above, a lift, and (unless `noCar`) a car park in the basement. */
function tower(opt: { stars?: number; seed?: number; noCar?: boolean } = {}) {
  const w = World.create('Venues');
  w.funds = 1e7; w.stars = opt.stars ?? 3; w.rng.state = opt.seed ?? 5; w.reputation = 60;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.buildFloor(1, 10, 49));
  ok(w.placeRoom('cafe', 1, 16)); ok(w.placeRoom('restaurant', 1, 20)); ok(w.placeRoom('shop', 1, 28)); ok(w.placeRoom('bookshop', 1, 32));
  for (let l = 2; l <= 4; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('apartment', l, 16)); ok(w.placeRoom('office', l, 26)); }
  if (!opt.noCar) ok(w.placeRoom('carPark', -1, 20));
  ok(w.placeTransport('liftStd', 12, -1, 4, 2));
  w.afterConstruction();
  for (const r of w.rooms.values()) {
    if (r.kind === 'lobby' || r.kind === 'carPark') continue;
    r.status = 'occupied';
    if (r.kind === 'apartment') r.tenant = 'family';
    if (r.kind === 'office') r.tenant = 'agency';
    brands.onLease(w, r, undefined, undefined, true);
    people.createOccupants(w, r);
  }
  w.sandbox = false;
  return w;
}
const find = (w: World, kind: string) => [...w.rooms.values()].find((r) => r.kind === kind)!;
const runDays = (w: World, days: number) => { for (let t = 0; t < days * DAY; t += 2) w.advance(2); };

describe('parking fee', () => {
  it('drivers pay by the hour on the way out, up to the daily maximum', () => {
    const w = tower();
    w.parking.fee = 3;
    expect(parking.stayCost(w, 0.4)).toBe(3); // at least an hour
    expect(parking.stayCost(w, 2.2)).toBe(9);
    expect(parking.stayCost(w, 14)).toBe(3 * PARKING.DAY_CAP_HOURS);
    const cp = find(w, 'carPark');
    const p = people.newPerson(w, 'visitor', { mode: 'car' });
    parking.park(w, p, cp, w.t - 2.5 * HOUR);
    const before = w.ledger.income['Parking'] ?? 0;
    people.finishExit(w, p);
    expect((w.ledger.income['Parking'] ?? 0) - before).toBe(9);
    expect(cp.parked).toBe(0);
    expect(w.parking.today.income).toBe(9);
  });

  it('fewer visitors drive as the fee goes up, and some stop coming', () => {
    expect(parking.demandAt(0)).toBeCloseTo(PARKING.FREE_DEMAND);
    expect(parking.demandAt(PARKING.FAIR_RATE)).toBeCloseTo(1);
    expect(parking.demandAt(PARKING.FAIR_RATE * 3)).toBeLessThan(0.45);
    const fair = tower({ seed: 9 }), steep = tower({ seed: 9 });
    steep.parking.fee = PARKING.MAX_RATE;
    for (const w of [fair, steep]) { while (hourOf(w.t) < 11) w.advance(2); runDays(w, 1); }
    expect(fair.parking.today.lost + (fair.parking.yesterday?.lost ?? 0)).toBe(0);
    expect(steep.parking.yesterday!.lost).toBeGreaterThan(0);
    expect(steep.parking.yesterday!.cars).toBeLessThan(fair.parking.yesterday!.cars);
  });

  it('tenants who drive grumble above the fair fee and like free parking', () => {
    const w = tower();
    const office = find(w, 'office');
    for (const pid of office.occupants) w.persons.get(pid)!.mode = 'car';
    w.parking.fee = PARKING.FAIR_RATE;
    expect(parking.satPart(w, office)).toBeNull();
    w.parking.fee = PARKING.FAIR_RATE * 3;
    expect(parking.satPart(w, office)!.value).toBeLessThan(-10);
    w.parking.fee = 0;
    expect(parking.satPart(w, office)!.value).toBeGreaterThan(0);
    expect(economy.computeSat(w, office).parts.some((p) => p.label.startsWith('Free parking'))).toBe(true);
    // no car park, no grumbling
    const w2 = tower({ noCar: true });
    w2.parking.fee = PARKING.MAX_RATE;
    const o2 = find(w2, 'office');
    for (const pid of o2.occupants) w2.persons.get(pid)!.mode = 'car';
    expect(parking.satPart(w2, o2)).toBeNull();
  });
});

describe('tenant brands and vendor levels', () => {
  it('a leased shop or restaurant gets a brand with a name, colours and a level', () => {
    const w = tower();
    for (const kind of ['cafe', 'restaurant', 'shop', 'bookshop']) {
      const r = find(w, kind);
      expect(r.brand?.name.length, kind).toBeGreaterThan(1);
      expect(r.brand?.level, kind).toBeGreaterThanOrEqual(1);
      expect(r.brand?.bg).toMatch(/^#/);
    }
    // two tenants in the same tower don't share a name while the list has spares
    const names = [...w.rooms.values()].filter((r) => r.brand).map((r) => r.brand!.name);
    expect(new Set(names).size).toBe(names.length);
    // offices and homes don't get brands
    expect(find(w, 'office').brand).toBeUndefined();
  });

  it('posher tenants come to classier towers, and Premium rent attracts them', () => {
    const w = tower({ stars: 1 });
    const r = find(w, 'restaurant');
    const posh = (o: number[]) => o[2] + o[3];
    const low = posh(brands.levelOdds(w, r));
    w.stars = 5;
    const high = posh(brands.levelOdds(w, r));
    expect(high).toBeGreaterThan(low + 0.3);
    r.tier = 3;
    expect(posh(brands.levelOdds(w, r))).toBeGreaterThan(high);
    r.tier = 0;
    expect(posh(brands.levelOdds(w, r))).toBeLessThan(high);
  });

  it('a fine-dining room is always at least Acclaimed', () => {
    const w = tower({ stars: 1 });
    w.sandbox = true; ok(w.buildFloor(5, 10, 49)); ok(w.placeRoom('fineDining', 5, 16)); w.afterConstruction(); w.sandbox = false;
    const r = find(w, 'fineDining');
    const odds = brands.levelOdds(w, r);
    expect(odds[0] + odds[1]).toBe(0);
    for (let i = 0; i < 10; i++) { brands.onLease(w, r, undefined, undefined, true); expect(r.brand!.level).toBeGreaterThanOrEqual(3); }
  });

  it('the level changes rent, draw and what the tenant expects; a star chef leaves sooner', () => {
    const w = tower();
    const r = find(w, 'restaurant');
    r.brand = brands.makeBrand(w, r, 1);
    const rent1 = economy.fairRent(w, r).total, draw1 = people.drawOf(r);
    r.brand = brands.makeBrand(w, r, 4);
    expect(economy.fairRent(w, r).total).toBeGreaterThan(rent1 * 2);
    expect(people.drawOf(r)).toBeGreaterThan(draw1 * 1.5);
    expect(brands.expectMul(r)).toBe(VENDOR_LEVELS[3].expect);
    expect(brands.patience(r)).toBeLessThan(3);
    // a ★4 tenant in a ★3 tower isn't happy about it
    expect(economy.computeSat(w, r).parts.some((p) => p.label.startsWith('Expected a ★4 tower'))).toBe(true);
  });

  it('a tenant leaving takes its brand; a place you run gets a house brand you can rename', () => {
    const w = tower();
    const r = find(w, 'cafe');
    economy.vacate(w, r, 'closed.');
    expect(r.brand).toBeUndefined();
    expect(business.startRunning(w, r)).toBeNull();
    expect(r.brand?.name).toBeTruthy();
    expect(r.brand?.level).toBeUndefined();
    expect(brands.rename(w, r, '  Sky   Beans  ')).toBeNull();
    expect(r.brand!.name).toBe('Sky Beans');
    expect(brands.rename(w, r, '   ')).toMatch(/name/);
    business.stopRunning(w, r);
    expect(r.brand).toBeUndefined();
  });

  it('towers from before brands get them when loaded, and brands survive a save', () => {
    const w = tower();
    for (const r of w.rooms.values()) r.brand = undefined;
    w.parking.fee = 4.5;
    w.guide.nextT = w.t + DAY;
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    const cafe = [...back.rooms.values()].find((r) => r.kind === 'cafe')!;
    expect(cafe.brand?.name).toBeTruthy();
    expect(back.parking.fee).toBe(4.5);
    cafe.brand!.spoons = 2;
    const again = World.fromSave(JSON.parse(JSON.stringify(back.toSave())));
    const c2 = [...again.rooms.values()].find((r) => r.kind === 'cafe')!;
    expect(c2.brand).toEqual(cafe.brand);
    expect(again.guide.nextT).toBe(w.guide.nextT);
  });
});

describe('food quality and the Brass Spoon Guide', () => {
  const posh = (w: World, r: Room, level: 1 | 2 | 3 | 4, flair = 0) => { r.brand = { ...brands.makeBrand(w, r, level), flair }; r.dirt = 0; r.custMood = 90; };

  it('quality follows the vendor level, dirt and upgrades', () => {
    const w = tower();
    const r = find(w, 'restaurant');
    posh(w, r, 1);
    const q1 = guide.qualityParts(w, r).total;
    posh(w, r, 4);
    const q4 = guide.qualityParts(w, r).total;
    expect(q4).toBeGreaterThan(q1 + 30);
    r.dirt = 80;
    expect(guide.qualityParts(w, r).total).toBeLessThan(q4 - 5);
  });

  it('an inspector awards at most one spoon a visit, and takes one if the place slips', () => {
    const w = tower();
    const r = find(w, 'restaurant');
    posh(w, r, 4, 6); // quality about 94
    const a = guide.inspect(w, r, 0);
    expect(r.brand!.spoons).toBe(1);
    expect(a.delta).toBe(1);
    guide.inspect(w, r, 0);
    expect(r.brand!.spoons).toBe(2);
    // it lets itself go
    r.dirt = 100; r.custMood = 30;
    const c = guide.inspect(w, r, 0);
    expect(c.delta).toBe(-1);
    expect(r.brand!.spoons).toBe(1);
    expect(w.guide.history.length).toBe(3);
  });

  it('spoons bring visitors, customers and rent', () => {
    const w = tower();
    const r = find(w, 'restaurant');
    posh(w, r, 3);
    const draw = people.drawOf(r), pull = guide.pull(w, r), rent = economy.fairRent(w, r).total;
    r.brand!.spoons = 2;
    expect(people.drawOf(r)).toBeCloseTo(draw * (1 + 2 * GUIDE.DRAW_PER_SPOON));
    expect(guide.pull(w, r)).toBeGreaterThan(pull);
    expect(economy.fairRent(w, r).total).toBeGreaterThan(rent);
  });

  it('when an inspection is due it is the next event card, and the verdict follows a day later', () => {
    const w = tower();
    const r = find(w, 'restaurant');
    posh(w, r, 4, 6);
    for (const o of w.rooms.values()) if (o.id !== r.id && brands.isFood(o.kind)) { o.status = 'vacant'; o.brand = undefined; }
    guide.hourly(w);
    w.guide.nextT = w.t - 1;
    expect(guide.due(w)).toBe(true);
    expect(incidents.start(w)).toBe(true);
    expect(w.incidents.pending!.id).toBe('guideVisit');
    expect(w.incidents.pending!.subject).toBe(r.id);
    expect(w.incidents.pending!.text).toContain(r.brand!.name);
    expect(w.guide.nextT).toBeGreaterThan(w.t);
    incidents.choose(w, 0);
    incidents.dismiss(w);
    expect(r.brand!.spoons ?? 0).toBe(0);
    runDays(w, 1.5);
    expect(r.brand!.spoons).toBe(1);
    expect(w.notices.some((n) => n.text.includes(GUIDE.SPOON))).toBe(true);
  });

  it('a celebrated chef can take an empty restaurant unit', () => {
    const w = tower();
    const r = find(w, 'restaurant');
    economy.vacate(w, r, 'closed.');
    r.closed = false;
    expect(incidents.start(w, 'starChef')).toBe(true);
    const chef = guide.chefFor(w, r);
    expect(w.incidents.pending!.text).toContain(chef);
    incidents.choose(w, 0);
    expect(r.status).toBe('occupied');
    expect(r.brand?.level).toBe(4);
    expect(r.brand?.chef).toBe(chef);
  });
});

describe('variety', () => {
  it('tenants like more kinds of food and shops, and duplicates pull fewer extra visitors', () => {
    const w = tower();
    const home = find(w, 'apartment');
    const before = brands.tenantSat(w, home)?.value ?? 0;
    w.sandbox = true;
    ok(w.buildFloor(5, 10, 49));
    for (const [k, x] of [['sushiBar', 16], ['curryHouse', 22], ['florist', 30], ['pharmacy', 32], ['electronics', 36]] as const) ok(w.placeRoom(k, 5, x));
    ok(w.placeTransport('stairs', 44, 4, 5));
    w.afterConstruction();
    w.sandbox = false;
    for (const r of w.rooms.values()) if (r.level === 5) { r.status = 'occupied'; brands.onLease(w, r, undefined, undefined, true); }
    w.stateVersion++;
    expect(brands.tenantSat(w, home)!.value).toBeGreaterThan(before);
    expect(brands.visitorMul(w)).toBeGreaterThan(1.1);
    expect(brands.duplicateMul(1)).toBe(1);
    expect(brands.duplicateMul(3)).toBeLessThan(0.7);
  });
});
