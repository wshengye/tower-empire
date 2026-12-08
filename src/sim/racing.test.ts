import { describe, expect, it } from 'vitest';
import { World } from './world';
import { RACING, RACES_PER_SEASON, STATS } from '../data/racing';
import { at, dayOf } from './time';
import { Rng } from './rng';
import * as racing from './racing';
import * as units from './units';
import * as seasons from './seasons';
import * as visitors from './visitors';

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

describe('climbing the divisions (stage 2)', () => {
  const yourRow = (w: World) => w.racing.table.find((r) => r.stable === -1)!;

  it('the top two go up and the bottom two go down; more horses as you climb', () => {
    const w = tower();
    goTo(w, 0, 8);
    expect(racing.maxHorses(w)).toBe(1);
    Object.assign(yourRow(w), { runs: 10, points: 100, wins: 10 });
    goTo(w, 30, 1);
    expect(w.racing.division).toBe(4);
    expect(w.racing.lastSeason?.moved).toBe('up');
    expect(racing.purse(w)).toBe(RACING.DIVISION.PURSE[3]);
    expect(racing.entryFee(w)).toBe(RACING.DIVISION.ENTRY_FEE[3]);
    // Division 4's rivals are better
    const avg = w.racing.rivals.reduce((t, r) => t + r.stats.speed, 0) / w.racing.rivals.length;
    expect(avg).toBeGreaterThanOrEqual(RACING.DIVISION.RIVAL[3][0]);
    // bottom of Division 4: back down
    for (const r of w.racing.table) r.points = 20;
    Object.assign(yourRow(w), { runs: 10, points: 0, wins: 0 });
    goTo(w, 60, 1);
    expect(w.racing.division).toBe(5);
    expect(w.racing.lastSeason?.moved).toBe('down');
    // bottom of Division 5: nowhere lower
    for (const r of w.racing.table) r.points = 20;
    Object.assign(yourRow(w), { runs: 10, points: 0, wins: 0 });
    goTo(w, 90, 1);
    expect(w.racing.division).toBe(5);
    w.racing.division = 3;
    expect(racing.maxHorses(w)).toBe(2);
    w.racing.division = 1;
    expect(racing.maxHorses(w)).toBe(3);
  });

  it('a stable that never ran isn\'t promoted, even top of an empty table', () => {
    const w = tower();
    goTo(w, 0, 8);
    for (const r of w.racing.table) r.points = 0;
    goTo(w, 30, 1);
    expect(w.racing.division).toBe(5);
  });

  it('the Skyline Cup: Division 1\'s last race of winter, for three times the purse', () => {
    const w = tower();
    goTo(w, 0, 8);
    w.racing.division = 1;
    expect(racing.isCup(w, { season: 3, n: RACES_PER_SEASON })).toBe(true);
    expect(racing.isCup(w, { season: 0, n: RACES_PER_SEASON })).toBe(false);
    expect(racing.isCup(w, { season: 3, n: 9 })).toBe(false);
    expect(racing.purse(w, { season: 3, n: RACES_PER_SEASON })).toBe(RACING.DIVISION.PURSE[0] * RACING.CUP.PURSE_MUL);
    w.racing.division = 2;
    expect(racing.isCup(w, { season: 3, n: RACES_PER_SEASON })).toBe(false);
  });

  it('horses age: from 6 they slowly lose what they have, and at 8 they retire', () => {
    const w = tower();
    const h = withHorse(w);
    h.age = 6; h.boughtDay = 0;
    const speed = h.stats.speed;
    racing.setPlan(w, h.id, Array(7).fill('rest'));
    goTo(w, 1, 1);
    expect(h.stats.speed).toBeCloseTo(speed - RACING.AGEING.DECLINE[6], 5);
    h.age = 8;
    const funds = w.funds;
    goTo(w, 2, 1);
    expect(w.racing.horses).toHaveLength(0);
    expect(w.racing.retired[0].name).toBe(h.name);
    expect(w.funds).toBeGreaterThan(funds - racing.dailyCost(w) - 1000);
    expect(w.notices.some((n) => /retired/.test(n.text))).toBe(true);
  });
});

describe('the Stable Block\'s upgrades (stage 2)', () => {
  const stable = (w: World) => [...w.rooms.values()].find((r) => r.kind === 'stableBlock')!;

  it('a horse walker means hard work tires less', () => {
    const tiredAfter = (walker: boolean) => {
      const w = tower();
      const h = withHorse(w);
      if (walker) expect(units.install(w, stable(w), 'stableBlock.walker')).toBeNull();
      racing.setPlan(w, h.id, Array(7).fill('gallops'));
      h.tired = 0; h.injuredUntil = undefined;
      goTo(w, 1, 1);
      return h.tired;
    };
    expect(tiredAfter(true)).toBeLessThan(tiredAfter(false));
  });

  it('storms and snow stop hard work, unless you have all-weather gallops', () => {
    for (const gallops of [false, true]) {
      const w = tower();
      w.seasonsOn = true;
      const h = withHorse(w);
      if (gallops) expect(units.install(w, stable(w), 'stableBlock.gallops')).toBeNull();
      racing.setPlan(w, h.id, Array(7).fill('gallops'));
      let day = 1;
      while (!RACING.NO_HARD_WORK_IN.includes(seasons.weatherOn(w, day)) && day < 400) day++;
      expect(day).toBeLessThan(400);
      for (let d = 1; d <= day; d++) { h.injuredUntil = undefined; h.tired = 0; goTo(w, d, 1); }
      expect(h.lastSession).toBe(gallops ? 'gallops' : 'weather');
    }
  });
});

describe('what racing gives the tower (stage 3)', () => {
  const yourRow = (w: World) => w.racing.table.find((r) => r.stable === -1)!;

  it('a race day with your runner brings fans to the tower; a win brings a party the next day', () => {
    const w = tower();
    const h = withHorse(w);
    const card = racing.nextCard(w)!;
    goTo(w, card.day, 9);
    expect(racing.fans(w).raceDay).toBe(0); // not entered
    expect(racing.enter(w, h.id, 'stalk')).toBeNull();
    expect(racing.fans(w).raceDay).toBe(RACING.FANS.RACE_DAY[4]);
    expect(racing.visitorMul(w)).toBeCloseTo(1 + RACING.FANS.RACE_DAY[4]);
    expect(visitors.todayReasons(w).some((r) => /Race day/.test(r.label))).toBe(true);
    w.racing.lastWin = { day: card.day, big: false };
    goTo(w, card.day + 1, 9);
    expect(racing.fans(w).party).toBe(RACING.FANS.WIN_PARTY[4]);
    goTo(w, card.day + 2, 9);
    expect(racing.fans(w).party).toBe(0);
  });

  it('a win lifts every tower\'s reputation and makes the racing column', () => {
    const w = tower();
    const h = withHorse(w);
    for (const k of STATS) { h.stats[k] = 99; h.cap[k] = 99; }
    h.fitness = 100; h.tired = 0; h.dist = racing.nextCard(w)!.distance; h.ground = 'any';
    for (const r of w.racing.rivals) r.stats = { speed: 15, stamina: 15, nerve: 15 };
    racing.enter(w, h.id, 'stalk');
    const rep = w.reputation;
    goTo(w, racing.nextCard(w)!.day, RACING.RACES.HOUR);
    expect(w.racing.results[0].you?.place).toBe(1);
    expect(w.reputation).toBe(rep + RACING.REPUTATION.WIN);
    expect(w.racing.reports.at(-1)?.headline).toMatch(h.name);
    expect(w.racing.lastWin?.day).toBe(w.racing.results[0].day);
  });

  it('sponsors from Division 3: paid every day, and a bonus for a top-half finish', () => {
    const w = tower();
    goTo(w, 0, 8);
    expect(w.racing.sponsor).toBeUndefined();
    w.racing.division = 3;
    const third = () => { w.racing.table.forEach((r, i) => { r.points = 50 - i * 5; r.runs = 10; }); Object.assign(yourRow(w), { points: 38, runs: 10 }); }; // rivals 45, 40, 35 …: you're 3rd
    third();
    goTo(w, 30, 1); // third: stays in Division 3, and a sponsor signs on
    expect(w.racing.division).toBe(3);
    const sp = w.racing.sponsor!;
    expect(sp.perDay).toBe(RACING.SPONSORS.PER_DAY[2]);
    const funds = w.funds;
    goTo(w, 31, 1);
    expect(w.funds - funds).toBe(sp.perDay);
    third();
    const before = w.funds;
    goTo(w, 60, 1);
    expect(w.funds - before).toBe(sp.bonus + RACING.SPONSORS.PER_DAY[2] * 29); // days 32 … 60 paid, and the bonus at the season's end
    // relegated below Division 3: no sponsor
    w.racing.division = 4;
    w.racing.table.forEach((r) => { r.points = 30; r.runs = 10; });
    Object.assign(yourRow(w), { points: 10, runs: 10 });
    goTo(w, 90, 1);
    expect(w.racing.division).toBe(5); // bottom of Division 4: relegated
    expect(w.racing.sponsor).toBeUndefined();
  });

  it('winning your division: a trophy for the lobby cabinet, reputation, a report and a big party', () => {
    const w = tower();
    goTo(w, 0, 8);
    w.racing.table.forEach((r) => { r.points = 20; r.runs = 10; });
    Object.assign(yourRow(w), { points: 80, runs: 10, wins: 6 });
    const rep = w.reputation;
    goTo(w, 30, 1);
    expect(w.racing.titles).toEqual([{ season: 0, division: 5 }]);
    expect(racing.trophies(w)).toBe(1);
    expect(w.reputation).toBe(rep + RACING.REPUTATION.TITLE + RACING.REPUTATION.PROMOTED);
    expect(w.racing.reports.some((r) => /champions/.test(r.headline))).toBe(true);
    expect(racing.fans(w).party).toBe(RACING.FANS.WIN_PARTY[3] * 2); // promoted to Division 4 by then
  });
});
