import { describe, expect, it } from 'vitest';
import { ROOMS } from '../data/rooms';
import { World } from './world';
import { BALANCE } from '../data/balance';
import { DAY, at } from './time';
import { RouteGraph } from './routing';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
/** advance() moves at most 2 s per call, so loop it. */
function run(w: World, seconds: number) { for (let t = 0; t < seconds; t += 2) w.advance(2); }

/** Build a small, sensible starter tower used by several tests. */
function starterTower(): World {
  const w = World.create('Test');
  w.rng.state = 12345;
  ok(w.paintRooms('lobby', 0, 10, 40));
  for (let l = 1; l <= 6; l++) {
    ok(w.placeRoom('office', l, 12));
    ok(w.placeRoom('office', l, 18));
    ok(w.buildFloor(l, 24, 27));
    ok(w.placeRoom('apartment', l, 28));
  }
  ok(w.placeRoom('cafe', 1, 36));
  const lift = w.placeTransport('liftStd', 24, 0, 6, 2);
  expect(lift.ok, lift.reason).toBe(true);
  ok(w.buildFloor(1, 10, 11));
  ok(w.placeTransport('stairs', 10, 0, 1));
  return w;
}

describe('construction rules', () => {
  it('builds missing support for you, and prices it in', () => {
    const w = World.create('T');
    expect(w.checkRoom('office', 1, 10).floorCost).toBe(12 * BALANCE.SLAB_COST); // 1F and the ground under it
    w.paintRooms('lobby', 0, 10, 20);
    expect(w.checkRoom('office', 1, 10).floorCost).toBe(6 * BALANCE.SLAB_COST); // just its own floor
    expect(w.checkRoom('office', 1, 18).floorCost).toBe(9 * BALANCE.SLAB_COST); // overhangs: 3 more ground tiles
    expect(w.checkRoom('office', 0, 10).ok).toBe(false); // ground floor is lobby
    w.sandbox = false;
    expect(w.checkRoom('carPark', -1, 10).ok).toBe(false); // locked at level 1
    expect(w.checkRoom('carPark', -1, 10).reason).toMatch(/level 6/);
  });

  it('stacks stairs and escalators floor after floor', () => {
    const w = World.create('T');
    w.funds = 10_000_000; w.stars = 2;
    ok(w.paintRooms('lobby', 0, 10, 30));
    for (let l = 1; l <= 4; l++) ok(w.buildFloor(l, 10, 30));
    // one stairwell: 0→1, 1→2, 2→3 at the same spot
    ok(w.placeTransport('stairs', 12, 0, 1));
    ok(w.placeTransport('stairs', 12, 1, 2));
    ok(w.placeTransport('stairs', 12, 2, 3));
    // two flights can't start from the same floor at the same spot
    expect(w.checkTransport('stairs', 12, 1, 2).ok).toBe(false);
    // escalators stack too, and can sit on a stair landing
    ok(w.placeTransport('escalator', 20, 0, 1));
    ok(w.placeTransport('escalator', 20, 1, 2));
    // nothing can be built on the top landing (floor 3), but the floor above it is free
    expect(w.checkRoom('office', 3, 10).ok).toBe(false);
    ok(w.checkRoom('office', 4, 10));
    // removing the middle flight keeps the others (and their landings) in place
    const mid = w.transportAt(1, 12)!;
    expect(mid.bottom).toBe(1);
    expect(w.demolishTransport(mid.id)).toBe(true);
    expect(w.transportAt(0, 12)?.bottom).toBe(0);
    expect(w.transportAt(1, 12)?.top).toBe(1); // landing of the 0→1 flight
    expect(w.transportAt(2, 12)?.bottom).toBe(2);
    ok(w.placeTransport('stairs', 12, 1, 2)); // and it can go back
    // people can walk up the whole stairwell: a room on floor 3 is reachable with stairs alone
    ok(w.placeRoom('office', 3, 16));
    expect([...w.rooms.values()].find((r) => r.kind === 'office')!.noAccess).toBe(false);
    // lifts still can't share space with stairs
    expect(w.checkTransport('liftStd', 12, 0, 4).ok).toBe(false);
    // stacked flights survive a save and reload
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(back.transportAt(1, 12)?.bottom).toBe(1);
    expect(back.transportAt(3, 12)?.top).toBe(3);
  });

  it('blocks rooms on lift tiles and vice versa', () => {
    const w = World.create('T');
    w.paintRooms('lobby', 0, 0, 30);
    w.placeRoom('office', 1, 0);
    w.placeRoom('office', 1, 6);
    expect(w.checkTransport('liftStd', 2, 0, 1).ok).toBe(false);
    expect(w.checkTransport('liftStd', 12, 0, 1).floorCost).toBe(2 * BALANCE.SLAB_COST); // 1F floored for the shaft
    w.buildFloor(1, 12, 20);
    expect(w.checkTransport('liftStd', 12, 0, 1).floorCost).toBe(0);
  });
});

describe('routing', () => {
  it('finds a lift route between floors', () => {
    const w = starterTower();
    const g = new RouteGraph();
    g.build(w);
    const tree = g.search(w, [{ level: 0, x: 0, cost: 0 }]);
    const res = tree.pathTo(5, 30);
    expect(res).not.toBeNull();
    expect(res!.legs.some((l) => l.t === 'lift')).toBe(true);
  });

  it('marks rooms with no route as no-access', () => {
    const w = World.create('T');
    w.paintRooms('lobby', 0, 0, 20);
    w.placeRoom('office', 1, 0);
    expect(w.rooms.get([...w.rooms.keys()].pop()!)!.noAccess).toBe(true);
    w.placeTransport('stairs', 8, 0, 1);
    w.buildFloor(1, 6, 12);
    w.placeTransport('stairs', 8, 0, 1);
    const office = [...w.rooms.values()].find((r) => r.kind === 'office')!;
    expect(office.noAccess).toBe(false);
  });
});

describe('a full simulated day', () => {
  it('leases rooms, moves people by lift and earns money', () => {
    const w = starterTower();
    // run 3 in-game days at 0.1s steps
    const end = w.t + 3 * DAY;
    let maxActive = 0, sawRider = false;
    while (w.t < end) {
      w.advance(0.1);
      maxActive = Math.max(maxActive, w.active.size);
      for (const b of w.banks.values()) if (b.cars.some((c) => c.riders.length)) sawRider = true;
    }
    const occupied = [...w.rooms.values()].filter((r) => r.kind === 'office' && r.status === 'occupied').length;
    expect(occupied).toBeGreaterThan(3);
    expect(w.population).toBeGreaterThan(20);
    expect(sawRider).toBe(true);
    expect(maxActive).toBeGreaterThan(5);
    expect(w.stats.length).toBeGreaterThanOrEqual(3);
    expect(w.stats[w.stats.length - 1].income).toBeGreaterThan(0);
    // nobody should be stuck waiting for hours
    for (const b of w.banks.values()) expect(b.waitEMA).toBeLessThan(120);
  });
});

describe('saving', () => {
  it('round-trips through JSON', () => {
    const w = starterTower();
    const end = w.t + DAY;
    while (w.t < end) w.advance(0.1);
    const data = JSON.parse(JSON.stringify(w.toSave()));
    const w2 = World.fromSave(data);
    expect(w2.rooms.size).toBe(w.rooms.size);
    expect(w2.transports.size).toBe(w.transports.size);
    expect(w2.population).toBe(w.population);
    expect(Math.round(w2.funds)).toBe(Math.round(w.funds));
    // and keeps running
    const end2 = w2.t + DAY / 2;
    while (w2.t < end2) w2.advance(0.1);
    expect(w2.t).toBeGreaterThan(at(1, 0));
  });
});

describe('moving and opening rooms', () => {
  it('moves only empty rooms, charges a fee, and can be undone', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 40));
    ok(w.placeRoom('office', 1, 0));
    const r = [...w.rooms.values()].find((x) => x.kind === 'office')!;
    const funds = w.funds;
    const far = w.checkMove(r.id, 1, 20); // the gap gets floored for you
    expect(far.ok).toBe(true);
    expect(far.floorCost).toBe(20 * BALANCE.SLAB_COST);
    ok(w.moveRoom(r.id, 1, 6));
    expect(r.x).toBe(6);
    expect(w.roomAt(1, 0)).toBeUndefined(); // old spot is now bare floor
    expect(w.hasSlab(1, 0)).toBe(true);
    expect(w.roomAt(1, 8)?.id).toBe(r.id);
    expect(funds - w.funds).toBe(w.moveCost(r) + 6 * BALANCE.SLAB_COST); // fee + 6 new floor tiles
    ok(w.checkMove(r.id, 1, 3)); // may overlap its own old spot
    expect(w.undo()).toBe(true);
    expect(r.x).toBe(0);
    expect(w.hasSlab(1, 8)).toBe(false); // the floor it built went too
    expect(w.funds).toBe(funds);
    r.status = 'occupied';
    expect(w.checkMove(r.id, 1, 20).ok).toBe(false);
  });

  it('closed rooms never lease until reopened', () => {
    const w = World.create('T');
    w.rng.state = 7;
    w.openOnBuild = false;
    ok(w.paintRooms('lobby', 0, 0, 40));
    ok(w.placeRoom('office', 1, 0));
    ok(w.buildFloor(1, 6, 9));
    ok(w.placeTransport('stairs', 8, 0, 1));
    const r = [...w.rooms.values()].find((x) => x.kind === 'office')!;
    expect(r.closed).toBe(true);
    run(w, DAY * 2);
    expect(r.status).toBe('vacant');
    ok({ ok: w.setRoomOpen(r.id, true) });
    run(w, DAY * 2);
    expect(r.status).toBe('occupied');
    expect(w.setRoomOpen(r.id, false)).toBe(false); // can't close a leased room
  });
});

describe('resizing floors', () => {
  it('extends lobbies and floors from their ends and trims empty tiles', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 10, 19));
    ok(w.resizeStrip(0, 'right', 25)); // lobby grows by 5 lobby tiles
    expect(w.strips.get(0)).toEqual({ x0: 10, x1: 25 });
    expect(w.roomAt(0, 24)?.kind).toBe('lobby');
    ok(w.placeRoom('office', 1, 10));
    ok(w.resizeStrip(1, 'right', 20)); // bare floor beside the office
    expect(w.roomAt(1, 18)).toBeUndefined();
    expect(w.checkResize(1, 'left', 12).ok).toBe(false); // office in the way
    expect(w.checkResize(0, 'right', 15).ok).toBe(false); // floor above rests on it
    const before = w.funds;
    ok(w.resizeStrip(1, 'right', 17)); // trim 3 empty tiles for a refund
    expect(w.funds).toBeGreaterThan(before);
    expect(w.strips.get(1)).toEqual({ x0: 10, x1: 17 });
    expect(w.checkResize(1, 'right', 30).ok).toBe(true); // ground floor goes in underneath past x=25
  });
});

describe('floors are built for you', () => {
  it('a room up high builds every missing floor beneath it, and charges for it', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 20));
    const funds = w.funds;
    const c = w.checkRoom('office', 5, 30);
    expect(c.ok).toBe(true);
    // 1F–5F under the office, plus the ground floor bridging from x=21 to x=36
    const tiles = (36 - 30) * 5 + (36 - 21);
    expect(c.floorCost).toBe(tiles * BALANCE.SLAB_COST);
    ok(w.placeRoom('office', 5, 30));
    expect(funds - w.funds).toBe(ROOMS.office.cost + c.floorCost!);
    for (let l = 0; l <= 5; l++) for (let x = 30; x < 36; x++) expect(w.hasSlab(l, x), `${l}:${x}`).toBe(true);
    expect(w.strips.get(0)).toEqual({ x0: 0, x1: 36 }); // still one continuous floor
    // undo takes the room and the floors away, money back
    expect(w.undo()).toBe(true);
    expect(w.funds).toBe(funds);
    expect(w.strips.has(5)).toBe(false);
    expect(w.strips.get(0)).toEqual({ x0: 0, x1: 21 });
  });

  it('deep basements dig the levels above them; lifts get floor on every level', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 30));
    w.stars = 2;
    const c = w.checkRoom('carPark', -3, 0);
    expect(c.ok).toBe(true);
    expect(c.floorCost).toBe(3 * 10 * BALANCE.DIG_COST);
    ok(w.placeRoom('carPark', -3, 0));
    expect(w.hasSlab(-1, 5) && w.hasSlab(-2, 5)).toBe(true);
    const t = w.checkTransport('liftStd', 10, -3, 6);
    expect(t.ok).toBe(true);
    ok(w.placeTransport('liftStd', 10, -3, 6));
    for (let l = -3; l <= 6; l++) expect(w.hasSlab(l, 11), `level ${l}`).toBe(true);
    // the lift's refund never includes the floors
    expect(w.transports.values().next().value!.builtCost).toBe(w.transportCost('liftStd', -3, 6, 1));
  });

  it('painting a lobby across a gap floors the gap', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 10));
    const c = w.checkPaint('lobby', 0, 20, 25);
    expect(c.ok).toBe(true);
    expect(c.tiles.length).toBe(6);
    expect(c.floorCost).toBe(15 * BALANCE.SLAB_COST);
    ok(w.paintRooms('lobby', 0, 20, 25));
    expect(w.strips.get(0)).toEqual({ x0: 0, x1: 26 });
    expect(w.roomAt(0, 15)).toBeUndefined(); // the gap is bare floor
  });

  it('the floor tool builds the floors underneath too', () => {
    const w = World.create('T');
    ok(w.paintRooms('lobby', 0, 0, 10));
    const c = w.checkFloor(3, 0, 9);
    expect(c.ok).toBe(true);
    expect(c.cost).toBe(30 * BALANCE.SLAB_COST);
    expect(c.floorCost).toBe(20 * BALANCE.SLAB_COST);
    ok(w.buildFloor(3, 0, 9));
    expect(w.hasSlab(1, 9) && w.hasSlab(2, 9) && w.hasSlab(3, 9)).toBe(true);
  });
});
