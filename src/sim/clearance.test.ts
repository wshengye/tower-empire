import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BALANCE, LAND } from '../data/balance';
import { CLEARANCE } from '../data/clearance';
import { skyClearance } from '../data/rooms';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A lobby 0–19 with offices on 1F–3F over it and a lift up to 4F; a Pocket Park on the street beside it at 20–25. */
function tower(stars = 3): World {
  const w = World.create('Clearance');
  w.sandbox = false; w.stars = stars; w.level = 25;
  w.funds = 5_000_000; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 0, 19));
  for (let l = 1; l <= 3; l++) { ok(w.placeRoom('office', l, 0)); ok(w.placeRoom('office', l, 6)); }
  ok(w.placeTransport('liftStd', 16, 0, 4, 1));
  ok(w.placeRoom('pocketPark', 0, 20));
  return w;
}

describe('building over outdoor rooms (data/clearance.ts)', () => {
  it('outdoor rooms keep 3 empty floors above them; the Drone Port and Sky Pavilion keep the whole sky', () => {
    expect(CLEARANCE.FLOORS).toBe(3);
    expect(skyClearance('pocketPark')).toBe(3);
    expect(skyClearance('rooftopPool')).toBe(3);
    expect(skyClearance('playground')).toBe(3);
    expect(skyClearance('dronePort')).toBe(Infinity);
    expect(skyClearance('skyPavilion')).toBe(Infinity);
    expect(skyClearance('office')).toBe(0);
  });

  it('a floor 4 up can reach out over the plaza on a heavy truss and columns, priced per tile', () => {
    const w = tower();
    for (const l of [1, 2, 3]) expect(w.checkRoom('office', l, 20).reason).toMatch(/Pocket Park below needs open sky: 3 empty floors/);
    const c = w.checkRoom('office', 4, 20);
    ok(c);
    expect(c.floors?.span).toEqual({ heavy: 6, bridge: 0, over: 'pocketPark' });
    // the 6 tiles over the park cost the heavy price; the 2 tiles back to the lift stand on floors built underneath, as usual
    expect(c.floorCost).toBe(6 * CLEARANCE.HEAVY_TILE + 2 * 4 * BALANCE.SLAB_COST);
    ok(w.placeRoom('office', 4, 20));
    for (let x = 20; x < 26; x++) {
      expect(w.hasSlab(4, x)).toBe(true);
      for (const l of [1, 2, 3]) expect(w.hasSlab(l, x)).toBe(false);
    }
    expect(w.spans(4)).toEqual([{ a: 20, b: 26, kind: 'heavy' }]);
    // floors above it stand on it at the normal price
    ok(w.placeTransport('liftStd', 16, 4, 5, 1));
    const up = w.checkRoom('office', 5, 20);
    ok(up);
    expect(up.floors?.span).toBeUndefined();
    // still nothing in the open air under it
    expect(w.checkRoom('officeSmall', 2, 20).ok).toBe(false);
  });

  it('an outdoor room can go under a floor that is already high enough, but not under a low one', () => {
    const w = tower();
    ok(w.placeRoom('office', 4, 20));
    const park = w.roomAt(0, 20)!;
    w.demolishRoom(park.id);
    ok(w.checkRoom('pocketPark', 0, 20));
    ok(w.placeRoom('playground', 0, 20)); // 8 tiles: 20–27, partly under the overhang
    // under the offices on 1F–3F: too low
    expect(w.checkRoom('pocketPark', 0, 2).ok).toBe(false);
  });

  it('a terrace on a setback: floors 4 above it can reach back out over it', () => {
    const w = tower();
    ok(w.placeRoom('terraceCafe', 4, 0)); // on the roof of 3F, tiles 0–5
    ok(w.placeTransport('liftStd', 16, 4, 8, 1));
    expect(w.checkRoom('office', 7, 0).reason).toMatch(/Terrace Café below needs open sky/);
    const c = w.checkRoom('office', 8, 0);
    ok(c);
    expect(c.floors?.span?.over).toBe('terraceCafe');
    ok(w.placeRoom('office', 8, 0));
    expect(w.hasSlab(5, 0)).toBe(false);
    expect(w.spans(8).length).toBe(1);
  });

  it('the Drone Port still needs open sky all the way up', () => {
    const w = tower(5);
    w.level = 60;
    ok(w.placeTransport('liftStd', 16, 4, 9, 1));
    ok(w.placeRoom('dronePort', 4, 0)); // 10 tiles on the roof of 3F
    expect(w.checkRoom('office', 9, 0).reason).toMatch(/Drone Port below needs open sky$/);
  });

  it('the floor under a held-up floor can\'t be trimmed away', () => {
    const w = tower();
    ok(w.placeRoom('office', 4, 20));
    w.demolishRoom(w.roomAt(0, 20)!.id);
    const s0 = w.strips.get(0)!;
    expect(s0.x1).toBe(26);
    const c = w.checkResize(0, 'right', 22);
    expect(c.ok).toBe(false);
    expect(c.reason).toMatch(/supports of a floor above/);
  });

  it('undo gives back what the held-up floor cost', () => {
    const w = tower();
    const before = w.funds;
    ok(w.placeRoom('office', 4, 20));
    expect(w.funds).toBeLessThan(before - 6 * CLEARANCE.HEAVY_TILE);
    expect(w.undo()).toBe(true);
    expect(w.funds).toBe(before);
    expect(w.hasSlab(4, 22)).toBe(false);
  });

  it('between twin towers, a floor across the gap rests on both towers, at the bridge price, and joins them', () => {
    const w = World.create('Twin clearance');
    w.sandbox = false; w.stars = 5; w.level = 60; w.funds = 50_000_000; w.reputation = 70;
    ok(w.paintRooms('lobby', 0, 0, 15));
    for (let l = 1; l <= 3; l++) { ok(w.placeRoom('office', l, 0)); ok(w.placeRoom('office', l, 6)); ok(w.placeRoom('officeSmall', l, 12)); }
    expect(w.strips.get(3)).toEqual({ x0: 0, x1: 16 });
    // a second tower 6 tiles away (the narrowest gap) and a park on the shared ground floor between them
    ok(w.buildFloor(3, 22, 27));
    expect(w.strips.get(3)?.gap).toEqual([16, 22]);
    ok(w.placeRoom('pocketPark', 0, 16));
    const c = w.checkFloor(4, 0, 27);
    ok(c);
    expect(c.floors?.span).toEqual({ heavy: 0, bridge: 6, over: 'pocketPark' });
    ok(w.buildFloor(4, 0, 27));
    expect(w.strips.get(4)?.gap).toBeUndefined(); // one floor: people can walk across
    expect(w.spans(4)).toEqual([{ a: 16, b: 22, kind: 'bridge' }]);
    expect(w.hasSlab(3, 18)).toBe(false);
  });

  it('there are 10 plots for sale on each side now', () => {
    expect(LAND.MAX_PLOTS).toBe(10);
    const w = World.create('Land');
    w.sandbox = false; w.funds = 1e9;
    for (let i = 0; i < LAND.MAX_PLOTS; i++) { ok(w.buyPlot('left')); ok(w.buyPlot('right')); }
    expect(w.plotCost('left')).toBeNull();
    expect(w.lot).toEqual({ x0: -100, x1: BALANCE.LOT_TILES + 100 });
    ok(w.paintRooms('lobby', 0, -100, -90));
    ok(w.paintRooms('lobby', 0, 170, 179));
    expect(w.roomAt(0, -100)?.kind).toBe('lobby');
    expect(w.roomAt(0, 179)?.kind).toBe('lobby');
  });
});
