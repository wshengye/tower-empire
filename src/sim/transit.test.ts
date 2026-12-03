import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, at, dayOf } from './time';
import * as waste from './waste';
import * as business from './business';
import { WASTE } from '../data/waste';
import { CARGO } from '../data/cargo';
import { DRONES } from '../data/drones';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Restaurants and shops on 1F–5F, a Drone Port on 6F, a lift to the top. */
function tower(): World {
  const w = World.create('Transit');
  w.funds = 20_000_000; w.stars = 5; w.reputation = 70; w.rng.state = 99;
  ok(w.paintRooms('lobby', 0, 0, 39));
  for (let l = 1; l <= 5; l++) {
    ok(w.placeRoom('restaurant', l, 0));
    ok(w.placeRoom('cafe', l, 12));
    ok(w.placeRoom('shop', l, 26));
  }
  ok(w.placeTransport('liftStd', 20, 0, 6, 3));
  ok(w.placeRoom('dronePort', 6, 26));
  for (const r of w.rooms.values()) if (r.kind !== 'lobby' && r.kind !== 'dronePort') r.status = 'occupied';
  w.afterConstruction();
  return w;
}

describe('Drone Port', () => {
  it('needs open sky: not under a floor, and nothing can be built over it', () => {
    const w = tower();
    expect(w.checkRoom('dronePort', 4, 26).reason).toBe('Needs open sky: nothing can be built above it');
    const over = w.checkRoom('office', 7, 26);
    expect(over.ok).toBe(false);
    expect(over.reason).toContain('needs open sky');
    expect(w.checkFloor(7, 26, 30).ok).toBe(false);
    expect(w.checkTransport('liftStd', 30, 0, 7, 1).ok).toBe(false); // a lift shaft over the pad
    // beside it is fine
    ok(w.checkRoom('office', 7, 0));
  });

  it('air taxis fly visitors straight to its floor, and take them home again', () => {
    const w = tower();
    let fares = 0;
    const income = w.income.bind(w);
    w.income = (c: string, a: number) => { if (c === 'Air taxis') fares += a; income(c, a); };
    const port = [...w.rooms.values()].find((r) => r.kind === 'dronePort')!;
    const t9 = at(dayOf(w.t) + 1, 9);
    while (w.t < t9) w.advance(1);
    let landed = 0, onPad = 0, inVenue = 0;
    const seen = new Set<number>();
    const end = w.t + DAY * 0.6;
    while (w.t < end) {
      w.advance(0.5);
      for (const p of w.persons.values()) {
        if (p.mode !== 'drone') continue;
        if (!p.pending && !seen.has(p.id)) { seen.add(p.id); landed++; }
        if (p.ag?.phase === 'platform') onPad++;
        if (p.where === 'room') inVenue++;
      }
    }
    expect(landed).toBeGreaterThan(5);
    expect(inVenue).toBeGreaterThan(0);
    expect(onPad).toBeGreaterThan(0); // waited on the pad to fly home
    expect(fares).toBeGreaterThan(landed * DRONES.FARE); // fares both ways
    expect(w.pads.get(port.id)!.queue.length).toBeLessThanOrEqual(DRONES.QUEUE_MAX);
  });
});

describe('Cargo Hub', () => {
  it('makes every Bin Store hold twice as much', () => {
    const w = World.create('Cargo');
    w.funds = 5_000_000; w.stars = 5;
    ok(w.paintRooms('lobby', 0, 0, 30));
    ok(w.placeRoom('binStore', 0, 32));
    expect(waste.storeBags(w)).toBe(WASTE.BIN_STORE_BAGS);
    ok(w.placeRoom('cargoHub', -1, 0));
    expect(w.cargoHub).toBe(true);
    expect(waste.storeBags(w)).toBe(WASTE.BIN_STORE_BAGS * CARGO.BIN_MUL);
    expect(w.checkRoom('cargoHub', 2, 0).ok).toBe(false); // basement only
  });

  it('cuts the stock cost of businesses you run', () => {
    const stockFor = (hub: boolean) => {
      const w = World.create('Stock');
      w.funds = 5_000_000; w.stars = 5; w.rng.state = 5;
      ok(w.paintRooms('lobby', 0, 0, 30));
      ok(w.placeRoom('cafe', 1, 0));
      const cafe = [...w.rooms.values()].find((r) => r.kind === 'cafe')!;
      cafe.mode = 'run';
      w.cargoHub = hub;
      for (let i = 0; i < 200; i++) { cafe.serveTokens = 1; business.serveCustomer(w, cafe); }
      return cafe.biz!.stock;
    };
    const plain = stockFor(false), tubed = stockFor(true);
    expect(plain).toBeGreaterThan(0);
    expect(tubed).toBeCloseTo(plain * (1 - CARGO.STOCK_DISCOUNT), 6);
  });
});
