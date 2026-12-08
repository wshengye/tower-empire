import { describe, expect, it } from 'vitest';
import { World } from './world';
import { RACING, RACES_PER_SEASON, STATS } from '../data/racing';
import { at, dayOf } from './time';
import { Rng } from './rng';
import * as racing from './racing';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** ★3 (sandbox off), a lobby from 10 to 49, and optionally a Stable Block on the street beside it. */
function tower(stable = true): World {
  const w = World.create('R');
  w.sandbox = false; w.stars = 3; w.level = 13; w.funds = 5_000_000; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 10, 49));
  if (stable) ok(w.placeRoom('stableBlock', 0, 52));
  return w;
}
/** Jump the clock to a day and hour and let racing catch up (as the game's hourly tick would). */
const goTo = (w: World, day: number, hour: number) => { w.t = at(day, hour); racing.hourly(w); };
/** Open the stable and buy the first horse at the auction. */
function withHorse(w: World): racing.Horse {
  goTo(w, 0, 8);
  expect(racing.buy(w, 0)).toBeNull();
  return w.racing.horses[0];
}

describe('the stable and the auction', () => {
  it('opens at ★3: a Division 5 table of 10 stables, and horses at the auction', () => {
    const early = tower();
    early.stars = 2;
    goTo(early, 0, 8);
    expect(early.racing.started).toBe(false);
    const w = tower();
    goTo(w, 0, 8);
    expect(w.racing.started).toBe(true);
    expect(w.racing.division).toBe(5);
    expect(w.racing.table).toHaveLength(RACING.DIVISION.STABLES);
    expect(w.racing.lots).toHaveLength(RACING.AUCTION.LOTS);
    for (const l of w.racing.lots) {
      for (const k of STATS) {
        const h = l.horse;
        expect(h.cap[k]).toBeGreaterThanOrEqual(h.stats[k]);
        expect(h.scout[k][0]).toBeLessThanOrEqual(h.scout[k][1]);
      }
      expect(l.price).toBeGreaterThan(5_000);
    }
    // new horses every few days
    const first = w.racing.lots.map((l) => l.horse.name).join();
    goTo(w, RACING.AUCTION.EVERY_DAYS, 8);
    expect(w.racing.lots.map((l) => l.horse.name).join()).not.toBe(first);
  });

  it('buying needs a Stable Block and a free stall, and costs the price; selling gets some back', () => {
    const none = tower(false);
    goTo(none, 0, 8);
    expect(racing.cannotBuy(none, 0)).toMatch(/Stable Block/);
    const w = tower();
    goTo(w, 0, 8);
    const price = w.racing.lots[0].price, funds = w.funds;
    expect(racing.buy(w, 0)).toBeNull();
    expect(w.funds).toBe(funds - price);
    expect(w.racing.horses).toHaveLength(1);
    expect(racing.cannotBuy(w, 0)).toMatch(/one horse/);
    const h = w.racing.horses[0];
    const back = racing.sellPrice(w, h);
    expect(back).toBeLessThan(price * 1.3);
    expect(racing.sell(w, h.id)).toBeNull();
    expect(w.racing.horses).toHaveLength(0);
    expect(w.funds).toBe(funds - price + back);
  });
});

describe('training', () => {
  it('builds stats towards the hidden ceiling; hard work tires, rest recovers', () => {
    const w = tower();
    const h = withHorse(w);
    h.injuredUntil = undefined;
    const speed = h.stats.speed;
    racing.setPlan(w, h.id, ['gallops', 'rest', 'gallops', 'rest', 'gallops', 'rest', 'rest']);
    for (let d = 1; d <= 14; d++) { goTo(w, d, 1); h.injuredUntil = undefined; }
    expect(h.stats.speed).toBeGreaterThan(speed);
    for (const k of STATS) expect(h.stats[k]).toBeLessThanOrEqual(h.cap[k]);
    racing.setPlan(w, h.id, Array(7).fill('gallops'));
    h.tired = 10;
    for (let d = 15; d <= 18; d++) { goTo(w, d, 1); h.injuredUntil = undefined; }
    expect(h.tired).toBeGreaterThan(50);
    racing.setPlan(w, h.id, Array(7).fill('rest'));
    const t = h.tired;
    goTo(w, 19, 1);
    expect(h.tired).toBeLessThan(t);
    // the stable's bills: care and the trainer's wage
    expect(w.ledger.expenses['Racing']).toBeGreaterThan(0);
  });

  it('a tired horse on hard work gets hurt; a fresh one hardly ever', () => {
    let freshHurts = 0, tiredHurts = 0;
    for (let k = 0; k < 6; k++) {
      for (const tired of [0, 100]) {
        const w = tower();
        w.rng.state = 1000 + k;
        w.season.seed = 77 + k;
        const h = withHorse(w);
        racing.setPlan(w, h.id, Array(7).fill('gallops'));
        let hurts = 0;
        for (let d = 1; d <= 40; d++) {
          h.tired = tired; h.injuredUntil = undefined;
          goTo(w, d, 1);
          if (h.injuredUntil !== undefined && h.injuredUntil > d) hurts++;
        }
        if (tired) tiredHurts += hurts; else freshHurts += hurts;
      }
    }
    expect(freshHurts).toBe(0);
    expect(tiredHurts).toBeGreaterThan(5);
  });
});

describe('racing', () => {
  it('a race runs at 3pm on race day: points for every runner, prize money and the fee for you', () => {
    const w = tower();
    const h = withHorse(w);
    const card = racing.nextCard(w)!;
    expect(card.n).toBe(1);
    expect(card.day).toBe(racing.raceDay(card.season, 1));
    expect(racing.enter(w, h.id, 'stalk')).toBeNull();
    const funds = w.funds;
    const spread = h.scout.speed[1] - h.scout.speed[0];
    goTo(w, card.day, 14);
    expect(w.racing.results).toHaveLength(0);
    goTo(w, card.day, RACING.RACES.HOUR);
    expect(w.racing.results).toHaveLength(1);
    const res = w.racing.results[0];
    expect(res.runners).toHaveLength(RACING.RACES.RUNNERS);
    expect(res.you).toBeDefined();
    const points = w.racing.table.reduce((t, r) => t + r.points, 0);
    expect(points).toBe(RACING.POINTS.reduce((t, p) => t + p, 0));
    expect(h.runs).toBe(1);
    expect(h.form).toHaveLength(1);
    // the fee, the prize (if placed) and the day's bills
    const prize = Math.round(racing.purse(w) * (RACING.PRIZE_SHARE[res.you!.place - 1] ?? 0));
    expect(res.you!.prize).toBe(prize);
    expect(w.funds).toBeLessThanOrEqual(funds - racing.entryFee(w) + prize);
    // the scout's range narrows as it races
    expect(h.scout.speed[1] - h.scout.speed[0]).toBeLessThanOrEqual(spread);
    // it doesn't run twice, and the next card is race 2
    goTo(w, card.day, RACING.RACES.HOUR + 1);
    expect(w.racing.results).toHaveLength(1);
    expect(racing.nextCard(w)!.n).toBe(2);
    expect(racing.entryFor(w)).toBeUndefined();
  });

  it('the same race always runs the same way', () => {
    const a = tower(), b = tower();
    for (const w of [a, b]) { w.season.seed = 99; const h = withHorse(w); racing.enter(w, h.id, 'late'); goTo(w, racing.nextCard(w)!.day, RACING.RACES.HOUR); }
    expect(a.racing.results[0].runners.map((r) => r.name)).toEqual(b.racing.results[0].runners.map((r) => r.name));
  });

  it('without a runner the race still goes ahead, and the season ends with a final table', () => {
    const w = tower();
    goTo(w, 0, 8);
    for (let n = 1; n <= RACES_PER_SEASON; n++) goTo(w, racing.raceDay(0, n), RACING.RACES.HOUR);
    expect(w.racing.results).toHaveLength(RACES_PER_SEASON);
    expect(w.racing.table.find((r) => r.stable === -1)!.points).toBe(0);
    goTo(w, 31, 1); // the next season
    expect(w.racing.season).toBe(1);
    expect(w.racing.table.every((r) => r.points === 0)).toBe(true);
    expect(w.racing.lastSeason?.season).toBe(0);
  });

  it('the best horse wins often, not always', () => {
    const rng = new Rng(7);
    const runner = (i: number, stat: number) => ({ stable: i, name: `H${i}`, silks: ['#000', '#fff'] as [string, string], tactic: 'stalk' as const, stats: { speed: stat, stamina: stat, nerve: stat }, dist: 'mile' as const, ground: 'any' as const, fitness: 80, tired: 20, raceDay: 0 });
    let wins = 0;
    for (let k = 0; k < 600; k++) {
      const field = Array.from({ length: 7 }, (_, i) => runner(i, 42));
      field.push(runner(9, 52));
      if (racing.simulate(rng, field, 'mile', 'good')[0].stable === 9) wins++;
    }
    expect(wins / 600).toBeGreaterThan(0.25);
    expect(wins / 600).toBeLessThan(0.65);
  });

  it('distance and ground suit some horses more than others', () => {
    expect(racing.fit({ dist: 'sprint', ground: 'any' }, 'sprint', 'good')).toBe(1);
    expect(racing.fit({ dist: 'sprint', ground: 'any' }, 'long', 'good')).toBe(RACING.FIT.distance[2]);
    expect(racing.fit({ dist: 'mile', ground: 'soft' }, 'mile', 'soft')).toBe(RACING.FIT.groundLikes);
    expect(racing.fit({ dist: 'mile', ground: 'soft' }, 'mile', 'firm')).toBe(RACING.FIT.groundDislikes);
  });
});

describe('saving and being away', () => {
  it('a save keeps the stable; old saves start without one', () => {
    const w = tower();
    const h = withHorse(w);
    racing.enter(w, h.id, 'front');
    const again = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(again.racing.horses[0].name).toBe(h.name);
    expect(again.racing.entry?.tactic).toBe('front');
    expect(again.racing.table).toHaveLength(RACING.DIVISION.STABLES);
    const old = JSON.parse(JSON.stringify(w.toSave()));
    delete old.racing;
    expect(World.fromSave(old).racing.started).toBe(false);
  });

  it('while you\'re away the horses train and the races run (your entry in the first)', () => {
    const w = tower();
    const h = withHorse(w);
    racing.enter(w, h.id, 'stalk');
    const t0 = w.t;
    w.t = at(10, 9);
    racing.catchUp(w, t0, w.t);
    expect(w.racing.lastDay).toBe(dayOf(w.t));
    expect(w.racing.results.length).toBe(3);
    expect(h.runs).toBe(1);
  });
});
