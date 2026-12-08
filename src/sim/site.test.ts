import { describe, expect, it } from 'vitest';
import { World } from './world';
import { at } from './time';
import { BALANCE, LAND } from '../data/balance';
import { SITE } from '../data/site';
import { reqStatus } from './economy';
import * as loans from './loans';
import * as people from './people';
import * as visitors from './visitors';
import * as emergencies from './emergencies';
import * as incidents from './incidents';
import { crossingSeconds, footprint, fromSite, groundSeconds, landBlocked, overlaps, toSite } from './site';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A first tower at ★3: a lobby 0–19, offices on 1F–2F, stairs. */
function first(stars = 3): World {
  const w = World.create('First');
  w.sandbox = false; w.stars = stars; w.level = 13; w.funds = 5_000_000; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 30, 49));
  for (const l of [1, 2]) { ok(w.placeRoom('office', l, 30)); ok(w.placeRoom('office', l, 36)); }
  ok(w.placeTransport('stairs', 44, 0, 2));
  return w;
}
/** Facing the first tower across a lawn: 80 m in front of it, turned round. */
const FACING = { x: 160, z: 80, rot: 2 };

describe('the site plan (data/site.ts)', () => {
  it('turns a tower a quarter at a time and back', () => {
    for (const rot of [0, 1, 2, 3]) {
      const p = { x: 10, z: -20, rot };
      const s = toSite(p, 7, 3);
      const back = fromSite(p, s.x, s.z);
      expect(back.x).toBeCloseTo(7); expect(back.z).toBeCloseTo(3);
    }
    // turned round, its front faces the first tower's front
    expect(toSite({ x: 0, z: 0, rot: 2 }, 0, 1).z).toBeCloseTo(-1);
  });

  it('a second tower needs ★3 and the land price, and can\'t overlap the first one\'s land', () => {
    const early = first(2);
    expect(early.addTower(FACING)).toMatch(/unlocks at ★3/);
    const w = first();
    const funds = w.funds;
    expect(w.addTower({ x: 40, z: 0, rot: 0 })).toMatch(/Too close to First/);
    expect(w.addTower({ x: 40, z: 5000, rot: 0 })).toMatch(/edge of your site/);
    const t = w.addTower(FACING) as World;
    expect(t).toBeInstanceOf(World);
    expect(t.name).toBe('Tower 2');
    expect(w.funds).toBe(funds - SITE.LAND_COST[2]);
    expect(w.towers).toEqual([w, t]);
    expect(t.site).toBe(w);
    // the next one waits for ★4
    expect(w.addTower({ x: -300, z: 0, rot: 1 })).toMatch(/unlocks at ★4/);
  });

  it('the towers share money, stars, level and messages; each keeps its own tenants', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    t.funds -= 1000;
    expect(w.funds).toBe(t.funds);
    w.stars = 4; w.level = 16;
    expect(t.stars).toBe(4);
    expect(t.level).toBe(16);
    expect(t.maxLevel).toBe(w.maxLevel);
    ok(t.paintRooms('lobby', 0, 0, 9));
    expect(t.rooms.size).toBe(10);
    expect(w.rooms.size).toBeGreaterThan(10);
    t.notify('info', 'Hello');
    expect(w.notices[0].text).toBe('Tower 2: Hello');
    expect(w.notices[0].tower).toBe(t.towerId);
    expect(t.notices).toBe(w.notices);
  });

  it('each tower draws its own visitors: a new, empty tower doesn\'t leave the first with none', () => {
    const w = first();
    ok(w.placeRoom('cafe', 1, 46));
    const cafe = w.roomAt(1, 46)!;
    cafe.status = 'occupied';
    w.stateVersion++;
    const t = w.addTower(FACING) as World;
    w.t = at(2, 12); t.t = w.t; // midday, both towers on the same game minute
    w.visitorCarry = 0; t.visitorCarry = 0;
    // the site steps the other towers first, then the first one, all in the same minute
    for (let i = 0; i < 20; i++) { people.spawnVisitors(t, 1); people.spawnVisitors(w, 1); }
    expect(t.visitorCarry).toBe(0); // nothing open there yet
    expect(w.visitorCarry).toBeGreaterThan(0);
    expect(visitors.inTowerNow(t)).toBe(0);
  });

  it('an emergency in the second tower brings up its card (and only one card is up at a time)', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    ok(t.paintRooms('lobby', 0, 10, 29));
    for (let l = 1; l <= 4; l++) { ok(t.buildFloor(l, 10, 29)); ok(t.placeRoom('office', l, 16)); }
    ok(t.placeTransport('liftStd', 12, 0, 4, 2));
    t.afterConstruction();
    w.t = at(2, 13); t.t = w.t;
    expect(w.cardTower).toBeUndefined();
    expect(emergencies.start(t, 'lift')).toBe(true);
    // the card is the second tower's, and the whole site knows it's up
    expect(t.incidents.pending?.crisis).toBeDefined();
    expect(w.cardTower).toBe(t);
    expect(t.cardTower).toBe(t);
    // nothing else starts anywhere while it's up
    expect(emergencies.start(w, 'pipe')).toBe(false);
    // answering it there sends help
    const i = t.incidents.pending!.choices.findIndex((c) => /engineer/.test(c.label));
    expect(incidents.canChoose(t, i)).toBe(true);
    incidents.choose(t, i);
    incidents.dismiss(t);
    expect(w.cardTower).toBeUndefined();
    expect(t.incidents.crises[0].crew).toBe('liftEngineer');
  });

  it('runs on one clock, and the day ends once for the site: one loan repayment, one go at the stars', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    ok(t.paintRooms('lobby', 0, 0, 9));
    expect(loans.borrow(w, loans.choices(w)[0])).toBe(true);
    const left = w.loan!.daysLeft;
    w.t = at(3, 23.9); t.t = w.t;
    for (let i = 0; i < 10; i++) w.advance(1); // 0.1 h to midnight is 3 s; advance takes at most 2 s at a time
    expect(t.t).toBe(w.t);
    expect(w.loan!.daysLeft).toBe(left - 1);
    expect(w.siteDay).toEqual({ profit: 0, visitors: 0 });
    // the other tower's day is in its own books
    expect(t.stats.length).toBe(1);
    expect(w.stats.length).toBe(1);
  });

  it('stars count every tower: population added up, a room in any tower', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    ok(t.paintRooms('lobby', 0, 0, 19));
    ok(t.placeRoom('apartment', 1, 0));
    const home = [...t.rooms.values()].find((r) => r.kind === 'apartment')!;
    home.status = 'occupied'; home.occupants = [1, 2, 3];
    const office = [...w.rooms.values()].find((r) => r.kind === 'office')!;
    office.status = 'occupied'; office.occupants = [4, 5];
    expect(reqStatus(w, { label: 'people', population: 5 }).met).toBe(true);
    expect(reqStatus(t, { label: 'people', population: 5 }).text).toBe('5 / 5');
    expect(reqStatus(w, { label: 'homes', hasRoom: 'apartment' }).met).toBe(true);
  });

  it('saves and loads the whole site', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    ok(t.paintRooms('lobby', 0, 0, 9));
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(back.towers.length).toBe(2);
    const t2 = back.towers[1];
    expect(t2.name).toBe('Tower 2');
    expect(t2.place).toEqual(FACING);
    expect(t2.rooms.size).toBe(10);
    expect(t2.funds).toBe(back.funds);
    expect(t2.host).toBe(back);
    // an old save is a site of one
    expect(World.fromSave(JSON.parse(JSON.stringify(first().toSave()))).towers.length).toBe(1);
  });

  it('land next door can\'t be bought into another tower\'s land', () => {
    const w = first();
    // a tower turned side-on just past the first one's right-hand edge
    const t = w.addTower({ x: BALANCE.LOT_TILES * BALANCE.TILE_M + 40, z: 20, rot: 1 }) as World;
    expect(t).toBeInstanceOf(World);
    expect(w.plotBlocked('right')).toMatch(/Too close to Tower 2/);
    expect(w.buyPlot('right').ok).toBe(false);
    ok(w.buyPlot('left'));
    expect(overlaps(footprint(w.place, w.lot), footprint(t.place, t.lot))).toBe(false);
    expect(landBlocked(w, t.place, t.lot, t)).toBeNull();
    expect(LAND.MAX_PLOTS).toBe(10);
  });

  it('the other tower\'s café is in reach across the lawn, and quicker by a Sky Link', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    expect(w.checkRoom('skyLink', 1, 42).ok).toBe(true);
    // the other tower: a lobby and a café on 1F, with stairs
    ok(t.paintRooms('lobby', 0, 0, 15));
    ok(t.placeRoom('cafe', 1, 0));
    ok(t.placeTransport('stairs', 10, 0, 1));
    const cafe = [...t.rooms.values()].find((r) => r.kind === 'cafe')!;
    cafe.status = 'occupied';
    t.afterConstruction();
    const key = w.amenityKey(1, 30);
    // already in reach across the lawn, lobby to lobby (the ground link)
    const lawn = w.amenity.get(key)?.coffee ?? Infinity;
    expect(lawn).toBeLessThan(Infinity);
    expect(lawn).toBeGreaterThan(groundSeconds(w, t, 'clear'));
    ok(w.placeRoom('skyLink', 1, 42));
    const link = [...w.rooms.values()].find((r) => r.kind === 'skyLink')!;
    expect(link.link).toBe(t.towerId);
    // the Sky Link is quicker
    const coffee = w.amenity.get(key)?.coffee ?? Infinity;
    expect(coffee).toBeLessThan(lawn);
    expect(coffee).toBeGreaterThan(crossingSeconds(w, t));
    // a lone tower can't have one
    expect(first().checkRoom('skyLink', 1, 42).reason).toMatch(/another tower/);
  });
});
