import { describe, expect, it } from 'vitest';
import { World } from './world';
import { CITY } from '../data/city';
import { DAY } from './time';
import * as city from './city';
import * as economy from './economy';
import * as visitors from './visitors';
import * as units from './units';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
const E = CITY.ECONOMY, P = CITY.PLANNING;

/** ★3 (sandbox off), a lobby from 10 to 49 so there's street to spare beside it. */
function tower(stars = 3): World {
  const w = World.create('C');
  w.sandbox = false; w.stars = stars; w.level = stars >= 5 ? 25 : stars === 4 ? 20 : 15; w.funds = 50_000_000; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 10, 49));
  return w;
}
/** The first boom and the first slump in the cycle. */
function spells(w: World) {
  let boom: city.Spell | null = null, slump: city.Spell | null = null;
  for (let d = 0; d < 2000 && (!boom || !slump); d++) {
    const s = city.spellOn(w, d);
    if (s?.phase === 'boom' && !boom) boom = s;
    if (s?.phase === 'slump' && !slump) slump = s;
  }
  return { boom: boom!, slump: slump! };
}

describe('booms and slumps', () => {
  it('only from ★3, never in the first days, and the same every time', () => {
    expect(city.spellOn(tower(2), 100)).toBeNull();
    const w = tower();
    for (let d = 0; d < E.FIRST_DAY; d++) expect(city.spellOn(w, d)).toBeNull();
    const { boom, slump } = spells(w);
    expect(boom.start).toBeGreaterThanOrEqual(E.FIRST_DAY);
    expect(boom.end - boom.start).toBeGreaterThanOrEqual(E.LENGTH[0]);
    expect(slump.end - slump.start).toBeLessThanOrEqual(E.LENGTH[1]);
    expect(city.spellOn(w, boom.start)).toEqual(boom);
  });

  it('a boom raises office rents, signs tenants faster and brings visitors; a slump the opposite', () => {
    const w = tower();
    ok(w.placeRoom('office', 1, 10));
    const off = w.roomAt(1, 10)!;
    const { boom, slump } = spells(w);
    w.t = (boom.start - 1) * DAY + DAY / 2;
    const rent = economy.fairRent(w, off).total;
    w.t = boom.start * DAY + DAY / 2;
    expect(city.phase(w)).toBe('boom');
    expect(economy.fairRent(w, off).parts.find((p) => p.label === 'City boom')).toBeDefined();
    expect(economy.fairRent(w, off).total).toBeGreaterThan(rent);
    expect(city.effects(w).lease).toBe(E.EFFECTS.boom.lease);
    expect(visitors.todayReasons(w).some((r) => /booming/.test(r.label))).toBe(true);
    w.t = slump.start * DAY + DAY / 2;
    expect(city.phase(w)).toBe('slump');
    expect(economy.fairRent(w, off).parts.find((p) => p.label === 'City slump')!.value).toBeLessThan(0);
  });

  it('the Metro Ledger warns a few days ahead, then reports the start and the end', () => {
    const w = tower();
    const { boom } = spells(w);
    w.t = (boom.start - E.WARN_DAYS) * DAY + 1;
    expect(city.outlook(w).next?.start).toBe(boom.start);
    expect(city.outlook(w).inDays).toBe(E.WARN_DAYS);
    city.daily(w);
    expect(w.notices[0].text).toMatch(new RegExp(`${E.PAPER}.*expected in about ${E.WARN_DAYS} days`));
    w.t = boom.start * DAY + 1;
    city.daily(w);
    expect(w.notices.some((n) => n.text.includes(boom.headline))).toBe(true);
    w.t = boom.end * DAY + 1;
    city.daily(w);
    expect(w.notices[0].text).toMatch(/boom is over/);
  });
});

describe('planning permission', () => {
  it(`above ${P.FREE_FLOORS} floors needs a permit; a plaza earns the first`, () => {
    const w = tower();
    expect(w.placeRoom('apartment', P.FREE_FLOORS, 10).reason).toMatch(/planning permission/);
    ok(w.placeRoom('apartment', P.FREE_FLOORS - 1, 10));
    expect(city.cannotApply(w)).toMatch(/one of these/);
    ok(w.placeRoom('pocketPark', 0, 52));
    ok(w.placeRoom('pocketPark', 0, 58));
    expect(city.benefits(w).find((b) => b.id === 'plaza')!.met).toBe(true);
    const funds = w.funds;
    expect(city.apply(w)).toBeNull();
    expect(w.funds).toBe(funds - P.FEES[0]);
    expect(city.permitFloors(w)).toBe(P.TIERS[0]);
    ok(w.placeRoom('apartment', P.FREE_FLOORS, 10));
    // the next needs two
    expect(city.nextPermit(w)).toMatchObject({ tier: 2, need: 2, have: 1 });
  });

  it('affordable homes and a transit upgrade count too', () => {
    const w = tower(5);
    for (let i = 0; i < P.AFFORDABLE_MIN; i++) { ok(w.placeRoom('aptStudio', 1, 10 + i * 4)); w.roomAt(1, 10 + i * 4)!.tier = 0; }
    expect(city.benefits(w).find((b) => b.id === 'affordable')!.met).toBe(true);
    ok(w.placeRoom('metro', -1, 10));
    const metro = [...w.rooms.values()].find((r) => r.kind === 'metro')!;
    expect(city.benefits(w).find((b) => b.id === 'transit')!.met).toBe(false);
    const up = units.upgradesFor(metro)[0];
    expect(units.install(w, metro, up.id)).toBeNull();
    expect(city.benefits(w).find((b) => b.id === 'transit')!.met).toBe(true);
    expect(city.apply(w)).toBeNull();
    expect(city.apply(w)).toBeNull();
    expect(city.permitFloors(w)).toBe(P.TIERS[1]);
    expect(city.cannotApply(w)).toMatch(/all three/);
  });

  it('old towers keep every floor they have; the sandbox has no limit', () => {
    const w = tower(4);
    w.permits = 3;
    ok(w.placeRoom('apartment', 55, 10));
    const save = JSON.parse(JSON.stringify(w.toSave()));
    delete save.permits; // a save from before planning permission
    const old = World.fromSave(save);
    expect(old.permits).toBe(1);
    expect(city.permitFloors(old)).toBeGreaterThanOrEqual(56);
    const sb = tower();
    sb.sandbox = true;
    ok(sb.placeRoom('apartment', 50, 10));
  });
});
