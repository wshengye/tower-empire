import { describe, expect, it } from 'vitest';
import { World, type SaveData } from './world';
import { BUSINESS, STAFF } from '../data/business';
import { OLD_MONEY_SCALE } from '../data/balance';
import { DAY, at } from './time';
import * as business from './business';
import * as economy from './economy';
import type { Room } from './types';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
function run(w: World, seconds: number) { for (let t = 0; t < seconds; t += 2) w.advance(2); }
/** Run until cond() holds (or give up after `max` sim seconds). */
function runUntil(w: World, cond: () => boolean, max: number = DAY) { for (let t = 0; t < max && !cond(); t += 2) w.advance(2); return cond(); }

/** Offices and homes on 1F–4F, a café on 5F, all reachable by lift. */
function cafeTower(): { w: World; cafe: Room } {
  const w = World.create('Biz');
  w.funds = 1_000_000; w.rng.state = 4242;
  ok(w.paintRooms('lobby', 0, 10, 40));
  for (let l = 1; l <= 4; l++) { ok(w.placeRoom('office', l, 10)); ok(w.placeRoom('office', l, 16)); ok(w.buildFloor(l, 22, 25)); ok(w.placeRoom('apartment', l, 26)); }
  ok(w.buildFloor(5, 10, 25));
  ok(w.placeRoom('cafe', 5, 26));
  ok(w.placeTransport('liftStd', 22, 0, 5, 2));
  w.afterConstruction();
  return { w, cafe: w.roomAt(5, 26)! };
}

function hireOne(w: World, r: Room, roleId: string, skill = 3) {
  const rd = business.role(r, roleId)!;
  const c = business.candidates(w, r, roleId)[0];
  const s = business.hire(w, r, roleId, { name: `${c.name} ${w.staff.size}`, skill, wage: business.fairWage(rd, skill) });
  expect(typeof s).not.toBe('string');
  return s as Exclude<typeof s, string>;
}

describe('running a business', () => {
  it('only opens with its minimum staff, and books revenue − expenses', () => {
    const { w, cafe } = cafeTower();
    expect(business.startRunning(w, cafe)).toBeNull();
    expect(cafe.status).toBe('occupied');
    expect(business.staffingProblem(w, cafe)).toBe('Needs a barista');
    expect(business.isOpenNow(w, cafe, 12)).toBe(false);
    const b = hireOne(w, cafe, 'barista');
    expect(business.staffingProblem(w, cafe)).toBeNull();
    // the barista commutes in: the café opens once they're behind the counter
    expect(business.onDuty(w, b)).toBe(false);
    expect(runUntil(w, () => business.onDuty(w, b), DAY / 8)).toBe(true);
    expect(business.isOpenNow(w, cafe, 12)).toBe(true);
    expect(business.isOpenNow(w, cafe, 22)).toBe(false); // after hours
    // they go home after closing and come back the next morning
    expect(runUntil(w, () => w.persons.get(b.personId!)!.where === 'outside', DAY)).toBe(true);
    run(w, DAY * 3);
    const y = cafe.bizY!;
    expect(y.served).toBeGreaterThan(10);
    expect(y.revenue).toBeGreaterThan(0);
    expect(y.wages).toBeCloseTo(business.fairWage(business.role(cafe, 'barista')!, 3) * 13, 0); // 07:00–20:00
    expect(w.persons.get(b.personId!)!.kind).toBe('staff');
    // the day's books land in the ledger and finances
    const last = w.stats.at(-1)!;
    expect(last.breakdown['Business sales']).toBeCloseTo(y.revenue, 4);
    expect(last.breakdown['Wages']).toBeCloseTo(-y.wages, 4);
    expect(last.breakdown['Stock']).toBeCloseTo(-y.stock, 4);
    expect(business.profitOf(y)).toBeCloseTo(y.revenue - y.stock - y.wages - y.utilities, 6);
    // a business you run never "moves out"
    expect(cafe.status).toBe('occupied');
  });

  it('turns customers away when short-staffed, and wages still run while unstaffed', () => {
    const { w, cafe } = cafeTower();
    business.startRunning(w, cafe);
    const s = hireOne(w, cafe, 'barista', 1);
    // a slow barista: capacity is small, so the lunch rush overflows
    cafe.serveTokens = 0;
    expect(business.serveCustomer(w, cafe)).toBe(false);
    expect(cafe.biz!.lost).toBe(1);
    const pid = s.personId!;
    business.fire(w, s.id);
    expect(w.staff.size).toBe(0);
    expect(w.persons.has(pid)).toBe(false);
    expect(w.ledger.expenses['Wages']).toBeCloseTo(s.wage * STAFF.SEVERANCE_HOURS, 6);
  });

  it('sells less when overpriced and more when cheap', () => {
    expect(business.demandAt(1)).toBe(1);
    expect(business.demandAt(1.2)).toBeCloseTo(0.7, 6);
    expect(business.demandAt(2)).toBe(0);
    expect(business.demandAt(0.5)).toBe(1.35);
    const { w, cafe } = cafeTower();
    business.startRunning(w, cafe);
    hireOne(w, cafe, 'barista');
    expect(business.footfallFactor(w, cafe)).toBeCloseTo(1, 1);
    for (const it of BUSINESS.cafe!.menu) business.setPrice(w, cafe, it.id, business.fairPrice(w, cafe, it) * 1.3);
    expect(business.valueRatio(w, cafe)).toBeCloseTo(1.3, 1);
    expect(business.footfallFactor(w, cafe)).toBeLessThan(0.75);
    expect(economy.computeSat(w, cafe).total).toBeLessThan(50);
    business.setPrice(w, cafe, 'latte', null);
    expect(cafe.prices!.latte).toBeUndefined();
  });

  it('training raises skill after a day away; underpaid staff may quit', () => {
    const { w, cafe } = cafeTower();
    business.startRunning(w, cafe);
    const a = hireOne(w, cafe, 'barista', 2);
    const b = hireOne(w, cafe, 'barista', 3);
    runUntil(w, () => business.onDuty(w, a), DAY / 8);
    const funds = w.funds;
    expect(business.train(w, a.id)).toBeNull();
    expect(funds - w.funds).toBe(STAFF.TRAIN_COST[2]);
    expect(business.onDuty(w, a)).toBe(false);
    business.setWage(w, b.id, b.wage * 0.4); // 60% underpaid
    run(w, DAY * 2.2);
    expect(w.staff.get(a.id)?.skill).toBe(3);
    expect(runUntil(w, () => business.onDuty(w, w.staff.get(a.id)!), DAY)).toBe(true);
    // 60% short: a chance of at least 0.6 each midnight that they quit, so within a few days
    expect(w.staff.has(b.id) ? runUntil(w, () => !w.staff.has(b.id), DAY * 5) : true).toBe(true);
  });

  it('leased business rent rises with footfall and rent level', () => {
    const { w, cafe } = cafeTower();
    cafe.status = 'occupied';
    cafe.customersYesterday = 10;
    const low = economy.fairRent(w, cafe).total;
    cafe.customersYesterday = 60;
    const high = economy.fairRent(w, cafe).total;
    expect(high).toBeGreaterThan(low);
    cafe.tier = 3;
    expect(w.roomIncomePerDay(cafe)).toBeCloseTo(high * 1.4, 6);
  });

  it('stopping hands the unit back to the lease market and lets staff go', () => {
    const { w, cafe } = cafeTower();
    business.startRunning(w, cafe);
    hireOne(w, cafe, 'barista');
    business.stopRunning(w, cafe);
    expect(cafe.status).toBe('vacant');
    expect(cafe.mode).toBe('lease');
    expect(w.staff.size).toBe(0);
  });
});

describe('saves', () => {
  it('keeps staff and businesses through a save', () => {
    const { w, cafe } = cafeTower();
    business.startRunning(w, cafe);
    hireOne(w, cafe, 'barista', 4);
    business.setPrice(w, cafe, 'latte', 5.5);
    const d = JSON.parse(JSON.stringify(w.toSave())) as SaveData;
    const w2 = World.fromSave(JSON.parse(JSON.stringify(d)));
    const c2 = w2.rooms.get(cafe.id)!;
    expect(business.isRun(c2)).toBe(true);
    expect(c2.prices!.latte).toBe(5.5);
    const s2 = [...w2.staff.values()][0];
    expect(s2.skill).toBe(4);
    expect(w2.persons.get(s2.personId!)?.kind).toBe('staff');
    // a save from before staff commuted gets a person for each employee
    for (const x of d.staff!) delete x.personId;
    d.persons = d.persons.filter((p) => p.kind !== 'staff');
    const w3 = World.fromSave(d);
    expect(w3.persons.get([...w3.staff.values()][0].personId!)?.kind).toBe('staff');
  });

  it('scales version-1 money down to real prices', () => {
    const { w } = cafeTower();
    w.funds = 2_500_000;
    const d = JSON.parse(JSON.stringify(w.toSave())) as SaveData;
    d.v = 1;
    delete d.staff;
    d.stats = [{ day: 0, income: 25_000, expenses: 5_000, population: 1, avgSat: 50, visitors: 0, avgWait: 0, breakdown: { Rent: 25_000, Upkeep: -5_000 } }];
    for (const t of d.transports) t.builtCost = 999_999;
    const w2 = World.fromSave(d);
    expect(w2.funds).toBeCloseTo(2_500_000 / OLD_MONEY_SCALE, 6);
    expect(w2.stats[0].income).toBeCloseTo(1_000, 6);
    expect(w2.stats[0].breakdown.Upkeep).toBeCloseTo(-200, 6);
    const tr = [...w2.transports.values()][0];
    expect(tr.builtCost).toBe(w2.transportCost(tr.kind, tr.bottom, tr.top, tr.cars));
  });
});

describe('real-world rents', () => {
  it('homes and offices rent for around $100 a day, more higher up', () => {
    const { w } = cafeTower();
    run(w, DAY * 2);
    const apt1 = w.roomAt(1, 26)!, apt4 = w.roomAt(3, 26)!; // (4F sits under the noisy café)
    apt1.tenant = apt4.tenant = 'family'; // the same household in both, so only the floor differs
    const r1 = economy.fairRent(w, apt1).total, r4 = economy.fairRent(w, apt4).total;
    expect(r1).toBeGreaterThan(60); expect(r1).toBeLessThan(160);
    expect(r4).toBeGreaterThan(r1);
    void at;
  });
});
