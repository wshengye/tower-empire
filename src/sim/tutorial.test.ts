import { describe, expect, it } from 'vitest';
import { World } from './world';
import { at, dayOf, hourOf, DAY } from './time';
import * as tutorial from './tutorial';
import { TIPS, TUTORIAL } from '../data/tutorial';
import { ROOMS } from '../data/rooms';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
const stepNotices = (w: World) => w.notices.filter((n) => /^Steps? done|^Getting started/.test(n.text)).map((n) => n.text);
const goal = (id: string) => TUTORIAL.GOALS.find((g) => g.id === id)!;

/** Build what the coach outlines for the current step, exactly where it outlines it. */
function followOutline(w: World) {
  const g = tutorial.current(w)!;
  const o = tutorial.outline(w, g)!;
  expect(o, g.id).toBeTruthy();
  const s = g.show;
  if ('room' in s && s.room === 'lobby') ok(w.paintRooms('lobby', 0, o.x0, o.x1 - 1));
  else if ('room' in s) ok(w.placeRoom(s.room, o.level, o.x0));
  else if ('transport' in s) ok(w.placeTransport(s.transport, o.x0, o.level, o.level2, 1));
  return o;
}

describe('tutorial coach: the steps', () => {
  it('only guided towers have them', () => {
    const plain = World.create('Plain');
    expect(plain.tutorial).toBeUndefined();
    expect(tutorial.active(plain)).toBe(false);
    expect(plain.notices.some((n) => n.text.startsWith('Welcome!'))).toBe(true);
    const w = World.create('Guided', true);
    expect(tutorial.active(w)).toBe(true);
    expect(tutorial.current(w)?.id).toBe('lobby');
    expect(w.notices.some((n) => n.text.startsWith('Welcome!'))).toBe(false);
    expect(new Set(TUTORIAL.GOALS.map((g) => g.id)).size).toBe(TUTORIAL.GOALS.length);
    // every build step says what to do with the tool picked, on a mouse and on a touch screen
    for (const g of TUTORIAL.GOALS) if ('room' in g.show || 'transport' in g.show) { expect(g.place, g.id).toBeTruthy(); expect(g.placeTouch, g.id).toBeTruthy(); }
    expect(TUTORIAL.GOALS.filter((g) => g.required).map((g) => g.id)).toEqual(['lobby', 'office', 'connect']);
  });

  it('tick off as the tower is built and run; the last one sets up the grand opening', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000; w.rng.state = 5;
    ok(w.paintRooms('lobby', 0, 10, 15));
    expect(w.tutorial!.done).toEqual([]); // 6 tiles is not enough
    ok(w.paintRooms('lobby', 0, 16, 40));
    expect(w.tutorial!.done).toEqual(['lobby']);
    expect(stepNotices(w)[0]).toBe('Step done: Paint a lobby. Next: build an office.');
    ok(w.placeRoom('office', 1, 10));
    expect(tutorial.current(w)?.id).toBe('connect');
    ok(w.placeTransport('liftStd', 22, 0, 3, 1));
    expect(w.tutorial!.done).toEqual(['lobby', 'office', 'connect']);
    ok(w.placeRoom('office', 1, 16)); ok(w.placeRoom('office', 2, 10)); ok(w.placeRoom('office', 2, 16));
    ok(w.placeRoom('aptStudio', 3, 10)); ok(w.placeRoom('cafe', 1, 26));
    expect(w.tutorial!.done).toEqual(expect.arrayContaining(['home', 'venue']));
    for (let t = 0; t < DAY * 4 && !w.tutorial!.done.includes('profit'); t += 2) w.advance(2);
    expect(w.tutorial!.done).toEqual(expect.arrayContaining(['tenant', 'profit']));
    expect(tutorial.current(w)?.id).toBe('rank');
    expect(w.tutorial!.finished).toBeFalsy();
    tutorial.seen(w, 'rank');
    expect(w.tutorial!.finished).toBe(true);
    expect(tutorial.doneCount(w)).toBe(TUTORIAL.GOALS.length);
    expect(stepNotices(w)[0]).toMatch(/^Getting started: all done!/);
    // the coach stays on (for the grand opening) until the ribbon is cut
    expect(tutorial.active(w)).toBe(true);
    expect(tutorial.openingSoon(w)).toBe(true);
  });

  it('two steps met at once share one notice', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000;
    ok(w.paintRooms('lobby', 0, 10, 30));
    ok(w.placeTransport('liftStd', 22, 0, 2, 1));
    ok(w.placeRoom('office', 1, 10));
    expect(stepNotices(w)[0]).toBe('Steps done: Build an office, Connect the floors. Next: sign your first tenant.');
  });

  it('saves and loads, and can be shown again from the start on an existing tower, quietly', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000;
    ok(w.paintRooms('lobby', 0, 10, 30));
    ok(w.placeRoom('office', 1, 10));
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(w2.tutorial!.done).toEqual(['lobby', 'office']);
    expect(tutorial.current(w2)?.id).toBe('connect');
    // an old tower without the coach: start it from the Menu
    const old = World.create('Old');
    old.funds = 1_000_000;
    ok(old.paintRooms('lobby', 0, 10, 30)); ok(old.placeRoom('office', 1, 10)); ok(old.placeTransport('stairs', 22, 0, 1, 1));
    const before = old.notices.length;
    tutorial.restart(old);
    expect(old.tutorial!.done).toEqual(['lobby', 'office', 'connect']);
    expect(old.notices.length).toBe(before); // no burst of "Step done" notices
    const old2 = World.fromSave(JSON.parse(JSON.stringify(old.toSave())));
    expect(old2.tutorial!.done).toEqual(['lobby', 'office', 'connect']);
    const none = World.fromSave(JSON.parse(JSON.stringify(World.create('x').toSave())));
    expect(none.tutorial).toBeUndefined();
  });

  it('a first tower can skip only after the lobby, office and lift; later towers any time', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000;
    expect(tutorial.canSkip(w, true)).toBe(false);
    expect(tutorial.canSkip(w, false)).toBe(true);
    ok(w.paintRooms('lobby', 0, 10, 30)); ok(w.placeRoom('office', 1, 10));
    expect(tutorial.canSkip(w, true)).toBe(false);
    ok(w.placeTransport('liftStd', 22, 0, 1, 1));
    expect(tutorial.requiredDone(w)).toBe(true);
    expect(tutorial.canSkip(w, true)).toBe(true);
  });

  it('on a new tower the clock waits until the floors are connected', () => {
    const w = World.create('Guided', true);
    w.funds = 1_000_000;
    expect(tutorial.holdsClock(w)).toBe(true);
    ok(w.paintRooms('lobby', 0, 10, 30)); ok(w.placeRoom('office', 1, 10));
    expect(tutorial.holdsClock(w)).toBe(true);
    ok(w.placeTransport('liftStd', 22, 0, 1, 1));
    expect(tutorial.holdsClock(w)).toBe(false);
    // not on a tower without the coach, after skipping, or on a tower that's past its first day
    expect(tutorial.holdsClock(World.create('Plain'))).toBe(false);
    const skipped = World.create('Skipped', true);
    tutorial.close(skipped);
    expect(tutorial.holdsClock(skipped)).toBe(false);
    const later = World.create('Later', true);
    later.t = at(3, 9);
    expect(tutorial.holdsClock(later)).toBe(false);
  });
});

describe('tutorial coach: the outline on the tower', () => {
  it('following every outline builds a tower that works: the lift reaches the office, home and café', () => {
    const w = World.create('Coached', true);
    w.sandbox = false; // only what a new tower has
    // the lobby outline sits in the middle of the lot
    const lob = tutorial.outline(w, goal('lobby'))!;
    expect(lob.level).toBe(0);
    expect(lob.x1 - lob.x0).toBe(TUTORIAL.LOBBY_OUTLINE);
    expect(Math.abs((lob.x0 + lob.x1) / 2 - (w.lot.x0 + w.lot.x1) / 2)).toBeLessThanOrEqual(1);
    const spent: string[] = [];
    for (const id of ['lobby', 'office', 'connect']) {
      expect(tutorial.current(w)?.id).toBe(id);
      const o = followOutline(w);
      spent.push(`${id}@${o.level}:${o.x0}`);
      expect(w.tutorial!.done, spent.join(' ')).toContain(id);
    }
    // the office is above the lobby, the lift on lobby tiles
    const office = [...w.rooms.values()].find((r) => r.kind === 'officeSmall')!;
    const lift = [...w.transports.values()][0];
    expect(office.level).toBe(1);
    expect(lift.x).toBeGreaterThanOrEqual(lob.x0);
    expect(lift.x + lift.w).toBeLessThanOrEqual(lob.x1);
    expect(office.noAccess).toBeFalsy();
    // the home and the café: skip ahead to those steps and follow their outlines too
    w.tutorial!.done.push('tenant');
    for (const id of ['home', 'venue']) {
      expect(tutorial.current(w)?.id).toBe(id);
      followOutline(w);
      expect(w.tutorial!.done).toContain(id);
    }
    const studio = [...w.rooms.values()].find((r) => r.kind === 'aptStudio')!;
    const cafe = [...w.rooms.values()].find((r) => r.kind === 'cafe')!;
    expect(studio.noAccess).toBeFalsy();
    expect(cafe.noAccess).toBeFalsy();
    // what's built still leaves money for running the tower
    expect(w.funds).toBeGreaterThan(100_000);
  });

  it('works around what the player built themselves', () => {
    const w = World.create('Own way', true);
    w.sandbox = false;
    // a short lobby off to one side: the outline stretches it to 8 tiles
    ok(w.paintRooms('lobby', 0, 20, 24));
    const lob = tutorial.outline(w, goal('lobby'))!;
    expect(lob.x1 - lob.x0).toBeGreaterThanOrEqual(TUTORIAL.LOBBY_TILES);
    expect(lob.x0).toBeLessThanOrEqual(20);
    followOutline(w);
    // an office the player put at the far end of the lobby: the lift goes beside it
    const span = [...w.rooms.values()].filter((r) => r.kind === 'lobby');
    const x1 = Math.max(...span.map((r) => r.x + r.w));
    ok(w.placeRoom('officeSmall', 1, x1 - ROOMS.officeSmall.tiles));
    const lift = tutorial.outline(w, goal('connect'))!;
    expect(lift.level2).toBe(1);
    followOutline(w);
    expect(w.tutorial!.done).toContain('connect');
  });

  it('no outline for steps that aren\'t about building', () => {
    const w = World.create('Guided', true);
    for (const id of ['tenant', 'profit', 'rank']) expect(tutorial.outline(w, goal(id))).toBeNull();
  });
});

describe('tutorial coach: the grand opening', () => {
  function doneTower(hour: number) {
    const w = World.create('Opening', true);
    w.funds = 1_000_000; w.rng.state = 9;
    ok(w.paintRooms('lobby', 0, 10, 40));
    ok(w.placeTransport('liftStd', 22, 0, 2, 1));
    ok(w.placeRoom('office', 1, 10)); ok(w.placeRoom('aptStudio', 2, 10)); ok(w.placeRoom('cafe', 1, 26));
    w.t = at(dayOf(w.t), hour);
    // the rest ticked as if played
    w.tutorial!.done.push('tenant', 'profit');
    tutorial.seen(w, 'rank');
    return w;
  }

  it('in the daytime it\'s straight away; cutting the ribbon pays the gift and brings a crowd', () => {
    const w = doneTower(11);
    expect(tutorial.openingDue(w)).toBe(true);
    expect(tutorial.ribbonSpot(w)).toEqual({ x: 25.5, level: 0 }); // the middle of the lobby, tiles 10–40
    const funds = w.funds;
    expect(tutorial.cutRibbon(w)).toBe(true);
    expect(w.funds).toBe(funds + TUTORIAL.OPENING.GIFT);
    expect(w.ledger.income['Grand opening gift']).toBe(TUTORIAL.OPENING.GIFT);
    expect(w.notices[0].text).toMatch(/is open! The city sent \$15,000/);
    expect(tutorial.active(w)).toBe(false);
    expect(tutorial.openingDue(w)).toBe(false);
    expect(tutorial.cutRibbon(w)).toBe(false); // once only
    // nothing open yet (the café has no tenant): the crowd waits
    const cafe = [...w.rooms.values()].find((r) => r.kind === 'cafe')!;
    const before = w.ledger.visitors;
    const t0 = w.t;
    while (w.t < t0 + 60) w.advance(1);
    expect(w.ledger.visitors).toBe(before);
    expect(w.tutorial!.crowd).toBe(TUTORIAL.OPENING.CROWD);
    // the café opens: first-day visitors come in over the next hour and a half
    cafe.status = 'occupied'; cafe.closed = false;
    const t1 = w.t;
    while (w.t < t1 + TUTORIAL.OPENING.CROWD_HOURS * 30 + 30 && w.tutorial!.crowd) w.advance(1);
    expect(w.ledger.visitors - before).toBeGreaterThanOrEqual(TUTORIAL.OPENING.CROWD);
    expect(w.tutorial!.crowd).toBeUndefined();
    // a save keeps it done
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(tutorial.openingDue(w2)).toBe(false);
    expect(tutorial.active(w2)).toBe(false);
  });

  it('at night it waits for 10:00 the next morning', () => {
    const w = doneTower(21);
    expect(tutorial.openingSoon(w)).toBe(true);
    expect(tutorial.openingDue(w)).toBe(false);
    expect(stepNotices(w)[0]).toMatch(/grand opening is tomorrow at 10:00/);
    expect(tutorial.openingWhen(w)).toBe('tomorrow at 10:00');
    while (!tutorial.openingDue(w)) w.advance(2);
    expect(dayOf(w.t)).toBe(1);
    expect(hourOf(w.t)).toBeGreaterThanOrEqual(10);
    expect(hourOf(w.t)).toBeLessThan(10.2);
  });

  it('skipping, starting again on a finished tower, and old saves never give a second opening', () => {
    const skipped = doneTower(11);
    tutorial.close(skipped);
    expect(tutorial.openingDue(skipped)).toBe(false);
    const again = doneTower(11);
    ok({ ok: tutorial.cutRibbon(again) });
    tutorial.restart(again);
    expect(tutorial.current(again)?.id).toBe('tenant'); // the steps it can check tick quietly; the rest wait
    again.tutorial!.done.push('tenant', 'profit');
    tutorial.seen(again, 'rank');
    expect(again.tutorial!.finished).toBe(true);
    expect(tutorial.openingSoon(again)).toBe(false);
    expect(tutorial.openingDue(again)).toBe(false);
    expect(tutorial.active(again)).toBe(false);
    // a tower saved before the grand opening existed, with every step done
    const old = doneTower(11);
    const d = JSON.parse(JSON.stringify(old.toSave()));
    delete d.tutorial.opening;
    const old2 = World.fromSave(d);
    expect(tutorial.openingDue(old2)).toBe(false);
    expect(tutorial.active(old2)).toBe(false);
  });
});

describe('tutorial coach: tips for later', () => {
  it('each tip turns up with its system, and shows once', () => {
    const w = World.create('Tips');
    w.funds = 1_000_000;
    expect(TIPS.length).toBe(new Set(TIPS.map((t) => t.id)).size);
    expect(tutorial.tipDue(w, [])).toBeNull();
    // a day in the red (after the first day)
    w.stats.push({ day: 0, income: 500, expenses: 100 } as never, { day: 1, income: 100, expenses: 900 } as never);
    expect(tutorial.tipMet(w, 'loss')).toBe(true);
    expect(tutorial.tipDue(w, [])).toBe('loss');
    expect(tutorial.tipDue(w, ['loss'])).toBeNull();
    // an unhappy tenant
    ok(w.paintRooms('lobby', 0, 10, 30)); ok(w.placeRoom('office', 1, 10)); ok(w.placeTransport('liftStd', 22, 0, 1, 1));
    const office = [...w.rooms.values()].find((r) => r.kind === 'office')!;
    office.status = 'occupied'; office.sat = 20;
    expect(tutorial.tipDue(w, ['loss'])).toBe('unhappy');
    // a lift queue
    const bank = [...w.banks.values()][0];
    for (let i = 0; i < 12; i++) bank.qUp.set(0, [...(bank.qUp.get(0) ?? []), 1000 + i]);
    expect(tutorial.liftQueue(w)).toEqual({ trId: [...w.banks.keys()][0], level: 0 });
    expect(tutorial.tipDue(w, [])).toBe('liftQueue');
    bank.qUp.clear();
    // season goals, when seasons are on
    w.seasonsOn = true;
    w.season.goals = [{} as never];
    expect(tutorial.tipMet(w, 'seasonGoals')).toBe(true);
    w.seasonsOn = false;
    expect(tutorial.tipMet(w, 'seasonGoals')).toBe(false);
  });
});
