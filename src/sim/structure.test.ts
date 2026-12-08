import { describe, expect, it } from 'vitest';
import { World } from './world';
import { ROOMS, type RoomKind } from '../data/rooms';
import { AGEING, STRUCTURE } from '../data/structure';
import { PLANTS } from '../data/utilities';
import { DAY } from './time';
import type { Transport } from './types';
import * as structure from './structure';
import * as economy from './economy';
import * as utilities from './utilities';
import * as units from './units';
import * as seasons from './seasons';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** ★5 with plenty of money and every planning permit (sandbox off, so the rules count), a lobby and seasons off. */
function tower(): World {
  const w = World.create('S');
  w.sandbox = false; w.stars = 5; w.level = 25; w.funds = 500_000_000; w.reputation = 70; w.permits = 3;
  ok(w.paintRooms('lobby', 0, 0, 79));
  return w;
}
const at = (w: World, kind: RoomKind, level: number) => [...w.rooms.values()].find((r) => r.kind === kind && r.level === level)!;
const line = (w: World, kind: RoomKind, level: number, text: RegExp) => economy.computeSat(w, at(w, kind, level)).parts.find((p) => text.test(p.label));

describe('Outrigger Trusses', () => {
  it(`floors more than ${STRUCTURE.SPAN} above the street sway, until a truss holds them`, () => {
    const w = tower();
    ok(w.placeRoom('apartment', 20, 0));
    ok(w.placeRoom('apartment', 30, 0));
    expect(line(w, 'apartment', 20, /sways/)).toBeUndefined();
    const sway = line(w, 'apartment', 30, /sways/)!;
    expect(sway.value).toBe(-Math.round(5 * STRUCTURE.SWAY_PER_FLOOR));
    ok(w.placeRoom('outrigger', 22, 0));
    expect(structure.baseOf(w, 30)).toBe(22);
    expect(line(w, 'apartment', 30, /sways/)).toBeUndefined();
    expect(structure.swayAt(w, 22 + STRUCTURE.SPAN + 4)).toBe(4);
  });

  it('a truss\'s floor is a plant floor: more supply and longer reach', () => {
    const w = tower();
    ok(w.placeRoom('substation', 10, 0));
    const plain = utilities.plantInfo(w, at(w, 'substation', 10))!;
    expect(plain.supply).toBeCloseTo(PLANTS.substation!.supply);
    ok(w.placeRoom('outrigger', 10, 10));
    w.afterConstruction();
    const sub = at(w, 'substation', 10);
    const boosted = utilities.plantInfo(w, sub)!;
    expect(boosted.supply).toBeCloseTo(PLANTS.substation!.supply * (1 + STRUCTURE.PLANT_FLOOR_OUTPUT));
    expect(boosted.hi - plain.hi).toBe(STRUCTURE.PLANT_FLOOR_REACH);
    expect(plain.lo - boosted.lo).toBe(STRUCTURE.PLANT_FLOOR_REACH);
    // service ducting on the truss adds to the boost
    expect(units.install(w, at(w, 'outrigger', 10), 'outrigger.ducting')).toBeNull();
    expect(utilities.plantInfo(w, sub)!.supply).toBeCloseTo(PLANTS.substation!.supply * (1 + STRUCTURE.PLANT_FLOOR_OUTPUT + 0.15));
    expect(w.util.nets.power.totals.capacity).toBeCloseTo(PLANTS.substation!.supply * (1 + STRUCTURE.PLANT_FLOOR_OUTPUT + 0.15));
  });
});

describe('the Wind Damper', () => {
  function tall(): World {
    const w = tower();
    for (const l of [20, 45]) ok(w.placeRoom('outrigger', l, 30)); // so only the wind counts
    ok(w.placeRoom('apartment', 65, 0));
    ok(w.placeRoom('apartment', 58, 0));
    return w;
  }

  it(`a tower over ${STRUCTURE.DAMPER.FROM} floors sways in the wind without one near its top`, () => {
    const w = tall();
    expect(structure.frame(w).needsDamper).toBe(true);
    const windy = line(w, 'apartment', 65, /wind/)!;
    expect(windy.value).toBe(-Math.round(STRUCTURE.DAMPER.SAT * STRUCTURE.DAMPER.CALM_WIND));
    expect(line(w, 'apartment', 58, /wind/)).toBeUndefined(); // below the line
    ok(w.placeRoom('windDamper', 55, 0));
    expect(structure.frame(w).damper?.kind).toBe('windDamper');
    expect(line(w, 'apartment', 65, /wind/)).toBeUndefined();
  });

  it('one too far below the top doesn\'t help, until active damping stretches its reach', () => {
    const w = tall();
    ok(w.placeRoom('windDamper', 44, 0));
    let f = structure.frame(w);
    expect(f.damper).toBeNull();
    expect(f.lowDampers.length).toBe(1);
    expect(units.install(w, f.lowDampers[0], 'windDamper.activeDamping')).toBeNull();
    f = structure.frame(w);
    expect(structure.damperBand(f.damper!)).toBe(Math.round(STRUCTURE.DAMPER.TOP_BAND * 1.6));
  });

  it('in a storm, lifts up to the swaying top slow down', () => {
    const w = tall();
    w.seasonsOn = true;
    let day = 0;
    while (seasons.weatherOn(w, day) !== 'storm' && day < 2000) day++;
    expect(seasons.weatherOn(w, day)).toBe('storm');
    w.t = day * DAY + DAY / 2;
    const lift = { top: 66 } as Transport, low = { top: 40 } as Transport;
    expect(structure.liftWind(w, lift)).toBe(seasons.trouble(w) ? STRUCTURE.DAMPER.STORM_LIFT : 1);
    expect(structure.liftWind(w, low)).toBe(1);
    expect(line(w, 'apartment', 65, /storm/)!.value).toBe(-Math.round(STRUCTURE.DAMPER.SAT * STRUCTURE.DAMPER.WIND.storm));
  });
});

describe('wear and refurbishing', () => {
  it('rooms wear each day; empty ones slower, busy ones faster', () => {
    const w = tower();
    ok(w.placeRoom('apartment', 1, 0));
    ok(w.placeRoom('office', 1, 10));
    ok(w.placeRoom('cafe', 1, 20));
    const apt = at(w, 'apartment', 1), off = at(w, 'office', 1), cafe = at(w, 'cafe', 1);
    apt.status = 'occupied'; cafe.status = 'occupied'; cafe.customersToday = 100;
    structure.age(w);
    expect(apt.wear).toBeCloseTo(AGEING.WEAR_PER_DAY.home);
    expect(off.wear).toBeCloseTo(AGEING.WEAR_PER_DAY.office * AGEING.VACANT_MUL);
    expect(cafe.wear).toBeCloseTo(AGEING.WEAR_PER_DAY.venue + 100 * AGEING.PER_CUSTOMER);
    // steel and lobbies don't wear
    ok(w.placeRoom('outrigger', 2, 0));
    structure.age(w);
    expect(at(w, 'outrigger', 2).wear).toBeUndefined();
    expect(at(w, 'lobby', 0).wear).toBeUndefined();
  });

  it('a worn room loses happiness; refurbishing makes it new and its people pleased', () => {
    const w = tower();
    ok(w.placeRoom('apartment', 1, 0));
    const apt = at(w, 'apartment', 1);
    apt.status = 'occupied';
    apt.wear = 100;
    expect(line(w, 'apartment', 1, /Worn out/)!.value).toBe(-AGEING.WEAR_SAT);
    apt.wear = AGEING.TIRED_FROM;
    expect(line(w, 'apartment', 1, /tired|Worn/)).toBeUndefined();
    apt.wear = 80;
    expect(structure.condition(apt)).toBe('worn');
    const cost = structure.refurbCost(apt), funds = w.funds;
    expect(cost).toBe(Math.round(ROOMS.apartment.cost * AGEING.REFURB_SHARE * 0.8));
    expect(structure.refurbish(w, apt)).toBeNull();
    expect(w.funds).toBe(funds - cost);
    expect(apt.wear).toBe(0);
    expect(line(w, 'apartment', 1, /Just refurbished/)!.value).toBe(AGEING.FRESH_SAT);
    expect(structure.refurbish(w, apt)).toMatch(/like new/);
    w.t += AGEING.FRESH_DAYS * DAY + 1;
    expect(line(w, 'apartment', 1, /Just refurbished/)).toBeUndefined();
  });

  it('a worn plant room supplies less, until it is refurbished', () => {
    const w = tower();
    ok(w.placeRoom('substation', 1, 0));
    const sub = at(w, 'substation', 1);
    sub.wear = 100;
    utilities.refresh(w);
    expect(utilities.plantInfo(w, sub)!.supply).toBeCloseTo(PLANTS.substation!.supply * (1 - AGEING.PLANT_LOSS));
    expect(structure.refurbish(w, sub)).toBeNull();
    expect(w.util.nets.power.totals.capacity).toBeCloseTo(PLANTS.substation!.supply);
  });

  it('the end of the day ages rooms, and wear is saved', () => {
    const w = tower();
    ok(w.placeRoom('apartment', 1, 0));
    economy.endOfDay(w, 0);
    expect(at(w, 'apartment', 1).wear).toBeGreaterThan(0);
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(at(back, 'apartment', 1).wear).toBeCloseTo(at(w, 'apartment', 1).wear!);
  });
});

describe('old towers', () => {
  it('get a few days before swaying counts', () => {
    const w = tower();
    ok(w.placeRoom('apartment', 30, 0));
    const save = JSON.parse(JSON.stringify(w.toSave()));
    delete save.structGrace; // a save from before structure
    const old = World.fromSave(save);
    expect(structure.inGrace(old)).toBe(true);
    expect(line(old, 'apartment', 30, /sways/)).toBeUndefined();
    old.t += STRUCTURE.GRACE_DAYS * DAY + 1;
    expect(line(old, 'apartment', 30, /sways/)).toBeDefined();
    // a new tower's save keeps no grace
    expect(structure.inGrace(World.fromSave(JSON.parse(JSON.stringify(w.toSave()))))).toBe(false);
  });
});
