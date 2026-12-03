import { describe, expect, it } from 'vitest';
import { World } from './world';
import { reqStatus } from './economy';
import { BALANCE } from '../data/balance';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A 3-floor tower on tiles 0–19 (offices), with stairs; ★5 so twin towers are open. */
function tower(stars = 5): World {
  const w = World.create('Twin');
  w.funds = 50_000_000; w.stars = stars; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 0, 19));
  for (let l = 1; l <= 3; l++) { ok(w.placeRoom('office', l, 0)); ok(w.placeRoom('office', l, 12)); }
  ok(w.placeTransport('stairs', 7, 0, 1));
  return w;
}

describe('Twin towers', () => {
  it('before ★5, floor laid far away just fills in the floor', () => {
    const w = tower(4);
    ok(w.buildFloor(1, 40, 45));
    expect(w.strips.get(1)).toEqual({ x0: 0, x1: 46 });
  });

  it('from ★5, the Floor tool 6+ tiles away starts a second tower on a shared ground floor', () => {
    const w = tower();
    // rooms placed with holes between them never split a tower: the floor is filled in, as always
    expect(w.strips.get(1)).toEqual({ x0: 0, x1: 18 });
    ok(w.placeRoom('office', 3, 30));
    expect(w.strips.get(3)).toEqual({ x0: 0, x1: 36 });
    expect(w.strips.get(2)).toEqual({ x0: 0, x1: 36 });
    const v = tower();
    ok(v.buildFloor(2, 40, 45)); // floor 1 under it is built too
    expect(v.strips.get(2)).toEqual({ x0: 0, x1: 46, gap: [18, 40] });
    expect(v.strips.get(1)).toEqual({ x0: 0, x1: 46, gap: [18, 40] });
    expect(v.strips.get(0)).toEqual({ x0: 0, x1: 46 }); // the podium stays in one piece
    expect(v.hasSlab(2, 30)).toBe(false);
    expect(v.hasSlab(0, 30)).toBe(true);
    // the second tower carries on up when you build on top of it
    ok(v.placeRoom('office', 3, 40));
    expect(v.strips.get(3)).toEqual({ x0: 0, x1: 46, gap: [18, 40] });
    ok(v.placeTransport('stairs', 47, 3, 4));
    expect(v.strips.get(4)).toEqual({ x0: 47, x1: 49 }); // only tower B reaches 4F
    // a narrow hole is just filled in
    ok(v.placeRoom('office', 2, 51));
    expect(v.strips.get(2)).toEqual({ x0: 0, x1: 57, gap: [18, 40] });
    // building out into the open air narrows it; filling it in joins the towers again on that floor
    ok(v.placeRoom('office', 1, 26));
    expect(v.strips.get(1)?.gap).toEqual([18, 26]);
    ok(v.placeRoom('office', 1, 19));
    expect(v.strips.get(1)?.gap).toBeUndefined();
    expect(v.strips.get(2)?.gap).toEqual([18, 40]);
  });

  it('the open air between the towers can only be crossed on a Sky Bridge', () => {
    const w = tower();
    ok(w.buildFloor(1, 40, 45));
    ok(w.placeRoom('office', 1, 40));
    const [g0, g1] = w.strips.get(1)!.gap!;
    expect(w.checkRoom('skyBridge', 1, 5).ok).toBe(false); // not on floor
    expect(w.checkRoom('skyBridge', 0, 25).ok).toBe(false); // the ground floor has no gap
    // walking from tower A to tower B on floor 1: no way across (no stairs in tower B)
    const a = (5 + 0.5) * 2, b = (42 + 0.5) * 2;
    expect(w.graph.search(w, [{ level: 1, x: a, cost: 0 }]).costTo(1, b).cost).toBe(Infinity);
    // half a bridge isn't a way across
    ok(w.paintRooms('skyBridge', 1, g0, g1 - 3));
    expect(w.bridged(1)).toBe(false);
    expect(w.graph.search(w, [{ level: 1, x: a, cost: 0 }]).costTo(1, b).cost).toBe(Infinity);
    ok(w.paintRooms('skyBridge', 1, g1 - 2, g1 - 1));
    expect(w.bridged(1)).toBe(true);
    expect(w.hasSlab(1, (g0 + g1) >> 1)).toBe(true);
    expect(w.strips.get(1)?.gap).toEqual([g0, g1]); // still twin towers: the bridge brings its own deck
    const c = w.graph.search(w, [{ level: 1, x: a, cost: 0 }]).costTo(1, b).cost;
    expect(c).toBeCloseTo((b - a) / BALANCE.WALK_SPEED, 3);
    // nothing roofs over a Drone Port, bridges included
    expect(w.checkRoom('skyBridge', 2, 25).ok).toBe(false);
  });

  it("each tower's tenants judge the amenities they can actually reach", () => {
    const w = tower();
    ok(w.buildFloor(1, 40, 55));
    ok(w.placeRoom('office', 1, 40));
    ok(w.placeRoom('cafe', 1, 46)); // a café in tower B only
    ok(w.placeTransport('stairs', 53, 0, 1));
    for (const r of w.rooms.values()) r.status = 'occupied';
    w.afterConstruction();
    expect(w.amenityKey(1, 0)).toBe(1);
    expect(w.amenityKey(1, 40)).toBe(1.5);
    const coffee = () => [w.amenity.get(1)?.coffee ?? Infinity, w.amenity.get(1.5)?.coffee ?? Infinity];
    const [farA, nearB] = coffee();
    expect(nearB).toBeLessThan(20);
    expect(farA).toBeGreaterThan(nearB + 20); // tower A: down the stairs, along the lobby, up tower B's stairs
    const [g0, g1] = w.strips.get(1)!.gap!;
    ok(w.paintRooms('skyBridge', 1, g0, g1 - 1));
    expect(coffee()[0]).toBeLessThan(farA); // the bridge is the short way
  });

  it('keeps the gap through a save, refuses trims that would lose a tower, and undoes cleanly', () => {
    const w = tower();
    ok(w.buildFloor(2, 40, 45));
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(back.strips.get(2)).toEqual({ x0: 0, x1: 46, gap: [18, 40] });
    expect(back.strips.get(3)).toEqual({ x0: 0, x1: 18 });
    expect(w.checkResize(2, 'left', 40).ok).toBe(false);
    expect(w.checkResize(2, 'right', 18).ok).toBe(false);
    ok(w.checkResize(2, 'right', 50));
    // tower B carries on up to 3F; undo takes that floor away again, gap and all
    ok(w.placeRoom('office', 3, 40));
    expect(w.strips.get(3)).toEqual({ x0: 0, x1: 46, gap: [18, 40] });
    expect(w.undo()).toBe(true);
    expect(w.strips.get(3)).toEqual({ x0: 0, x1: 18 });
    expect(w.strips.get(2)).toEqual({ x0: 0, x1: 46, gap: [18, 40] });
  });

  it('Icon (★6) asks for twin floors joined by a bridge', () => {
    const w = tower();
    const q = { label: 'twin', twin: 2 };
    expect(reqStatus(w, q).met).toBe(false);
    ok(w.buildFloor(2, 40, 45));
    const s = reqStatus(w, q);
    expect(s.met).toBe(false);
    expect(s.text).toContain('needs a Sky Bridge');
    const [g0, g1] = w.strips.get(2)!.gap!;
    ok(w.paintRooms('skyBridge', 2, g0, g1 - 1));
    expect(reqStatus(w, q).met).toBe(true);
  });
});
