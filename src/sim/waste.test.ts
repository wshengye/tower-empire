import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, at, dayOf } from './time';
import * as waste from './waste';
import * as economy from './economy';
import { catchUp } from './offline';
import { WASTE } from '../data/waste';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A lobby and a few floors: studios on 1F–4F, an office on 5F, a café on 6F. Nobody lives there yet. */
function tower(): World {
  const w = World.create('Waste');
  w.funds = 5_000_000; w.rng.state = 5;
  ok(w.paintRooms('lobby', 0, 10, 30));
  for (let l = 1; l <= 4; l++) ok(w.placeRoom('aptStudio', l, 10));
  ok(w.placeRoom('office', 5, 10));
  ok(w.placeRoom('cafe', 6, 10));
  ok(w.placeTransport('liftStd', 22, 0, 6, 1));
  w.afterConstruction();
  return w;
}
const room = (w: World, level: number) => w.roomAt(level, 10)!;
const rubbishPart = (w: World, level: number) => economy.computeSat(w, room(w, level)).parts.find((p) => p.label === WASTE.OVERFLOW_LABEL);

describe('rubbish', () => {
  it('homes, offices and busy venues make rubbish', () => {
    const w = tower();
    expect(waste.production(w)).toBe(0); // empty tower
    for (let l = 1; l <= 4; l++) { const r = room(w, l); r.status = 'occupied'; r.occupants = [1000 + l, 2000 + l]; }
    const off = room(w, 5); off.status = 'occupied'; off.occupants = [1, 2, 3, 4, 5, 6];
    room(w, 6).customersYesterday = 50;
    expect(waste.bagsPerDay(w, room(w, 1))).toBeCloseTo(2 * WASTE.PER_RESIDENT, 6);
    expect(waste.bagsPerDay(w, off)).toBeCloseTo(6 * WASTE.PER_WORKER, 6);
    expect(waste.bagsPerDay(w, room(w, 6))).toBeCloseTo(50 * WASTE.PER_CUSTOMER.food!, 6);
    expect(waste.production(w)).toBeCloseTo(8 * WASTE.PER_RESIDENT + 6 * WASTE.PER_WORKER + 50 * WASTE.PER_CUSTOMER.food!, 6);
  });

  it('the truck comes at 6:00, takes everything and the city bills per bag', () => {
    const w = World.create('Truck');
    while (w.t < at(1, WASTE.TRUCK_HOUR - 0.5)) w.advance(1);
    expect(w.waste.truck.phase).toBe('none');
    w.waste.pile = 50;
    const seen = new Set<string>();
    while (w.t < at(1, WASTE.TRUCK_HOUR + 1.5)) { w.advance(0.5); seen.add(w.waste.truck.phase); }
    expect([...seen]).toEqual(expect.arrayContaining(['in', 'load', 'out', 'none']));
    expect(w.waste.pile).toBe(0);
    expect(w.waste.lastLoad).toBe(50);
    expect(w.waste.lastPickup).toBe(1);
    expect(w.ledger.expenses['Rubbish collection']).toBeCloseTo(50 * WASTE.PER_BAG, 6);
    // and not again the same day
    while (w.t < at(1, 20)) { w.advance(2); expect(w.waste.truck.phase).toBe('none'); }
  });

  it('an empty tower gets no truck', () => {
    const w = World.create('Empty');
    while (w.t < at(1, WASTE.TRUCK_HOUR + 1)) { w.advance(1); expect(w.waste.truck.phase).toBe('none'); }
    expect(w.waste.lastPickup).toBe(1);
  });

  it('rubbish piling up past the bins makes people grumble; a Bin Store fixes it straight away', () => {
    const w = tower();
    const off = room(w, 5); off.status = 'occupied'; off.occupants = [1, 2, 3, 4, 5, 6];
    expect(rubbishPart(w, 5)).toBeUndefined();
    w.waste.pile = WASTE.KERB_BAGS + 40; // the kerbside bins are long full
    expect(waste.overflow(w)).toBeCloseTo(40, 6);
    expect(rubbishPart(w, 5)?.value).toBe(-WASTE.OVERFLOW_SAT);
    expect(economy.computeSat(w, room(w, 6)).parts.some((p) => p.label === WASTE.OVERFLOW_LABEL)).toBe(true);
    // a small spill costs less
    w.waste.pile = WASTE.KERB_BAGS + 5; w.waste.rate = 40;
    expect(rubbishPart(w, 5)?.value).toBe(-Math.round(WASTE.OVERFLOW_SAT * (5 / (40 * WASTE.FULL_PENALTY_SHARE))));
    // a Bin Store on the ground floor: room for it all
    w.waste.pile = WASTE.KERB_BAGS + 40;
    ok(w.placeRoom('binStore', 0, 40));
    expect(waste.capacity(w)).toBe(WASTE.KERB_BAGS + WASTE.BIN_STORE_BAGS);
    expect(rubbishPart(w, 5)).toBeUndefined();
    // last night's overflow counts until the truck comes again, judged against today's bins
    w.waste.pile = 0; w.waste.lastLoad = WASTE.KERB_BAGS + WASTE.BIN_STORE_BAGS + 30;
    expect(rubbishPart(w, 5)?.value).toBeLessThan(0);
  });

  it('a Bin Store goes on the ground floor or in a basement, where the truck can reach it', () => {
    const w = tower();
    const up = w.checkRoom('binStore', 1, 24);
    expect(up.ok).toBe(false);
    expect(up.reason).toMatch(/truck/);
    ok(w.checkRoom('binStore', 0, 40));
    w.stars = 3;
    ok(w.checkRoom('binStore', -1, 12));
  });

  it('old towers get a few days before rubbish bites; saves keep the pile', () => {
    const w = tower();
    const off = room(w, 5); off.status = 'occupied'; off.occupants = [1, 2, 3];
    w.waste.pile = 70; w.waste.lastLoad = 64;
    const again = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(again.waste.pile).toBe(70);
    expect(again.waste.lastLoad).toBe(64);
    expect(waste.inGrace(again)).toBe(false);
    const save = JSON.parse(JSON.stringify(w.toSave()));
    delete save.waste; // a save from before rubbish
    const old = World.fromSave(save);
    expect(waste.inGrace(old)).toBe(true);
    old.waste.pile = 70;
    expect(rubbishPart(old, 5)).toBeUndefined();
    old.t += WASTE.GRACE_DAYS * DAY + 1;
    expect(rubbishPart(old, 5)?.value).toBeLessThan(0);
    // its truck doesn't come straight away on load
    expect(old.waste.lastPickup).toBeGreaterThanOrEqual(dayOf(save.t) - 1);
  });

  it('while away, the truck came every morning and was paid for', () => {
    const quiet = tower(), busy = tower();
    room(busy, 6).customersYesterday = 100; // 8 bags a day
    const a = catchUp(quiet, 3600 * 24, 5)!, b = catchUp(busy, 3600 * 24, 5)!;
    expect(b.days).toBe(5);
    expect(b.expenses - a.expenses).toBeCloseTo(100 * WASTE.PER_CUSTOMER.food! * 5 * WASTE.PER_BAG, 6);
    expect(busy.waste.lastLoad).toBeCloseTo(8, 6);
    expect(busy.waste.pile).toBeGreaterThanOrEqual(0);
    expect(busy.waste.pile).toBeLessThanOrEqual(8);
  });
});
