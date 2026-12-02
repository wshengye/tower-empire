import { afterEach, describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, hourOf } from './time';
import { STAR_RANKS, type StarRequirement } from '../data/stars';
import { REVIEWS } from '../data/reviews';
import * as people from './people';
import * as reviews from './reviews';
import type { Article } from './types';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Venues on 1F–2F, offices and homes above, one lift. */
function tower(opts: { dirty?: boolean; seed?: number } = {}) {
  const w = World.create('Test Spire');
  w.funds = 1e7; w.stars = 2; w.rng.state = opts.seed ?? 7;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.buildFloor(1, 10, 49)); ok(w.placeRoom('cafe', 1, 16)); ok(w.placeRoom('restaurant', 1, 20)); ok(w.placeRoom('shop', 1, 28));
  ok(w.buildFloor(2, 10, 49)); ok(w.placeRoom('bar', 2, 16)); ok(w.placeRoom('noodleBar', 2, 22));
  for (let l = 3; l <= 6; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('office', l, 16)); ok(w.placeRoom('apartment', l, 22)); }
  ok(w.placeTransport('liftStd', 12, 0, 6, 2));
  w.afterConstruction();
  for (const r of w.rooms.values()) if (r.kind !== 'lobby') { r.status = 'occupied'; if (r.kind === 'office' || r.kind === 'apartment') people.createOccupants(w, r); }
  if (opts.dirty) {
    for (const l of [0, 1, 2]) w.hallDirt.set(l, 80);
    for (const r of w.rooms.values()) if (r.kind !== 'lobby') r.dirt = 80;
  }
  return w;
}

/** Bring the shopper in late morning and run until their article is out. */
function review(w: World): Article | null {
  let art: Article | null = null;
  const off = w.on((t, p) => { if (t === 'article') art = p as Article; });
  while (hourOf(w.t) < 10.5) w.advance(2);
  w.reviews.nextT = w.t;
  for (let t = 0; t < DAY && !art; t += 2) w.advance(2);
  off();
  return art;
}

describe('mystery shoppers', () => {
  it('visit, take notes, and write an article that moves reputation', () => {
    const w = tower();
    const rep0 = w.reputation;
    let sawShopper = false;
    const off = w.on((t) => { if (t === 'critic') sawShopper = true; });
    const a = review(w);
    off();
    expect(sawShopper).toBe(true);
    expect(a).not.toBeNull();
    expect(a!.stars).toBeGreaterThanOrEqual(1);
    expect(a!.stars).toBeLessThanOrEqual(5);
    expect(a!.stars * 2 % 1).toBe(0); // half stars
    expect(a!.body.length).toBeGreaterThanOrEqual(3);
    expect(a!.headline).toContain('Test Spire');
    expect(w.reviews.history).toContain(a);
    expect(w.critic).toBeNull();
    // the reputation change is applied (and then the day goes on)
    expect(Math.abs(w.reputation - rep0)).toBeLessThan(40);
    expect(w.reviews.nextT - w.t).toBeGreaterThan(REVIEWS.SURPRISE_DAYS[0] * DAY - 1);
    expect(w.notices.some((n) => n.article === a!.id)).toBe(true);
  });

  it('mark down a dirty tower', () => {
    const clean = review(tower({ seed: 5 }))!;
    const dirty = review(tower({ seed: 5, dirty: true }))!;
    expect(dirty.parts.clean!).toBeLessThan(clean.parts.clean! - 30);
    expect(dirty.stars).toBeLessThan(clean.stars);
    expect(dirty.disliked.length).toBeGreaterThan(0);
  });

  it('survive a save and load (history and schedule kept; old saves get a schedule)', () => {
    const w = tower();
    review(w);
    const d = JSON.parse(JSON.stringify(w.toSave()));
    const w2 = World.fromSave(d);
    expect(w2.reviews.history.length).toBe(1);
    expect(w2.reviews.nextT).toBe(w.reviews.nextT);
    delete d.reviews;
    const w3 = World.fromSave(d);
    expect(w3.reviews.history).toEqual([]);
    expect(w3.reviews.nextT).toBeGreaterThan(w3.t);
  });
});

describe('promotion reviews', () => {
  const saved = STAR_RANKS[3].requirements;
  afterEach(() => { STAR_RANKS[3].requirements = saved; });
  /** A ★3 checklist this tower already meets, plus a review with the given bar. */
  const easyRank = (bar: number) => {
    STAR_RANKS[3].requirements = [{ label: 'Visitors a day 1', visitorsPerDay: 1 }, { label: 'Review', review: bar }] as StarRequirement[];
  };

  it('arranges a visit once the rest of the list is met, and promotes on a pass', () => {
    easyRank(1);
    const w = tower();
    while (w.stats.length < 1) w.advance(2); // first midnight: the checklist is checked
    expect(w.stars).toBe(2); // not without the review
    expect(w.reviews.reason).toBe('promotion');
    expect(w.reviews.nextT - w.t).toBeLessThanOrEqual(REVIEWS.PROMO_DELAY_DAYS[1] * DAY);
    expect(w.notices.some((n) => n.text.includes('mystery shopper will visit'))).toBe(true);
    const a = review(w)!;
    expect(a.forRank).toBe(3);
    expect(a.passed).toBe(true);
    expect(w.stars).toBe(3);
  });

  it('sends someone again about a week after a failed review', () => {
    easyRank(5.5); // nobody can score this
    const w = tower();
    while (w.stats.length < 1) w.advance(2);
    const a = review(w)!;
    expect(a.forRank).toBe(3);
    expect(a.passed).toBe(false);
    expect(w.stars).toBe(2);
    expect(w.reviews.reason).toBe('promotion');
    expect((w.reviews.nextT - w.t) / DAY).toBeCloseTo(REVIEWS.RETRY_DAYS, 0);
    expect(reviews.readyForReview(w)).not.toBeNull();
  });
});
