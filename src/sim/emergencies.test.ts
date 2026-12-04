import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, HOUR, MIN, hourOf } from './time';
import { CREWS, EMERGENCY, EMERGENCY_DEFS } from '../data/emergencies';
import * as business from './business';
import * as economy from './economy';
import * as emergencies from './emergencies';
import * as incidents from './incidents';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Lobby; café and bar on 1F; homes and offices on 2F–4F; a 2-car lift and stairs to 1F. */
function tower(seed = 4, extra?: (w: World) => void) {
  const w = World.create('Crisis');
  w.funds = 1e6; w.stars = 3; w.rng.state = seed;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.buildFloor(1, 10, 49)); ok(w.placeRoom('cafe', 1, 16)); ok(w.placeRoom('bar', 1, 24));
  for (let l = 2; l <= 4; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('apartment', l, 16)); ok(w.placeRoom('officeSmall', l, 26)); }
  ok(w.placeTransport('liftStd', 12, 0, 4, 2));
  ok(w.placeTransport('stairs', 40, 0, 1, 1));
  extra?.(w);
  w.afterConstruction();
  for (const r of w.rooms.values()) {
    if (r.kind === 'lobby' || r.kind === 'maintenance' || r.kind === 'security') continue;
    r.status = 'occupied';
    if (r.kind === 'apartment') r.tenant = 'family';
    if (r.kind === 'officeSmall') r.tenant = 'startup';
    people.createOccupants(w, r);
  }
  return w;
}
const until = (w: World, h: number) => { while (Math.abs(hourOf(w.t) - h) > 0.05) w.advance(2); };
/** Run until the emergency is over (or the time's up). */
function playOut(w: World, maxHours = 12) {
  for (let t = 0; t < maxHours * HOUR && w.incidents.crises.length; t += 2) w.advance(2);
}
const pick = (w: World, label: RegExp) => {
  const p = w.incidents.pending!;
  const i = p.choices.findIndex((c) => label.test(c.label));
  expect(i, `no option ${label} in ${p.choices.map((c) => c.label).join(' / ')}`).toBeGreaterThanOrEqual(0);
  incidents.choose(w, i);
  incidents.dismiss(w);
};

describe('emergencies', () => {
  it('only happen to things the tower has, and always offer a free option', () => {
    const w = World.create('Bare');
    ok(w.paintRooms('lobby', 0, 10, 30));
    w.afterConstruction();
    for (const k of ['fire', 'lift', 'pipe', 'power', 'trouble'] as const) expect(emergencies.start(w, k), k).toBe(false);
    for (const d of EMERGENCY_DEFS) expect(d.responses.some((r) => !r.cost && !(r.crew && CREWS[r.crew].room)), d.id).toBe(true);
  });

  it('a kitchen fire: the card pauses, the brigade drives over, puts it out, and the bill comes after', () => {
    const w = tower();
    until(w, 12);
    expect(emergencies.start(w, 'fire')).toBe(true);
    const p = w.incidents.pending!;
    const c = w.incidents.crises[0];
    const cafe = w.rooms.get(c.roomId!)!;
    expect(cafe.kind).toBe('cafe');
    expect(p.crisis).toBe(c.id);
    expect(incidents.cardHead(p)?.tag).toBe('Emergency');
    // no Security Office: their option isn't offered, but there's a tip about it
    expect(p.choices.map((x) => x.label)).not.toContain('Send your security team');
    expect(p.tip).toContain('Security Office');
    expect(business.isOpenNow(w, cafe)).toBe(false);
    expect(economy.computeSat(w, w.roomAt(2, 16)!).parts.some((x) => x.label === 'Smoke from a fire')).toBe(true);
    const funds = w.funds;
    pick(w, /fire brigade/);
    expect(w.funds).toBe(funds - p.choices[0].cost);
    // they drive over first, then walk in
    w.advance(2);
    expect(c.pids.length).toBe(0);
    let sawCrew = false, at: number | undefined;
    for (let t = 0; t < 6 * HOUR && w.incidents.crises.length; t += 2) {
      w.advance(2);
      if (c.pids.length) sawCrew = true;
      if (at === undefined && c.arrivedT !== undefined) at = c.arrivedT;
    }
    expect(sawCrew).toBe(true);
    expect((at! - c.start) / MIN).toBeLessThan(40);
    expect(w.incidents.crises.length).toBe(0);
    expect(c.damage).toBeGreaterThan(0);
    const msg = w.notices.find((n) => n.text.startsWith('🔥 Fire over'));
    expect(msg?.text).toContain('repairs');
    // shut for the clean-up, open again after
    expect(business.isOpenNow(w, cafe)).toBe(false);
    for (let t = 0; t < 4.2 * HOUR; t += 2) w.advance(2);
    expect(business.isOpenNow(w, cafe)).toBe(true);
    expect(economy.computeSat(w, w.roomAt(2, 16)!).parts.some((x) => x.label === 'Smoke from a fire')).toBe(false);
    // the crew went home
    for (let t = 0; t < HOUR; t += 2) w.advance(2);
    expect([...w.persons.values()].some((x) => x.kind === 'responder')).toBe(false);
  });

  it('your own team: free, sooner, and walks from their room', () => {
    const w = tower(4, (t) => ok(t.placeRoom('security', 1, 32)));
    until(w, 12);
    expect(emergencies.start(w, 'fire')).toBe(true);
    const c = w.incidents.crises[0];
    expect(w.incidents.pending!.tip).toBeUndefined();
    const funds = w.funds;
    pick(w, /security team/);
    expect(w.funds).toBe(funds);
    expect(c.pids.length).toBe(CREWS.security.size);
    const office = w.roomAt(1, 32)!;
    expect(emergencies.crewOut(w, office.id)).toBe(CREWS.security.size);
    for (let t = 0; t < 3 * HOUR && c.arrivedT === undefined; t += 2) w.advance(2);
    // the brigade drives 8–14 min and then walks in from the street (20+ min); your own team is on the floor
    // already (14–17 min, depending on where in the room each of them stands)
    expect((c.arrivedT! - c.start) / MIN).toBeLessThan(18);
    playOut(w);
    expect(w.incidents.crises.length).toBe(0);
  });

  it('when the first try fails, someone else is called in at their full fee', () => {
    const w = tower(5);
    until(w, 12);
    expect(emergencies.start(w, 'fire')).toBe(true);
    const c = w.incidents.crises[0];
    pick(w, /sprinklers/);
    c.outcome = EMERGENCY_DEFS[0].responses[2].outcomes.findIndex((o) => o.escalate);
    const funds = w.funds;
    for (let t = 0; t < 3 * HOUR && c.crew === undefined; t += 2) w.advance(2);
    expect(c.crew).toBe('brigade');
    expect(c.escalated).toBe(true);
    expect(w.funds).toBeLessThan(funds);
    expect(w.notices.some((n) => n.text.includes('still not sorted'))).toBe(true);
    playOut(w);
    expect(w.incidents.crises.length).toBe(0);
  });

  it('a jammed lift stays put with its riders until it is fixed; the other car keeps working', () => {
    const w = tower(6);
    until(w, 8.6); // morning rush: people in the lifts
    let c = undefined as ReturnType<typeof emergencies.crisisById>;
    for (let i = 0; i < 400 && !c; i++) {
      w.advance(0.5);
      const bank = [...w.banks.values()][0];
      const car = bank.cars.find((x) => x.state === 'move' && x.riders.length > 0);
      if (!car) continue;
      expect(emergencies.start(w, 'lift')).toBe(true);
      c = w.incidents.crises[0];
    }
    expect(c).toBeTruthy();
    const bank = w.banks.get(c!.bank!)!;
    const car = bank.cars[c!.car!];
    const pos = car.pos;
    expect(car.broken).toBe(true);
    expect(w.incidents.pending!.text).toMatch(/jammed (between|at)/);
    pick(w, /lift engineer/);
    const other = bank.cars.find((x) => x !== car)!;
    let moved = false;
    for (let t = 0; t < 20 * MIN; t += 0.5) { const before = other.pos; w.advance(0.5); if (Math.abs(other.pos - before) > 0.001) moved = true; }
    expect(car.pos).toBeCloseTo(pos, 5);
    expect(moved).toBe(true);
    playOut(w);
    expect(w.incidents.crises.length).toBe(0);
    expect(car.broken).toBeFalsy();
    for (let t = 0; t < 5 * MIN; t += 2) w.advance(2);
    expect(car.riders.length === 0 || Math.abs(car.pos - pos) > 0.01).toBe(true);
  });

  it('a power cut shuts the venues and slows the lifts until the power is back', () => {
    const w = tower(7);
    until(w, 13);
    expect(emergencies.start(w, 'power')).toBe(true);
    const cafe = w.roomAt(1, 16)!;
    expect(business.isOpenNow(w, cafe)).toBe(false);
    w.advance(0.1);
    expect([...w.banks.values()][0].power).toBe(EMERGENCY.POWER_CUT_LIFT_SPEED);
    expect(economy.computeSat(w, w.roomAt(2, 16)!).parts.some((x) => x.label === 'Power cut')).toBe(true);
    pick(w, /power company/);
    playOut(w, 8);
    expect(w.incidents.crises.length).toBe(0);
    w.advance(0.1);
    expect([...w.banks.values()][0].power).toBe(1);
    expect(business.isOpenNow(w, cafe)).toBe(true);
  });

  it('survives a save and load mid-way: still jammed, crew back on the job', () => {
    const w = tower(8, (t) => ok(t.placeRoom('maintenance', 1, 32)));
    until(w, 11);
    expect(emergencies.start(w, 'pipe')).toBe(true);
    pick(w, /maintenance crew/);
    const c = w.incidents.crises[0];
    for (let t = 0; t < 2 * HOUR && c.arrivedT === undefined; t += 2) w.advance(2);
    expect(c.arrivedT).toBeDefined();
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    const c2 = w2.incidents.crises[0];
    expect(c2.kind).toBe('pipe');
    expect(c2.pids.length).toBe(CREWS.maintenance.size);
    expect(w2.persons.get(c2.pids[0])?.roomId).toBe(c2.spot);
    expect(w2.incidents.mods.some((m) => m.crisis === c2.id)).toBe(true);
    playOut(w2);
    expect(w2.incidents.crises.length).toBe(0);
    expect(w2.incidents.mods.some((m) => m.crisis === c2.id)).toBe(false);
    // older saves get a schedule
    const d = JSON.parse(JSON.stringify(w.toSave()));
    delete d.incidents.crisisT; delete d.incidents.crises;
    const w3 = World.fromSave(d);
    expect(w3.incidents.crises).toEqual([]);
    expect(w3.incidents.crisisT).toBeGreaterThan(w3.t);
  });

  it('come every week or so, not in the first days, one at a time', () => {
    const w = tower(9);
    const days: number[] = [];
    w.on((type, p) => { if (type === 'event' && (p as { crisis?: number }).crisis !== undefined) days.push(w.t / DAY); });
    for (let t = 0; t < 40 * DAY; t += 2) {
      w.advance(2);
      expect(w.incidents.crises.length).toBeLessThanOrEqual(1);
      const p = w.incidents.pending;
      if (p) { incidents.choose(w, p.choices.length - 1); incidents.dismiss(w); }
    }
    expect(days[0]).toBeGreaterThanOrEqual(EMERGENCY.FIRST_DAYS);
    expect(days.length).toBeGreaterThanOrEqual(3);
    expect(days.length).toBeLessThanOrEqual(7);
  });
});
