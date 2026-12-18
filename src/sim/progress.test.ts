import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY } from './time';
import { LEVELS, XP } from '../data/levels';
import { ROOM_ORDER, ROOMS } from '../data/rooms';
import { TRANSPORT_ORDER } from '../data/transport';
import { STAR_RANKS } from '../data/stars';
import { UTILITIES } from '../data/utilities';
import * as progress from './progress';
import * as economy from './economy';
import * as emergencies from './emergencies';
import * as incidents from './incidents';
import * as tutorial from './tutorial';
import * as utilities from './utilities';
import * as waste from './waste';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
/** A real tower: nothing opened for free. */
function fresh(guided = false) {
  const w = World.create('Levels', guided);
  w.sandbox = false;
  return w;
}

describe('the level ladder', () => {
  it('every kind of room is in the Build menu\'s list (ROOM_ORDER), once', () => {
    for (const k of Object.keys(ROOMS) as (keyof typeof ROOMS)[]) expect(ROOM_ORDER.filter((x) => x === k).length, k).toBe(1);
    expect(ROOM_ORDER.length).toBe(Object.keys(ROOMS).length);
  });

  it('opens every room and transport exactly once, in tiers of five with rising XP', () => {
    const all = [...ROOM_ORDER, ...TRANSPORT_ORDER];
    const seen = LEVELS.flatMap((L) => L.unlocks);
    for (const k of all) expect(seen.filter((x) => x === k).length, k).toBe(1);
    expect(seen.length).toBe(all.length);
    LEVELS.forEach((L, i) => {
      expect(L.level).toBe(i + 1);
      expect(L.star).toBe(Math.floor(i / 5) + 1);
      expect(!!L.starUp).toBe(i > 0 && i % 5 === 0);
      if (i > 0) expect(L.xp).toBe(L.starUp ? LEVELS[i - 1].xp : Math.max(L.xp, LEVELS[i - 1].xp + 1));
    });
    // each promotion asks for the tier's last level
    for (const r of STAR_RANKS.slice(2, 6)) expect(r.requirements.some((q) => q.level === (r.stars - 1) * 5)).toBe(true);
  });

  it('a new tower starts with a lobby, stairs, a lift, a small office, a studio and a café', () => {
    const w = fresh();
    expect(w.level).toBe(1);
    const open = [...ROOM_ORDER, ...TRANSPORT_ORDER].filter((k) => progress.unlocked(w, k));
    expect(open.sort()).toEqual(['aptStudio', 'cafe', 'liftStd', 'lobby', 'officeSmall', 'stairs']);
    expect(w.checkRoom('convenience', 1, 10).reason).toBe('Unlocks at level 2');
    expect(w.checkRoom('carPark', -1, 10).reason).toBe('Unlocks at ★2 (level 6)');
  });
});

describe('XP and levelling up', () => {
  it('the first of each kind built earns XP, once', () => {
    const w = fresh();
    w.funds = 1e6;
    ok(w.paintRooms('lobby', 0, 10, 30));
    expect(w.xp).toBe(XP.FIRST_BUILD);
    ok(w.paintRooms('lobby', 0, 31, 34));
    ok(w.placeRoom('officeSmall', 1, 12));
    ok(w.placeRoom('officeSmall', 1, 18));
    expect(w.xp).toBe(2 * XP.FIRST_BUILD);
    ok(w.placeTransport('stairs', 26, 0, 1));
    expect(w.xp).toBe(3 * XP.FIRST_BUILD);
    expect(w.lastXp?.why).toBe('First Stairs');
  });

  it('levels open new rooms as XP comes in, and the tier\'s last level waits for the star', () => {
    const w = fresh();
    const ups: number[] = [];
    w.on((type, payload) => { if (type === 'levelUp') ups.push(payload as number); });
    progress.gain(w, LEVELS[2].xp + 10, 'test');
    expect(w.level).toBe(3);
    expect(ups).toEqual([2, 3]);
    expect(progress.unlocked(w, 'apt1Bed')).toBe(true);
    expect(progress.unlocked(w, 'office')).toBe(false);
    expect(w.notices[0].text).toMatch(/Level 3! New: 1-Bed Apartment, Bubble Tea Bar/);
    progress.gain(w, LEVELS[9].xp, 'test');
    expect(w.level).toBe(5); // ★2 needed for level 6
    const b = progress.bar(w);
    expect(b.waitingForStar).toBe(2);
    expect(progress.unlocked(w, 'carPark')).toBe(false);
    // the promotion opens level 6, and the banked XP carries straight on to level 10
    w.stars = 2;
    progress.check(w);
    expect(w.level).toBe(10);
    expect(progress.unlocked(w, 'carPark') && progress.unlocked(w, 'substation')).toBe(true);
    expect(ups).not.toContain(6); // the star-up screen announces level 6
    expect(ups).toContain(7);
  });

  it('the star checklist asks for the level', () => {
    const w = fresh();
    const q = STAR_RANKS[2].requirements.find((r) => r.level)!;
    expect(economy.reqStatus(w, q).met).toBe(false);
    progress.gain(w, LEVELS[4].xp, 'test');
    expect(economy.reqStatus(w, q)).toMatchObject({ met: true, text: 'Level 5 / 5' });
  });

  it('getting-started steps pay XP once, not again when the list is shown again', () => {
    const w = fresh(true);
    w.funds = 1e6;
    ok(w.paintRooms('lobby', 0, 10, 30));
    tutorial.update(w);
    expect(w.xp).toBe(XP.FIRST_BUILD + XP.GOAL);
    tutorial.restart(w);
    tutorial.update(w);
    expect(w.xp).toBe(XP.FIRST_BUILD + XP.GOAL);
  });

  it('saves and loads XP, level and what\'s been built', () => {
    const w = fresh();
    w.funds = 1e6;
    ok(w.paintRooms('lobby', 0, 10, 30));
    progress.gain(w, 200, 'test');
    const again = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(again.xp).toBe(w.xp);
    expect(again.level).toBe(w.level);
    expect(again.builtKinds.has('lobby')).toBe(true);
    expect(again.sandbox).toBe(false);
  });

  it('a tower from before levels keeps what its star opened, with a full tier of XP', () => {
    const w = fresh();
    w.funds = 1e6; w.stars = 2;
    ok(w.paintRooms('lobby', 0, 10, 30));
    const save = JSON.parse(JSON.stringify(w.toSave()));
    delete save.progress;
    const old = World.fromSave(save);
    expect(old.level).toBe(10);
    expect(old.xp).toBe(LEVELS[9].xp);
    expect(old.legacyStars).toBe(2);
    expect(progress.unlocked(old, 'bar')).toBe(true); // a ★2 room before levels (level 11 now)
    expect(progress.unlocked(old, 'penthouse')).toBe(false); // still ★3 / level 17
    expect(old.builtKinds.has('lobby')).toBe(true);
  });
});

describe('what each star switches on', () => {
  it('at ★1 there are no emergencies, event cards, rubbish problems or worn lifts', () => {
    const w = fresh();
    w.funds = 1e6;
    ok(w.paintRooms('lobby', 0, 10, 30));
    ok(w.placeRoom('officeSmall', 1, 12));
    ok(w.placeTransport('liftStd', 26, 0, 1));
    w.incidents.crisisT = 0; w.incidents.nextT = 0;
    for (let t = 0; t < DAY; t += 2) w.advance(2);
    expect(w.incidents.pending).toBeUndefined();
    expect(w.incidents.crises.length).toBe(0);
    expect(progress.has(w, 'emergencies') || progress.has(w, 'events')).toBe(false);
    w.waste.pile = 500;
    expect(waste.overflow(w)).toBe(0);
    const lift = [...w.transports.values()].find((t) => t.kind === 'liftStd')!;
    expect(lift.wear ?? []).toEqual([]);
    // at ★2 they all switch on
    w.stars = 2;
    expect(waste.overflow(w)).toBeGreaterThan(0);
    expect(progress.has(w, 'emergencies') && progress.has(w, 'events') && progress.has(w, 'liftWear')).toBe(true);
    expect(emergencies.start(w, 'power')).toBe(false); // power cuts wait for ★3
    expect(incidents.start(w, 'laptops')).toBe(false); // so do thefts
  });

  it('from ★3 the city\'s power, water and data only reach the lower floors', () => {
    const w = fresh();
    w.funds = 1e7; w.stars = 2; w.sandbox = true; // build freely, then look at the rules by star
    const top = UTILITIES.CITY_REACH + 3;
    ok(w.paintRooms('lobby', 0, 10, 30));
    for (let l = 1; l <= top; l++) ok(w.placeRoom('officeSmall', l, 12));
    w.sandbox = false;
    utilities.refresh(w);
    expect(utilities.cityReaches(w, top)).toBe(true);
    expect(w.util.nets.power.short.get(top) ?? 0).toBe(0);
    w.stars = 3;
    utilities.refresh(w);
    expect(utilities.cityReaches(w, top)).toBe(false);
    expect(w.util.nets.power.short.get(top)).toBeGreaterThan(0);
  });

  it('from ★4 trouble and thefts come twice as often', () => {
    const w = fresh();
    const trouble = emergencies.defOf('trouble');
    w.stars = 3;
    const before = emergencies.crisisWeight(w, trouble);
    w.stars = 4;
    expect(emergencies.crisisWeight(w, trouble)).toBeCloseTo(before * 2, 6);
    void ROOMS;
  });
});
