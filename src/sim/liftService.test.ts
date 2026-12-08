import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, HOUR, hourOf } from './time';
import { LIFT_SERVICE } from '../data/liftService';
import { isOperated } from '../data/rooms';
import * as liftService from './liftService';
import * as emergencies from './emergencies';
import * as people from './people';
import * as incidents from './incidents';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Lobby; café on 1F; homes and offices on 2F–9F; a 2-car lift and stairs; optionally a Maintenance Room on 1F. */
function tower(workshop: boolean, seed = 4) {
  const w = World.create('Lifts');
  w.funds = 1e6; w.stars = 3; w.rng.state = seed;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.buildFloor(1, 10, 49)); ok(w.placeRoom('cafe', 1, 16));
  for (let l = 2; l <= 9; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('apartment', l, 16)); ok(w.placeRoom('apartment', l, 24)); ok(w.placeRoom('officeSmall', l, 32)); }
  ok(w.placeTransport('liftStd', 12, 0, 9, 2));
  ok(w.placeTransport('stairs', 44, 0, 1, 1));
  if (workshop) ok(w.placeRoom('maintenance', 1, 36));
  w.afterConstruction();
  for (const r of w.rooms.values()) {
    if (isOperated(r.kind)) continue;
    r.status = 'occupied';
    if (r.kind === 'apartment') r.tenant = 'family';
    if (r.kind === 'officeSmall') r.tenant = 'startup';
    people.createOccupants(w, r);
  }
  return w;
}
const lift = (w: World) => [...w.transports.values()].find((t) => t.kind === 'liftStd')!;
const until = (w: World, h: number) => { while (Math.abs(hourOf(w.t) - h) > 0.05) w.advance(2); };

const bank = (w: World) => w.banks.get(lift(w).id)!;
const setWear = (w: World, v: number) => { lift(w).wear = lift(w).cars ? Array.from({ length: lift(w).cars }, () => v) : []; };
const ticks = (w: World, hours: number) => { for (let t = 0; t < hours * HOUR; t += 2) w.advance(2); };
const pick = (w: World, label: RegExp) => {
  const p = w.incidents.pending!;
  const i = p.choices.findIndex((c) => label.test(c.label));
  expect(i, `no option ${label} in ${p.choices.map((c) => c.label).join(' / ')}`).toBeGreaterThanOrEqual(0);
  incidents.choose(w, i);
  incidents.dismiss(w);
};

describe('lift wear', () => {
  it('cars wear as they stop at floors, and the wear is saved', () => {
    const w = tower(false);
    for (let t = 0; t < DAY; t += 2) w.advance(2);
    const wear = lift(w).wear!;
    expect(wear.length).toBe(2);
    for (const v of wear) expect(v).toBeGreaterThan(0.03);
    const again = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(lift(again).wear![0]).toBeCloseTo(wear[0], 3);
  });

  it('worn lifts make a jam likelier, and a worn car is the likelier one to jam', () => {
    const w = tower(false);
    const def = emergencies.defOf('lift');
    setWear(w, 0);
    const fresh = emergencies.crisisWeight(w, def);
    setWear(w, 1);
    const worn = emergencies.crisisWeight(w, def);
    expect(worn / fresh).toBeCloseTo(LIFT_SERVICE.JAM_WORN / LIFT_SERVICE.JAM_FRESH, 5);
    // one car worn out, the other fresh: the worn one jams most of the time
    let wornJams = 0;
    for (let k = 0; k < 40; k++) {
      const v = tower(false, 100 + k);
      until(v, 13);
      lift(v).wear = [1, 0];
      expect(emergencies.start(v, 'lift')).toBe(true);
      if (v.incidents.crises[0].car === 0) wornJams++;
    }
    expect(wornJams).toBeGreaterThan(30);
  });

  it('a Maintenance Room\'s crew services worn cars at night, one at a time, out of use while they work', () => {
    const w = tower(true);
    until(w, 0.5);
    setWear(w, 0.8);
    until(w, 1.2);
    expect(w.liftJobs.length).toBe(1);
    const job = w.liftJobs[0];
    expect(job.pids.length).toBe(2);
    expect(bank(w).cars[job.car].service).toBe(true);
    const workshop = [...w.rooms.values()].find((r) => r.kind === 'maintenance')!;
    expect(emergencies.crewOut(w, workshop.id)).toBe(2);
    expect(liftService.jobText(w, workshop)).toMatch(/car \d/);
    until(w, 5);
    // both cars done by 5am, and back in use
    for (const v of lift(w).wear!) expect(v).toBeLessThan(0.05);
    for (const c of bank(w).cars) expect(c.service).toBeFalsy();
    // nobody's serviced during the day
    until(w, 12);
    setWear(w, 0.9);
    ticks(w, 3);
    expect(w.liftJobs.length).toBe(0);
  });

  it('without a Maintenance Room, nobody services them', () => {
    const w = tower(false);
    until(w, 0.5);
    setWear(w, 0.8);
    until(w, 5);
    expect(w.liftJobs.length).toBe(0);
    for (const v of lift(w).wear!) expect(v).toBeGreaterThanOrEqual(0.8);
  });

  it('the crew drops a service when they\'re called to an emergency', () => {
    const w = tower(true);
    until(w, 0.5);
    setWear(w, 0.8);
    until(w, 1.2);
    const job = w.liftJobs[0];
    expect(job).toBeDefined();
    expect(emergencies.start(w, 'pipe')).toBe(true);
    pick(w, /maintenance/);
    w.advance(2);
    expect(w.liftJobs.length).toBe(0);
    expect(bank(w).cars[job.car].service).toBeFalsy();
  });

  it('fixing a jam goes over the car too: the lift engineer leaves it like new, your crew halves its wear', () => {
    for (const [workshop, label, after] of [[false, /engineer/, 0], [true, /maintenance/, 0.4]] as const) {
      const w = tower(workshop, 7);
      until(w, 13);
      setWear(w, 0.8);
      expect(emergencies.start(w, 'lift')).toBe(true);
      const c = w.incidents.crises[0];
      pick(w, label);
      for (let t = 0; t < 12 * HOUR && w.incidents.crises.length; t += 2) w.advance(2);
      expect(w.incidents.crises.length).toBe(0);
      // (the crew may have escalated to the engineer, who leaves it like new)
      const v = lift(w).wear![c.car!];
      if (c.crew === 'liftEngineer') expect(v).toBeLessThan(0.05);
      else expect(v).toBeCloseTo(after, 1);
    }
  });

  it('while you\'re away, cars wear, and a Maintenance Room keeps up with them', () => {
    const a = tower(false), b = tower(true);
    for (const w of [a, b]) { setWear(w, 0); liftService.afterAway(w, 5); }
    for (const v of lift(a).wear!) expect(v).toBeCloseTo(Math.min(1, 5 * LIFT_SERVICE.AWAY_WEAR_PER_DAY), 5);
    for (const v of lift(b).wear!) expect(v).toBeLessThan(LIFT_SERVICE.SERVICE_FROM + LIFT_SERVICE.AWAY_WEAR_PER_DAY);
  });

  it('a car\'s condition reads Good, Fair, Worn, then Needs a service', () => {
    expect([0, 0.3, 0.6, 0.9, 1].map(liftService.condition)).toEqual(['Good', 'Fair', 'Worn', 'Needs a service', 'Needs a service']);
  });
});

describe('servicing a car now (you ask)', () => {
  const car = (w: World, i: number) => bank(w).cars[i];

  it('your crew comes at any hour: the car finishes its trips, then it\'s serviced and back in use', () => {
    const w = tower(true);
    until(w, 12);
    setWear(w, 0.6);
    const r = liftService.request(w, lift(w).id, 0, 'maintenance');
    expect(r.ok, r.ok ? '' : r.reason).toBe(true);
    expect(car(w, 0).due).toBe(true);
    expect(liftService.statusOf(w, lift(w).id, 0)).toBeDefined();
    // the other car can't go to the same crew at the same time
    expect(liftService.cannotRequest(w, lift(w).id, 1, 'maintenance')).toMatch(/busy/);
    expect(liftService.cannotRequest(w, lift(w).id, 0, 'maintenance')).toMatch(/Already/);
    let held = false;
    for (let t = 0; t < 3 * HOUR && w.liftJobs.length; t += 2) { w.advance(2); if (car(w, 0).service) held = true; }
    expect(held).toBe(true);
    expect(w.liftJobs.length).toBe(0);
    expect(lift(w).wear![0]).toBeLessThan(0.05);
    expect(lift(w).wear![1]).toBeGreaterThan(0.5);
    expect(car(w, 0).service || car(w, 0).due).toBeFalsy();
    expect(w.notices.some((n) => /car 1 is serviced/.test(n.text))).toBe(true);
    // just serviced: not offered again
    expect(liftService.cannotRequest(w, lift(w).id, 0, 'maintenance')).toMatch(/just been serviced/);
  });

  it('the lift engineer comes without a Maintenance Room, for a fee, and leaves afterwards', () => {
    const w = tower(false);
    until(w, 12);
    setWear(w, 0.7);
    expect(liftService.cannotRequest(w, lift(w).id, 0, 'maintenance')).toMatch(/Maintenance Room/);
    const funds = w.funds;
    const r = liftService.request(w, lift(w).id, 1, 'liftEngineer');
    expect(r.ok).toBe(true);
    expect(w.funds).toBe(funds - LIFT_SERVICE.ENGINEER_FEE);
    expect(liftService.statusOf(w, lift(w).id, 1)).toMatch(/driving over/);
    for (let t = 0; t < 4 * HOUR && w.liftJobs.length; t += 2) w.advance(2);
    expect(w.liftJobs.length).toBe(0);
    expect(lift(w).wear![1]).toBeLessThan(0.05);
    ticks(w, 1);
    expect([...w.persons.values()].some((p) => p.crew === 'liftEngineer')).toBe(false);
  });

  it('if the car jams before the engineer starts, the fee comes back', () => {
    const w = tower(false);
    until(w, 12);
    setWear(w, 0.7);
    const funds = w.funds;
    expect(liftService.request(w, lift(w).id, 0, 'liftEngineer').ok).toBe(true);
    car(w, 0).broken = true;
    w.advance(2);
    expect(w.liftJobs.length).toBe(0);
    expect(w.funds).toBe(funds);
    expect(w.notices[0].text).toMatch(/refunded/);
  });
});

describe('sending help to an emergency you\'re waiting out', () => {
  it('brings the card back: keep waiting changes nothing, or send the engineer after all', () => {
    const w = tower(false, 7);
    until(w, 13);
    expect(emergencies.start(w, 'lift')).toBe(true);
    const c = w.incidents.crises[0];
    pick(w, /Wait/);
    expect(c.crew).toBeUndefined();
    const self = c.selfT;
    expect(emergencies.helpChoices(w, c).some((h) => /engineer/.test(h.label))).toBe(true);
    expect(emergencies.reopen(w, c)).toBe(true);
    expect(w.incidents.pending?.again).toBe(true);
    pick(w, /Keep waiting/);
    expect(c.crew).toBeUndefined();
    expect(c.selfT).toBe(self);
    const funds = w.funds;
    expect(emergencies.reopen(w, c)).toBe(true);
    pick(w, /engineer/);
    expect(c.crew).toBe('liftEngineer');
    expect(w.funds).toBeLessThan(funds);
    expect(emergencies.helpChoices(w, c)).toHaveLength(0); // help's on the way
    for (let t = 0; t < 4 * HOUR && w.incidents.crises.length; t += 2) w.advance(2);
    expect(w.incidents.crises.length).toBe(0);
  });
});
