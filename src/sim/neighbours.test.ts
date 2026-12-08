import { describe, expect, it } from 'vitest';
import { World } from './world';
import { type RoomKind } from '../data/rooms';
import { NEIGHBOURS } from '../data/neighbours';
import type { Room } from './types';
import * as neighbours from './neighbours';
import * as economy from './economy';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
const FH = NEIGHBOURS.FOOD_HALL, AN = NEIGHBOURS.ANCHORS;

function tower(): World {
  const w = World.create('N');
  w.sandbox = false; w.stars = 5; w.level = 25; w.funds = 50_000_000; w.reputation = 70;
  ok(w.paintRooms('lobby', 0, 0, 79));
  for (let l = 1; l <= 5; l++) ok(w.buildFloor(l, 0, 79));
  for (let l = 0; l < 5; l++) ok(w.placeTransport('stairs', 76 - (l % 2) * 3, l, l + 1)); // every floor here reaches the street
  w.afterConstruction();
  return w;
}
/** Place and open (leased) a room. */
function open(w: World, kind: RoomKind, level: number, x: number): Room {
  ok(w.placeRoom(kind, level, x));
  const r = w.roomAt(level, x)!;
  expect(r.noAccess).toBeFalsy();
  r.status = 'occupied';
  w.stateVersion++;
  return r;
}
const label = (w: World, r: Room, text: RegExp) => economy.computeSat(w, r).parts.find((p) => text.test(p.label));

describe('food halls', () => {
  it(`${FH.MIN} food places side by side make a food hall: more custom, and visitors from the street`, () => {
    const w = tower();
    const a = open(w, 'cafe', 1, 0), b = open(w, 'noodleBar', 1, 4);
    expect(neighbours.pull(w, a)).toBe(1); // two isn't a hall
    expect(neighbours.drawBonus(w, a)).toBe(0);
    const c = open(w, 'taqueria', 1, 10 + FH.GAP); // a gap of 3 after the noodle bar (4 + 6 = 10)
    for (const r of [a, b, c]) expect(neighbours.pull(w, r)).toBeCloseTo(1 + FH.PULL_PER * 2);
    expect(neighbours.drawBonus(w, b)).toBe(FH.DRAW_PER);
    expect(neighbours.halls(w)).toHaveLength(1);
    expect(neighbours.halls(w)[0]).toMatchObject({ level: 1, x0: 0, x1: 10 + FH.GAP + 4, trading: 3 });
  });

  it('a wider gap breaks the run, and empty units don\'t count (but lease sooner)', () => {
    const w = tower();
    open(w, 'cafe', 1, 0); open(w, 'cafe', 1, 4);
    const far = open(w, 'cafe', 1, 8 + FH.GAP + 1);
    expect(neighbours.pull(w, far)).toBe(1);
    expect(neighbours.halls(w)).toHaveLength(0);
    ok(w.placeRoom('bakery', 1, 8)); // empty, fills the run
    const empty = w.roomAt(1, 8)!;
    w.stateVersion++;
    // the empty bakery closes the gap: café, café, (empty), café is one run with 3 trading, a hall
    expect(neighbours.halls(w)[0].trading).toBe(3);
    expect(neighbours.pull(w, far)).toBeCloseTo(1 + FH.PULL_PER * 2);
    expect(neighbours.pull(w, empty)).toBe(1);
    expect(neighbours.leaseMul(w, empty)).toBeCloseTo(1 + NEIGHBOURS.LEASE_SHARE * FH.PULL_PER * 3);
    empty.status = 'occupied'; w.stateVersion++;
    expect(neighbours.halls(w)[0].trading).toBe(4);
    expect(neighbours.pull(w, far)).toBeCloseTo(1 + FH.PULL_PER * 3);
  });

  it('the pull is capped', () => {
    const w = tower();
    for (let i = 0; i < 8; i++) open(w, 'bubbleTea', 1, i * 2);
    expect(neighbours.pull(w, w.roomAt(1, 0)!)).toBeCloseTo(1 + FH.PULL_MAX);
  });
});

describe('anchors', () => {
  it('lift shops on their floor, and less so a couple of floors away', () => {
    const w = tower();
    open(w, 'supermarket', 1, 0);
    const same = open(w, 'bookshop', 1, 20), near = open(w, 'pharmacy', 3, 0), far = open(w, 'florist', 4, 0);
    const cafe = open(w, 'cafe', 1, 30);
    expect(neighbours.pull(w, same)).toBeCloseTo(1 + AN.PULL);
    expect(neighbours.pull(w, near)).toBeCloseTo(1 + AN.PULL * AN.NEAR_SHARE);
    expect(neighbours.pull(w, far)).toBe(1);
    expect(neighbours.pull(w, cafe)).toBe(1); // food places gather in food halls instead
    expect(neighbours.info(w, same).anchor?.anchor.kind).toBe('supermarket');
  });

  it('an anchor that isn\'t trading lifts nobody', () => {
    const w = tower();
    ok(w.placeRoom('departmentStore', 1, 0)); // still empty
    const shop = open(w, 'bookshop', 1, 20);
    expect(neighbours.pull(w, shop)).toBe(1);
  });
});

describe('floor neighbours', () => {
  it('offices like coffee on their floor; homes like a corner shop but not cooking smells next door', () => {
    const w = tower();
    const off = open(w, 'office', 2, 0);
    expect(label(w, off, /^Coffee on/)).toBeUndefined();
    open(w, 'cafe', 2, 20);
    expect(label(w, off, /^Coffee on/)!.value).toBe(NEIGHBOURS.COFFEE.SAT);
    const home = open(w, 'apartment', 3, 10);
    expect(label(w, home, /Corner shop|smells/)).toBeUndefined();
    open(w, 'convenience', 3, 30);
    expect(label(w, home, /Corner shop/)!.value).toBe(NEIGHBOURS.CORNER_SHOP.SAT);
    open(w, 'cafe', 3, 6); // right next door, but just coffee
    expect(label(w, home, /smells/)).toBeUndefined();
    open(w, 'curryHouse', 3, 18); // the apartment is 8 wide: 10 … 17, so this touches it
    expect(label(w, home, /smells/)!.value).toBe(NEIGHBOURS.SMELLS);
  });
});
