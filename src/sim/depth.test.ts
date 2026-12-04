import { describe, expect, it } from 'vitest';
import { World } from './world';
import * as depth from './depth';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A wide tower with 8 empty floors over a lobby (sandbox, so nothing is locked). */
function base(): World {
  const w = World.create('Depth');
  w.sandbox = true;
  w.funds = 5_000_000;
  ok(w.paintRooms('lobby', 0, 4, 60));
  for (let l = 1; l <= 8; l++) ok(w.buildFloor(l, 4, 60));
  return w;
}

describe('building depth: lifts', () => {
  it('a bank stands its cars front to back before it widens', () => {
    const w = base();
    ok(w.placeTransport('liftStd', 10, 0, 8));
    const tr = w.transportAt(3, 10)!;
    expect(tr.rows).toBe(3);
    expect(tr.w).toBe(2);
    ok(w.setCars(tr.id, 3));
    expect(tr.w).toBe(2); // three cars, one shaft
    expect(depth.rowsUsed(tr)).toBe(3);
    ok(w.setCars(tr.id, 6));
    expect(tr.w).toBe(4); // a 6-car bank takes 2 shafts, not 6
    expect(depth.carSlot(tr, 3)).toEqual({ col: 1, row: 0 });
    const b = w.banks.get(tr.id)!;
    expect(b.carX(2)).toBe(b.carX(0));
    expect(b.carX(3)).toBe(b.carX(0) + 4);
    expect(b.carZ(1)).toBeLessThan(b.carZ(0));
    // side by side again (wider), then back
    ok(w.setRows(tr.id, 1));
    expect(tr.w).toBe(12);
    ok(w.setRows(tr.id, 3));
    expect(tr.w).toBe(4);
    // the freed tiles are free for rooms
    ok(w.checkRoom('office', 3, 14));
  });

  it('a second lift goes in behind the first', () => {
    const w = base();
    ok(w.placeTransport('liftStd', 10, 0, 8));
    const front = w.transportAt(3, 10)!;
    const c = w.checkTransport('liftService', 10, 0, 8);
    expect(c.ok, c.reason).toBe(true);
    expect(c.note).toMatch(/behind the Lift/);
    ok(w.placeTransport('liftService', 10, 0, 8));
    const back = [...w.transports.values()].find((t) => t.kind === 'liftService')!;
    expect(back.z0).toBe(1);
    expect(front.rows).toBe(1); // the front lift can't grow back into it any more
    expect(w.transportAt(3, 10)!.id).toBe(front.id); // a tap finds the front one
    expect(w.transportsAt(3, 10).map((t) => t.id)).toEqual([front.id, back.id]);
    // more cars in the front lift now widen it
    ok(w.setCars(front.id, 2));
    expect(front.w).toBe(4);
    // a third lift fits in the back row; a fourth doesn't fit at all
    ok(w.placeTransport('liftStd', 10, 0, 8));
    const third = [...w.transports.values()].find((t) => t.kind === 'liftStd' && t.id !== front.id)!;
    expect(third.z0).toBe(2);
    expect(w.checkTransport('liftStd', 10, 0, 8).ok).toBe(false);
    // rows survive a save and reload
    const again = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(again.transports.get(back.id)!.z0).toBe(1);
    expect(again.transports.get(front.id)!.rows).toBe(1);
    expect(again.transportAt(3, 10)!.id).toBe(front.id);
  });

  it('old saves keep their banks side by side until the player changes the depth', () => {
    const w = base();
    ok(w.placeTransport('liftStd', 10, 0, 8));
    const tr = w.transportAt(3, 10)!;
    delete tr.rows; // as saved before building depth
    ok(w.setCars(tr.id, 3));
    expect(tr.w).toBe(6);
    ok(w.setRows(tr.id, 3));
    expect(tr.w).toBe(2);
  });

  it('lifts still clash with stairs, and maglevs fill the depth', () => {
    const w = base();
    ok(w.placeTransport('stairs', 30, 2, 3));
    expect(w.checkTransport('liftStd', 30, 0, 8).ok).toBe(false);
    w.stars = 5;
    ok(w.placeTransport('maglev', 40, 0, 8));
    expect(w.checkTransport('liftStd', 40, 0, 8).ok).toBe(false);
  });
});

describe('building depth: escalators in the front atrium', () => {
  it('rooms can sit behind an escalator, but lifts and stairs still clash with it', () => {
    const w = base();
    ok(w.placeTransport('escalator', 20, 1, 2));
    ok(w.placeRoom('office', 1, 20)); // right behind its foot
    ok(w.placeRoom('office', 2, 20)); // and behind its landing
    ok(w.placeRoom('bookshop', 3, 30));
    ok(w.placeTransport('escalator', 30, 3, 4)); // in front of a shop that's already there
    ok(w.placeTransport('liftStd', 44, 0, 8));
    expect(w.checkTransport('escalator', 44, 2, 3).ok).toBe(false);
    ok(w.placeRoom('office', 5, 50));
    expect(w.checkTransport('stairs', 50, 5, 6).ok).toBe(false); // stairs keep the full depth
    // escalators still stack
    ok(w.placeTransport('escalator', 20, 2, 3));
  });

  it('a tap near the moving stairs finds the escalator, above or below them the room', () => {
    const w = base();
    ok(w.placeTransport('escalator', 20, 1, 2));
    ok(w.placeRoom('office', 1, 20));
    const F = 4;
    expect(w.escalatorAt(1, 21)?.kind).toBe('escalator');
    expect(w.escalatorAt(1, 21, 1 * F + 1.4)?.kind).toBe('escalator'); // on the stairs
    expect(w.escalatorAt(1, 21, 1 * F + 3.8)).toBeUndefined(); // well above them: the office
    expect(w.transportAt(1, 21)).toBeUndefined();
    // the floor under it can't be trimmed away
    expect(w.checkResize(1, 'left', 22).ok).toBe(false);
  });
});
