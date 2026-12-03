import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY } from './time';
import * as utilities from './utilities';
import * as economy from './economy';
import { catchUp } from './offline';
import { NETWORKS, PLANTS, UTILITIES } from '../data/utilities';
import { STAR_RANKS } from '../data/stars';
import { EMERGENCY, EMERGENCY_DEFS, POWER_CUT_TEXT } from '../data/emergencies';
import * as emergencies from './emergencies';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Offices on every floor from 1F to 14F (6 tiles each = 6 power, 1.8 water, 6 data a floor), a lift to the top. */
function tower(wide = false): World {
  const w = World.create('Utilities');
  w.funds = 5_000_000; w.rng.state = 3;
  ok(w.paintRooms('lobby', 0, 10, 30));
  for (let l = 1; l <= 14; l++) { ok(w.placeRoom('office', l, 10)); if (wide) ok(w.placeRoom('office', l, 36)); }
  ok(w.placeTransport('liftStd', 22, 0, 14, 1));
  w.afterConstruction();
  return w;
}
const util = (w: World) => w.util.nets;

describe('utilities', () => {
  it('the city supplies floors up to its reach, at a price; above that, floors run short', () => {
    const w = tower();
    const p = util(w).power;
    expect(p.demand.get(5)).toBeCloseTo(6 + UTILITIES.LIFT_POWER / 15, 6);
    expect(p.city.get(UTILITIES.CITY_REACH)).toBeGreaterThan(0);
    expect(p.short.get(UTILITIES.CITY_REACH) ?? 0).toBe(0);
    expect(p.short.get(UTILITIES.CITY_REACH + 1)).toBeGreaterThan(0);
    expect(utilities.shortFloors(w, 'power')).toBe('11F–14F');
    expect(utilities.cityBill(w)).toBeGreaterThan(0);
    // an office up top grumbles about all three; one lower down doesn't
    const top = w.roomAt(14, 10)!, low = w.roomAt(3, 10)!;
    const labels = economy.computeSat(w, top).parts.map((x) => x.label);
    expect(labels).toEqual(expect.arrayContaining([NETWORKS.power.shortLabel, NETWORKS.water.shortLabel, NETWORKS.data.shortLabel]));
    const slow = economy.computeSat(w, top).parts.find((x) => x.label === NETWORKS.data.shortLabel)!.value;
    expect(slow).toBe(-Math.round(NETWORKS.data.shortSat * UTILITIES.DATA_OFFICE_MUL)); // offices mind slow internet more
    expect(economy.computeSat(w, low).parts.some((x) => x.label.startsWith('Power'))).toBe(false);
    // the lift reaching the dark floors is slowed by the brownout
    const lift = [...w.transports.values()][0];
    expect(utilities.liftPower(w, lift.id)).toBeLessThan(1);
    expect(utilities.liftPower(w, lift.id)).toBeGreaterThanOrEqual(UTILITIES.BROWNOUT_LIFT);
  });

  it('plant rooms supply a band of floors, take load off the city bill, and end shortages', () => {
    const w = tower(true);
    const before = utilities.cityBill(w);
    ok(w.placeRoom('substation', 12, 24));
    ok(w.placeRoom('waterPumps', 12, 30));
    ok(w.placeRoom('commsRoom', 13, 24));
    const p = util(w).power;
    expect(utilities.shortFloors(w, 'power')).toBe('');
    expect(utilities.shortFloors(w, 'water')).toBe('');
    expect(utilities.shortFloors(w, 'data')).toBe('');
    expect(utilities.cityBill(w)).toBeLessThan(before);
    // the substation's 160 power is all used (the tower needs more than that); the city covers the rest down low
    const sub = w.roomAt(12, 24)!;
    const info = utilities.plantInfo(w, sub)!;
    expect(info.used).toBeCloseTo(PLANTS.substation!.supply, 6);
    expect([info.lo, info.hi]).toEqual([12 - 25, 12 + 25]);
    expect(p.totals.own).toBeCloseTo(160, 6);
    expect(p.totals.city).toBeCloseTo(p.totals.demand - 160, 6);
    // it filled the floors only it can reach (above the city's reach) before helping lower ones
    for (let l = 11; l <= 14; l++) expect(p.own.get(l)).toBeCloseTo(p.demand.get(l)!, 6);
    expect(economy.computeSat(w, w.roomAt(14, 10)!).parts.some((x) => x.label === NETWORKS.power.shortLabel)).toBe(false);
    const lift = [...w.transports.values()][0];
    expect(utilities.liftPower(w, lift.id)).toBe(1);
  });

  it('a plant room only reaches so far: pumps push water 30 floors up and feed 10 below', () => {
    const w = World.create('Reach');
    w.funds = 5_000_000; w.stars = 2;
    ok(w.paintRooms('lobby', 0, 10, 30));
    for (const l of [5, 16, 26, 36]) ok(w.placeRoom('office', l, 10));
    ok(w.placeRoom('waterPumps', 25, 20));
    const water = util(w).water;
    expect(water.own.get(16)).toBeGreaterThan(0);          // 9 floors below: fed
    expect(water.own.get(36)).toBeGreaterThan(0);          // 11 above: pushed up
    expect(water.own.get(5) ?? 0).toBe(0);                 // 20 below: out of reach (the city covers it)
    expect(water.city.get(5)).toBeGreaterThan(0);
  });

  it('the city bill is paid at midnight and while away', () => {
    const w = tower();
    const bill = utilities.cityBill(w);
    for (let t = 0; t < DAY + 10; t += 2) w.advance(2);
    expect(w.stats[0].breakdown['Utility bills']).toBeCloseTo(-bill, 4);
    const w2 = tower();
    const away = catchUp(w2, 3600 * 24, 7)!; // a real day away = 1 game day... 24 here
    expect(away.expenses).toBeGreaterThanOrEqual(bill * away.days - 1e-6);
  });

  it('old towers get a few days before shortages bite', () => {
    const w = tower();
    const save = JSON.parse(JSON.stringify(w.toSave()));
    delete save.utilGrace; // a save from before utilities
    const old = World.fromSave(save);
    expect(utilities.inGrace(old)).toBe(true);
    expect(economy.computeSat(old, old.roomAt(14, 10)!).parts.some((x) => x.label === NETWORKS.power.shortLabel)).toBe(false);
    old.t += UTILITIES.GRACE_DAYS * DAY + 1;
    expect(utilities.inGrace(old)).toBe(false);
    expect(economy.computeSat(old, old.roomAt(14, 10)!).parts.some((x) => x.label === NETWORKS.power.shortLabel)).toBe(true);
    // a new tower's save keeps no grace
    const again = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(utilities.inGrace(again)).toBe(false);
  });

  it('5★ needs every floor on your own supply', () => {
    const req = STAR_RANKS[5].requirements.find((q) => q.utilities)!;
    expect(req.future).toBeFalsy();
    const w = tower();
    expect(economy.reqStatus(w, req).met).toBe(false);
    for (const [k, x] of [['substation', 24], ['waterPumps', 30], ['commsRoom', 36]] as const) ok(w.placeRoom(k, 3, x));
    ok(w.placeRoom('substation', 11, 24)); ok(w.placeRoom('commsRoom', 11, 30));
    const s = economy.reqStatus(w, req);
    expect(s.met, s.text).toBe(true);
  });
});

describe('power cuts and backup generators', () => {
  it('power cuts are likelier when floors run short, rarer on your own supply', () => {
    const def = EMERGENCY_DEFS.find((d) => d.id === 'power')!;
    const short = tower();
    expect(utilities.cutRisk(short).mul).toBeGreaterThan(1);
    expect(utilities.cutRisk(short).why).toMatch(/running short/);
    expect(emergencies.crisisWeight(short, def)).toBeGreaterThan(def.weight);
    // the card blames the overload
    for (const r of short.rooms.values()) if (r.kind === 'office') r.status = 'occupied';
    short.t = Math.floor(short.t / DAY) * DAY + 13 * (DAY / 24);
    expect(emergencies.start(short, 'power')).toBe(true);
    expect(short.incidents.pending!.text).toContain(POWER_CUT_TEXT.overload);
    expect(short.incidents.pending!.text).toContain(POWER_CUT_TEXT.crawl);
    // one Substation in the middle covers every floor with room to spare: cuts are rarer
    const own = tower();
    ok(own.placeRoom('substation', 7, 24));
    expect(utilities.cutRisk(own).mul).toBe(UTILITIES.CUT_RISK.SELF);
    expect(emergencies.crisisWeight(own, def)).toBeCloseTo(def.weight * UTILITIES.CUT_RISK.SELF, 6);
  });

  it('a Substation running flat out makes cuts likelier', () => {
    const w = tower(true); // needs more power than one Substation gives
    ok(w.placeRoom('substation', 12, 24));
    expect(utilities.shortFloors(w, 'power')).toBe('');
    expect(utilities.cutRisk(w).mul).toBeCloseTo(UTILITIES.CUT_RISK.FLAT_OUT, 6);
    expect(utilities.cutRisk(w).why).toMatch(/flat out/);
  });

  it('old towers in their grace period get no extra cuts', () => {
    const w = tower();
    const save = JSON.parse(JSON.stringify(w.toSave()));
    delete save.utilGrace;
    expect(utilities.cutRisk(World.fromSave(save)).mul).toBe(1);
  });

  it('a Backup Generator keeps the lifts it reaches at full speed in a power cut', () => {
    const w = tower();
    w.stars = 2;
    ok(w.placeTransport('liftStd', 26, 0, 14, 1));
    ok(w.placeRoom('generator', 13, 30));
    // both lifts are in reach (13F ± 30) and use 2 of its 8 cars
    expect(utilities.liftsBacked(w)).toEqual({ backed: 2, lifts: 2 });
    const info = utilities.generatorInfo(w, w.roomAt(13, 30)!);
    expect(info).toMatchObject({ lifts: 2, cars: 2, outOfReach: 0 });
    for (const r of w.rooms.values()) if (r.kind === 'office') r.status = 'occupied';
    w.t = Math.floor(w.t / DAY) * DAY + 13 * (DAY / 24);
    expect(emergencies.start(w, 'power')).toBe(true);
    expect(w.incidents.pending!.text).toContain(POWER_CUT_TEXT.backedAll);
    w.advance(0.1);
    for (const b of w.banks.values()) expect(b.power).toBeGreaterThan(EMERGENCY.POWER_CUT_LIFT_SPEED);
  });

  it('a generator only backs lifts whose whole shaft it reaches, up to its car limit', () => {
    const w = tower();
    w.stars = 2;
    ok(w.placeTransport('liftStd', 26, 0, 14, 7)); // 7 more cars: 8 in all, the generator's limit is 8
    ok(w.placeRoom('generator', 13, 60));
    expect(utilities.liftsBacked(w)).toEqual({ backed: 2, lifts: 2 });
    ok(w.placeTransport('liftStd', 66, 0, 3, 1)); // a 9th car: no room left on this generator
    expect(utilities.liftsBacked(w)).toEqual({ backed: 2, lifts: 3 });
    expect(utilities.generatorInfo(w, w.roomAt(13, 60)!).outOfReach).toBe(1);
  });
});
