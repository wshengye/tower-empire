import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, at } from './time';
import { DOUBLE_DECK, TRANSPORT, transportUpkeep } from '../data/transport';
import { SITE } from '../data/site';
import { concourseSeconds, groundSeconds, sharedVia } from './site';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A first tower at ★3 (level 16, so the Metro Station is open): a lobby 30–49, offices on 1F–2F, stairs. */
function first(): World {
  const w = World.create('First');
  w.sandbox = false; w.stars = 3; w.level = 16; w.funds = 5_000_000; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 30, 49));
  for (const l of [1, 2]) { ok(w.placeRoom('office', l, 30)); ok(w.placeRoom('office', l, 36)); }
  ok(w.placeTransport('stairs', 44, 0, 2));
  return w;
}
const FACING = { x: 160, z: 80, rot: 2 };

describe('extending a lift (the floor fix)', () => {
  it('builds, and charges for, any floor the longer shaft needs', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 20));
    ok(w.placeTransport('liftStd', 10, 0, 2));
    const tr = [...w.transports.values()][0];
    expect(w.hasSlab(4, 10)).toBe(false);
    const funds = w.funds;
    const r = w.setSpan(tr.id, 0, 4);
    ok(r);
    for (const l of [3, 4]) expect(w.hasSlab(l, 10) && w.hasSlab(l, 11), `floor ${l}`).toBe(true);
    expect(r.floorCost ?? 0).toBeGreaterThan(0);
    expect(funds - w.funds).toBeCloseTo(2 * TRANSPORT.liftStd.costPerFloor + (r.floorCost ?? 0));
    // nothing can be built over the shaft there now
    expect(w.checkRoom('officeSmall', 4, 9).ok).toBe(false);
  });

  it('a saved lift that reaches floors that were never built gets them when the game loads, free', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 20));
    ok(w.placeTransport('liftStd', 10, 0, 2));
    const tr = [...w.transports.values()][0];
    tr.top = 5; // what extending did before the fix
    const data = JSON.parse(JSON.stringify(w.toSave()));
    const w2 = World.fromSave(data);
    for (const l of [3, 4, 5]) expect(w2.hasSlab(l, 10) && w2.hasSlab(l, 11), `floor ${l}`).toBe(true);
    expect(Math.round(w2.funds)).toBe(Math.round(w.funds));
  });
});

describe('towers joined at ground level, and the Underground Concourse (data/site.ts)', () => {
  it('the walk across the lawn takes longer in bad weather', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    const clear = groundSeconds(w, t, 'clear');
    expect(groundSeconds(w, t, 'rain')).toBeCloseTo(clear * SITE.WEATHER_MUL.rain!);
    expect(groundSeconds(w, t, 'storm')).toBeGreaterThan(groundSeconds(w, t, 'rain'));
    // the concourse is quicker than the lawn, whatever the weather
    expect(concourseSeconds(w, t)).toBeLessThan(clear);
  });

  it('a concourse points at the nearest tower, and shares the Metro Station and Car Park across', () => {
    const w = first();
    const t = w.addTower(FACING) as World;
    // the other tower: a lobby, a Metro Station and a Car Park in B1
    ok(t.paintRooms('lobby', 0, 0, 40));
    ok(t.placeRoom('metro', -1, 0));
    ok(t.placeRoom('carPark', -1, 26));
    ok(t.placeTransport('stairs', 37, -1, 0));
    expect(sharedVia(w, 'metro')).toBeNull();
    // this tower: a concourse in B1, stairs down from the lobby
    ok(w.placeRoom('concourse', -1, 30));
    ok(w.placeTransport('stairs', 40, -1, 0));
    const via = [...w.rooms.values()].find((r) => r.kind === 'concourse')!;
    expect(via.link).toBe(t.towerId);
    expect(via.noAccess).toBe(false);
    expect(sharedVia(w, 'metro')?.via).toBe(via);
    expect(sharedVia(w, 'carPark')?.tower).toBe(t);
    // the other tower has its own, so it shares nothing back
    expect(sharedVia(t, 'metro')).toBeNull();

    const office = [...w.rooms.values()].find((r) => r.kind === 'office')!;
    // a commuter who takes the train comes in through the concourse
    const rider = people.newPerson(w, 'worker', { mode: 'metro' });
    expect(people.arriveFromOutside(w, rider, office, 'arrive')).toBe(true);
    expect(rider.ag?.level).toBe(-1);
    // a driver parks across, and pays that tower on the way out
    const cp = [...t.rooms.values()].find((r) => r.kind === 'carPark')!;
    const driver = people.newPerson(w, 'worker', { mode: 'car' });
    expect(people.arriveFromOutside(w, driver, office, 'arrive')).toBe(true);
    expect(driver.parkShared).toBe(t.towerId);
    expect(cp.parked).toBe(1);
    expect(t.parking.today.cars).toBe(1);
    w.t += 3 * 3600;
    people.finishExit(w, driver);
    expect(cp.parked).toBe(0);
    expect(driver.parkShared).toBeUndefined();
    expect(t.parking.today.income).toBeGreaterThan(0);
  });

  it('a lone tower can\'t have a concourse', () => {
    expect(first().checkRoom('concourse', -1, 30).reason).toMatch(/another tower/);
  });
});

describe('double-deck cars (data/transport.ts DOUBLE_DECK)', () => {
  it('open at ★4, cost the conversion per car, and pair the floors from the bottom', () => {
    const w = World.create('T');
    w.sandbox = false; w.stars = 3; w.level = 15; w.funds = 1_000_000;
    ok(w.paintRooms('lobby', 0, 0, 30));
    ok(w.placeTransport('liftStd', 10, 0, 7, 2));
    const tr = [...w.transports.values()][0];
    expect(w.setDecks(tr.id, 2).reason).toMatch(/★4/);
    w.stars = 4; w.level = 16;
    const funds = w.funds;
    ok(w.setDecks(tr.id, 2));
    expect(funds - w.funds).toBe(DOUBLE_DECK.COST_PER_CAR * 2);
    expect(transportUpkeep(tr)).toBe((TRANSPORT.liftStd.upkeep + DOUBLE_DECK.UPKEEP_PER_CAR) * 2);
    const b = w.banks.get(tr.id)!;
    expect(b.halts).toEqual([0, 2, 4, 6]);
    expect(b.haltOf(5)).toBe(4);
    expect(b.haltOf(7)).toBe(6); // the top floor is the upper deck of the last halt
    expect(b.floorsAt(4)).toEqual([4, 5]);
    expect(b.cap).toBe(2 * TRANSPORT.liftStd.capacity);
    // a car added later costs the conversion too; going back refunds half of it
    const f2 = w.funds;
    ok(w.setCars(tr.id, 3));
    expect(f2 - w.funds).toBe(TRANSPORT.liftStd.costPerCar + DOUBLE_DECK.COST_PER_CAR);
    const f3 = w.funds;
    ok(w.setDecks(tr.id, 1));
    expect(w.funds - f3).toBe(DOUBLE_DECK.COST_PER_CAR * 3 * 0.5);
    expect(w.banks.get(tr.id)!.halts).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('an odd number of floors: the top floor gets its own halt', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 30));
    ok(w.placeTransport('liftStd', 10, 0, 6));
    const tr = [...w.transports.values()][0];
    ok(w.setDecks(tr.id, 2));
    const b = w.banks.get(tr.id)!;
    expect(b.halts).toEqual([0, 2, 4, 5]);
    expect(b.floorsAt(5)).toEqual([6]);
  });

  it('a day with double-deck cars: people reach every floor and nobody waits for ages', () => {
    const w = World.create('T');
    w.rng.state = 4242;
    ok(w.paintRooms('lobby', 0, 10, 40));
    for (let l = 1; l <= 7; l++) { ok(w.placeRoom('office', l, 12)); ok(w.placeRoom('office', l, 18)); ok(w.placeRoom('apartment', l, 28)); }
    ok(w.placeRoom('cafe', 1, 36));
    ok(w.placeTransport('liftStd', 24, 0, 7, 2));
    const tr = [...w.transports.values()][0];
    ok(w.setDecks(tr.id, 2));
    let upper = 0, rode = 0;
    const end = w.t + 2 * DAY;
    while (w.t < end) {
      w.advance(0.1);
      for (const b of w.banks.values()) for (const c of b.cars) for (const pid of c.riders) { rode++; if (b.deckOf(w, pid) === 1) upper++; }
    }
    expect(rode).toBeGreaterThan(0);
    expect(upper).toBeGreaterThan(0);
    expect(w.population).toBeGreaterThan(20);
    // people at work on the upper floor of a pair, mid-morning on a weekday
    while (w.t < at(3, 11)) w.advance(0.5);
    const atWork = [...w.persons.values()].filter((p) => p.kind === 'worker' && p.where === 'room' && w.rooms.get(p.roomId!)?.level === 3).length;
    expect(atWork).toBeGreaterThan(0);
    for (const b of w.banks.values()) expect(b.waitEMA).toBeLessThan(120);
  });
});
