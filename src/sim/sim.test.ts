import { describe, expect, it } from 'vitest';
import { World } from './world';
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
  it('requires support and continuity', () => {
    const w = World.create('T');
    expect(w.checkRoom('office', 1, 10).ok).toBe(false); // nothing below
    w.paintRooms('lobby', 0, 10, 20);
    ok(w.checkRoom('office', 1, 10));
    expect(w.checkRoom('office', 1, 18).ok).toBe(false); // overhangs past the lobby
    expect(w.checkRoom('office', 0, 10).ok).toBe(false); // ground floor is lobby
    expect(w.checkRoom('carPark', -1, 10).ok).toBe(false); // locked at ★1
  });

  it('blocks rooms on lift tiles and vice versa', () => {
    const w = World.create('T');
    w.paintRooms('lobby', 0, 0, 30);
    w.placeRoom('office', 1, 0);
    w.placeRoom('office', 1, 6);
    expect(w.checkTransport('liftStd', 2, 0, 1).ok).toBe(false);
    expect(w.checkTransport('liftStd', 12, 0, 1).ok).toBe(false); // no floor at 1F there
    w.buildFloor(1, 12, 20);
    ok(w.checkTransport('liftStd', 12, 0, 1));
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
    expect(w.checkMove(r.id, 1, 20).ok).toBe(false); // floors must stay continuous
    ok(w.moveRoom(r.id, 1, 6));
    expect(r.x).toBe(6);
    expect(w.roomAt(1, 0)).toBeUndefined(); // old spot is now bare floor
    expect(w.hasSlab(1, 0)).toBe(true);
    expect(w.roomAt(1, 8)?.id).toBe(r.id);
    expect(funds - w.funds).toBe(w.moveCost(r) + 6 * 1000); // fee + 6 new floor tiles
    ok(w.checkMove(r.id, 1, 3)); // may overlap its own old spot
    expect(w.undo()).toBe(true);
    expect(r.x).toBe(0);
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
    expect(w.checkResize(1, 'right', 30).ok).toBe(false); // nothing underneath past x=25
  });
});
