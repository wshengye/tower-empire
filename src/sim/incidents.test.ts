import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, HOUR, hourOf } from './time';
import { EVENTS, EVENT_DEFS } from '../data/events';
import { BUSINESS } from '../data/business';
import * as business from './business';
import * as economy from './economy';
import * as incidents from './incidents';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Homes next to a bar on 1F, a café and restaurant on 2F, offices on 3F; a lift. */
function tower(seed = 3) {
  const w = World.create('Events');
  w.funds = 1e6; w.stars = 3; w.rng.state = seed;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.buildFloor(1, 10, 49)); ok(w.placeRoom('apartment', 1, 16)); ok(w.placeRoom('bar', 1, 24));
  ok(w.buildFloor(2, 10, 49)); ok(w.placeRoom('cafe', 2, 16)); ok(w.placeRoom('restaurant', 2, 20));
  ok(w.buildFloor(3, 10, 49)); ok(w.placeRoom('officeSmall', 3, 16)); ok(w.placeRoom('apartment', 3, 24));
  ok(w.placeTransport('liftStd', 12, 0, 3, 1));
  w.afterConstruction();
  for (const r of w.rooms.values()) if (r.kind !== 'lobby') { r.status = 'occupied'; if (r.kind === 'apartment') r.tenant = 'family'; if (r.kind === 'officeSmall') r.tenant = 'startup'; people.createOccupants(w, r); }
  return w;
}
const at = (w: World, l: number, x: number) => w.roomAt(l, x)!;

describe('event cards', () => {
  it('only come up when the tower has what they need', () => {
    const w = World.create('Bare');
    ok(w.paintRooms('lobby', 0, 10, 30));
    w.afterConstruction();
    for (const id of ['noise', 'rentCut', 'raise', 'foodScare', 'inspection', 'downturn', 'tourists', 'festival', 'rules', 'celebrity', 'billboard', 'startup', 'gala']) {
      expect(incidents.start(w, id), id).toBe(false);
    }
    expect(incidents.start(w, 'film')).toBe(true); // a lobby is all a film crew needs
    // every card has at least one free option, so you're never forced to pay
    for (const def of EVENT_DEFS) expect(def.choices.some((c) => !c.cost), def.id).toBe(true);
  });

  it('apply the chosen option: soundproofing for a noise complaint', () => {
    const w = tower();
    expect(incidents.start(w, 'noise')).toBe(true);
    const p = w.incidents.pending!;
    const apt = w.rooms.get(p.subject!)!;
    const noisy = w.rooms.get(p.other!)!;
    expect(apt.kind).toBe('apartment');
    expect(['bar', 'restaurant']).toContain(noisy.kind);
    expect(p.text).toContain(`the ${noisy.kind === 'bar' ? 'Bar' : 'Restaurant'} on ${noisy.level}F`);
    const funds = w.funds;
    incidents.choose(w, 0);
    expect(w.funds).toBe(funds - 900);
    expect(apt.upgrades).toContain('soundproofing');
    expect(economy.computeSat(w, apt).parts.some((x) => x.label === 'Noise complaint' && x.value > 0)).toBe(true);
    expect(p.result?.lines.length).toBeGreaterThan(0);
    incidents.dismiss(w);
    expect(w.incidents.pending).toBeUndefined();
    // that home is soundproofed now, so it won't be the one complaining again
    for (let i = 0; i < 5; i++) { if (incidents.start(w, 'noise')) { expect(w.incidents.pending!.subject).not.toBe(apt.id); incidents.dismiss(w); } }
  });

  it('play out delayed outcomes later, with a follow-up message', () => {
    const w = tower();
    expect(incidents.start(w, 'startup')).toBe(true);
    incidents.choose(w, 1); // invest a little
    expect(w.incidents.pending!.result!.later).toBe(true);
    incidents.dismiss(w);
    expect(w.incidents.followUps.length).toBe(1);
    for (let t = 0; t < 73 * HOUR; t += 2) { w.advance(2); if (w.incidents.pending) incidents.dismiss(w); }
    expect(w.incidents.followUps.length).toBe(0);
    expect(w.notices.some((n) => n.text.startsWith('🚀 Invest in a startup?'))).toBe(true);
  });

  it('can close a venue for a few hours', () => {
    const w = tower();
    while (hourOf(w.t) < 17) w.advance(2);
    expect(incidents.start(w, 'gala')).toBe(true);
    const venue = w.rooms.get(w.incidents.pending!.subject!)!;
    expect(business.isOpenNow(w, venue)).toBe(true);
    incidents.choose(w, 1); // host it, charge them
    expect(business.isOpenNow(w, venue)).toBe(false);
    incidents.dismiss(w);
    for (let t = 0; t < 4.2 * HOUR; t += 2) w.advance(2);
    expect(business.isOpenNow(w, venue)).toBe(true);
  });

  it('judge a health inspection on how clean the place really is', () => {
    const run = (dirt: number) => {
      const w = tower(9);
      for (const r of w.rooms.values()) if (ROOMS_FOOD.has(r.kind)) r.dirt = dirt;
      const rep = w.reputation, funds = w.funds;
      expect(incidents.start(w, 'inspection')).toBe(true);
      incidents.choose(w, 0); // let them in
      return { rep: w.reputation - rep, money: w.funds - funds, text: w.incidents.pending!.result!.text };
    };
    const clean = run(5), dirty = run(70);
    expect(clean.rep).toBeGreaterThan(0);
    expect(clean.money).toBe(0);
    expect(dirty.money).toBeLessThan(0);
    expect(dirty.text).toContain('fine');
  });

  it('scale their money to the tower and stay on the card through a save', () => {
    const w = tower();
    w.stats.push({ day: 0, income: EVENTS.MONEY_BASE * 4, expenses: 0, population: 0, avgSat: 60, visitors: 0, avgWait: 0, breakdown: {} });
    expect(incidents.start(w, 'tourists')).toBe(true);
    expect(w.incidents.pending!.choices[0].cost).toBe(2000); // $500 × 4
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(w2.incidents.pending?.id).toBe('tourists');
    incidents.choose(w2, 0);
    expect(incidents.visitorBoost(w2)).toBeCloseTo(0.45, 5);
  });

  it('come every few days, never in the first days', () => {
    const w = tower(21);
    // run a business so staff events are possible too
    const cafe = at(w, 2, 16);
    business.startRunning(w, cafe);
    for (const rd of BUSINESS.cafe!.roles) for (let i = 0; i < Math.max(rd.min, 1); i++) business.hire(w, cafe, rd.id, { ...business.candidates(w, cafe, rd.id)[0], skill: 3, wage: business.fairWage(rd, 3) });
    const days: number[] = [];
    // event cards only (emergencies have their own schedule, see emergencies.test.ts)
    w.on((type, p) => { if (type === 'event' && (p as { crisis?: number }).crisis === undefined) days.push(w.t / DAY); });
    for (let t = 0; t < 24 * DAY; t += 2) {
      w.advance(2);
      if (w.incidents.pending) { incidents.choose(w, w.incidents.pending.choices.length - 1); incidents.dismiss(w); }
    }
    expect(days[0]).toBeGreaterThanOrEqual(EVENTS.FIRST_DAYS);
    expect(days.length).toBeGreaterThanOrEqual(3);
    expect(days.length).toBeLessThanOrEqual(8);
    for (let i = 1; i < days.length; i++) expect(days[i] - days[i - 1]).toBeGreaterThan(EVENTS.EVERY_DAYS[0] - 0.01);
  });
});

const ROOMS_FOOD = new Set(['cafe', 'restaurant', 'bar']);
