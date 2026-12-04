import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BALANCE, LAND, MAX_FLOORS_BY_STAR } from '../data/balance';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

describe('buying land', () => {
  it('widens the lot on either side; each plot costs more than the last, up to the limit', () => {
    const w = World.create('Land');
    w.sandbox = false; w.funds = 5_000_000;
    expect(w.lot).toEqual({ x0: 0, x1: BALANCE.LOT_TILES });
    expect(w.checkRoom('lobby', 0, -5).reason).toMatch(/Outside your land/);
    const first = w.plotCost('left')!;
    expect(first).toBe(LAND.FIRST_PLOT_COST);
    const funds = w.funds;
    ok(w.buyPlot('left'));
    expect(w.funds).toBe(funds - first);
    expect(w.lot.x0).toBe(-LAND.PLOT_TILES);
    // the price climbs with every plot owned, on either side
    expect(w.plotCost('right')!).toBeGreaterThan(first);
    expect(w.plotCost('left')).toBe(w.plotCost('right'));
    ok(w.buyPlot('right'));
    expect(w.lot.x1).toBe(BALANCE.LOT_TILES + LAND.PLOT_TILES);
    for (let i = 1; i < LAND.MAX_PLOTS; i++) ok(w.buyPlot('left'));
    expect(w.plotCost('left')).toBeNull();
    expect(w.buyPlot('left').ok).toBe(false);
    expect(w.plotsBought('left')).toBe(LAND.MAX_PLOTS);
  });

  it('you can build on land bought to the left, and it survives a save and load', () => {
    const w = World.create('Land');
    w.funds = 5_000_000;
    expect(w.buyPlot('right').ok).toBe(true);
    ok(w.buyPlot('left'));
    // a lobby across the old edge and into the new plot, a street plaza beside the tower on the new land
    ok(w.paintRooms('lobby', 0, -10, 40));
    ok(w.placeRoom('officeSmall', 1, -8));
    ok(w.placeRoom('pocketPark', 0, 82));
    ok(w.placeTransport('stairs', -2, 0, 1));
    w.afterConstruction();
    const office = w.roomAt(1, -8)!;
    expect(office.kind).toBe('officeSmall');
    office.status = 'occupied'; office.tenant = 'startup';
    people.createOccupants(w, office);
    for (let t = 0; t < 720; t += 2) w.advance(2);
    expect(office.occupants.length).toBeGreaterThan(0);
    const back = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(back.lot).toEqual(w.lot);
    expect(back.roomAt(1, -8)?.id).toBe(office.id);
    expect(back.roomAt(0, 84)?.kind).toBe('pocketPark');
    expect(back.transportAt(0, -2)?.kind).toBe('stairs');
    // old saves (no land field) keep the 80-tile lot
    const old = w.toSave(); delete old.lot;
    expect(World.fromSave(JSON.parse(JSON.stringify(old))).lot).toEqual({ x0: 0, x1: BALANCE.LOT_TILES });
  });
});

describe('the roof deck', () => {
  it('a tower built up to its floor limit can still put rooftop rooms (and a lift) on its roof', () => {
    const w = World.create('Roof');
    w.sandbox = false; w.stars = 2; w.level = 9; w.funds = 50_000_000;
    const top = MAX_FLOORS_BY_STAR[2] - 1; // floor 39: the 40th floor
    ok(w.paintRooms('lobby', 0, 0, 20));
    ok(w.buildFloor(top, 0, 20));
    expect(w.floorsAbove).toBe(top + 1);
    // the roof is one level over the limit: rooftop rooms only
    expect(w.checkRoom('officeSmall', top + 1, 0).reason).toMatch(/Max 40 floors.*rooftop rooms can still go on the roof/);
    ok(w.checkRoom('terraceCafe', top + 1, 0));
    ok(w.placeRoom('terraceCafe', top + 1, 0));
    ok(w.placeTransport('liftStd', 16, top - 10, top + 1, 1));
    expect(w.buildFloor(top + 1, 8, 12).ok).toBe(false);
    expect(w.checkRoom('terraceCafe', top + 2, 8).ok).toBe(false);
  });
});
