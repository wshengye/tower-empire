/**
 * Floors and twin towers. Each level's floor is one strip of tiles [x0, x1). From floor 1 up, once twin
 * towers are open (data/twin.ts), a floor can be split in two: `gap` is the open air between the towers.
 * The ground floor and basements always stay in one piece (the towers share a podium).
 * These helpers are pure, so the world, route planning and the renderer all agree on where floor is.
 */
import type { Strip } from './types';

export type Seg = [number, number];

/** The stretches of floor on a level: one, or two when it's split between twin towers. */
export function segsOf(s: Strip | undefined): Seg[] {
  if (!s) return [];
  return s.gap ? [[s.x0, s.gap[0]], [s.gap[1], s.x1]] : [[s.x0, s.x1]];
}

/** Is tile x in the open air between the towers on this floor? */
export const inGap = (s: Strip | undefined, x: number) => !!s?.gap && x >= s.gap[0] && x < s.gap[1];

/** Tiles of floor in these stretches. */
export const tilesOf = (segs: Seg[]) => segs.reduce((n, [a, b]) => n + Math.max(0, b - a), 0);

/**
 * The floor a level ends up with when `ranges` must all be floored. Overlapping and touching stretches
 * join; a hole between them is filled, unless `minGap` is given and the hole is at least that wide:
 * then it stays open air (the widest such hole only: there are two towers at most). With `near`, only
 * a hole that overlaps one of those stretches of open air by `minGap` or more stays open (the twin
 * towers carry on up; a hole anywhere else is just filled).
 */
export function joinFloor(ranges: Seg[], minGap?: number, near?: Seg[]): Seg[] {
  const rs = ranges.filter(([a, b]) => b > a).map(([a, b]) => [a, b] as Seg).sort((p, q) => p[0] - q[0]);
  const merged: Seg[] = [];
  for (const r of rs) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push(r);
  }
  if (merged.length <= 1) return merged;
  // keep the widest hole if it's wide enough for twin towers; fill every other hole
  let keep = -1, widest = 0;
  if (minGap !== undefined) {
    for (let i = 0; i + 1 < merged.length; i++) {
      const h0 = merged[i][1], h1 = merged[i + 1][0], hole = h1 - h0;
      if (near && !near.some(([a, b]) => Math.min(b, h1) - Math.max(a, h0) >= minGap)) continue;
      if (hole >= minGap && hole > widest) { widest = hole; keep = i; }
    }
  }
  if (keep < 0) return [[merged[0][0], merged[merged.length - 1][1]]];
  return [[merged[0][0], merged[keep][1]], [merged[keep + 1][0], merged[merged.length - 1][1]]];
}

/** Stretches of floor (one or two) as a strip. */
export function stripOf(segs: Seg[]): Strip {
  if (segs.length === 2) return { x0: segs[0][0], x1: segs[1][1], gap: [segs[0][1], segs[1][0]] };
  return { x0: segs[0][0], x1: segs[0][1] };
}

/** Tile ranges in `after` that weren't floor in `before`. */
export function newTiles(before: Seg[], after: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const [a, b] of after) {
    let x = a;
    while (x < b) {
      const covering = before.find(([c, d]) => x >= c && x < d);
      if (covering) { x = covering[1]; continue; }
      const next = before.filter(([c]) => c > x).reduce((m, [c]) => Math.min(m, c), b);
      out.push([x, Math.min(b, next)]);
      x = Math.min(b, next);
    }
  }
  return out;
}

/** Same floor? */
export const sameStrip = (p: Strip | undefined, q: Strip | undefined) =>
  !!p && !!q && p.x0 === q.x0 && p.x1 === q.x1 && (p.gap?.[0] ?? -1) === (q.gap?.[0] ?? -1) && (p.gap?.[1] ?? -1) === (q.gap?.[1] ?? -1);
