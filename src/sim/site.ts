/**
 * The site plan: where each tower stands on the site, and the checks for placing one (data/site.ts).
 *
 * Every tower has its own frame, the one the side-on view uses: x along the tower (tiles × 2 m), y up,
 * z out of the front (the facade faces +z). A Placement puts that frame on the site: turned a quarter
 * at a time about the vertical (rot 0–3, as three.js turns about y), then moved to (x, z). Your first
 * tower stands at (0, 0) unturned, so the site's frame is its frame.
 */
import { BALANCE } from '../data/balance';
import { ROOMS } from '../data/rooms';
import { SITE } from '../data/site';
import type { Room } from './types';
import type { World } from './world';

export interface Placement { x: number; z: number; rot: number }

/** An axis-aligned rectangle on the site (metres). */
export interface Rect { x0: number; x1: number; z0: number; z1: number }

const T = BALANCE.TILE_M, D = BALANCE.ROOM_DEPTH_M, WK = BALANCE.WALKWAY_M;

/** A point in a tower's frame → the site's frame. */
export function toSite(p: Placement, lx: number, lz: number): { x: number; z: number } {
  const a = (((p.rot % 4) + 4) % 4) * (Math.PI / 2);
  const c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  return { x: p.x + c * lx + s * lz, z: p.z - s * lx + c * lz };
}

/** A point in the site's frame → a tower's frame. */
export function fromSite(p: Placement, sx: number, sz: number): { x: number; z: number } {
  const a = (((p.rot % 4) + 4) % 4) * (Math.PI / 2);
  const c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  const dx = sx - p.x, dz = sz - p.z;
  return { x: c * dx - s * dz, z: s * dx + c * dz };
}

/** A tower's land on the site: its lot (tiles [x0, x1)) from BACK_M behind its rooms to FRONT_M in front of its pavement. */
export function footprint(p: Placement, lot: { x0: number; x1: number }): Rect {
  const corners = [
    toSite(p, lot.x0 * T, -D - SITE.BACK_M), toSite(p, lot.x1 * T, -D - SITE.BACK_M),
    toSite(p, lot.x0 * T, WK + SITE.FRONT_M), toSite(p, lot.x1 * T, WK + SITE.FRONT_M),
  ];
  return {
    x0: Math.min(...corners.map((c) => c.x)), x1: Math.max(...corners.map((c) => c.x)),
    z0: Math.min(...corners.map((c) => c.z)), z1: Math.max(...corners.map((c) => c.z)),
  };
}

/** Do two pieces of land come closer than the gap kept between towers? */
export function overlaps(a: Rect, b: Rect, gap = SITE.GAP_M): boolean {
  return a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.z0 < b.z1 + gap && b.z0 < a.z1 + gap;
}

/** The middle of a tower's land on the site. */
export function centre(p: Placement, lot: { x0: number; x1: number }): { x: number; z: number } {
  return toSite(p, ((lot.x0 + lot.x1) / 2) * T, (WK - D) / 2);
}

/**
 * Could a tower's land go here (`skip`: the tower being checked, which doesn't block itself)? Why
 * not, or null. Checks the other towers' land and the edge of the site.
 */
export function landBlocked(site: World, p: Placement, lot: { x0: number; x1: number }, skip?: World): string | null {
  const f = footprint(p, lot);
  for (const t of site.towers) {
    if (t === skip) continue;
    if (overlaps(f, footprint(t.place, t.lot))) return `Too close to ${t.name}'s land`;
  }
  const home = centre(site.place, site.lot);
  for (const [x, z] of [[f.x0, f.z0], [f.x1, f.z0], [f.x0, f.z1], [f.x1, f.z1]]) {
    if (Math.hypot(x - home.x, z - home.z) > SITE.RADIUS_M) return 'Past the edge of your site';
  }
  return null;
}

/** The next tower this site can add: its number (2–4), the star it needs and its land price, or why it can't. */
export function nextTower(site: World): { n: number; star: number; cost: number; reason?: string } {
  const n = site.towers.length + 1;
  if (n > SITE.MAX_TOWERS) return { n, star: 0, cost: 0, reason: `Your site holds ${SITE.MAX_TOWERS} towers` };
  const star = SITE.UNLOCK_STAR[n], cost = SITE.LAND_COST[n];
  if (!site.sandbox && site.stars < star) return { n, star, cost, reason: `Tower ${n} unlocks at ★${star}` };
  if (cost > site.funds) return { n, star, cost, reason: 'Not enough funds' };
  return { n, star, cost };
}

/** Seconds to cross a Sky Link from one tower to another: the link itself plus the walk between them. */
export function crossingSeconds(a: World, b: World): number {
  const ca = centre(a.place, a.lot), cb = centre(b.place, b.lot);
  return SITE.LINK_S + Math.hypot(ca.x - cb.x, ca.z - cb.z) / SITE.WALK_MPS;
}

// ───────────────────────── links between towers (connections round) ─────────────────────────
/** Seconds to walk across the lawn from this tower's lobby to that one's, in today's weather (data/site.ts). */
export function groundSeconds(a: World, b: World, weather: string): number {
  const ca = centre(a.place, a.lot), cb = centre(b.place, b.lot);
  const mul = SITE.WEATHER_MUL[weather as keyof typeof SITE.WEATHER_MUL] ?? 1;
  return (SITE.GROUND_S + Math.hypot(ca.x - cb.x, ca.z - cb.z) / SITE.WALK_MPS) * mul;
}

/** Seconds through an Underground Concourse from this tower to that one (moving walkways, no weather). */
export function concourseSeconds(a: World, b: World): number {
  const ca = centre(a.place, a.lot), cb = centre(b.place, b.lot);
  return SITE.CONCOURSE_S + Math.hypot(ca.x - cb.x, ca.z - cb.z) / SITE.CONCOURSE_MPS;
}

/** A Metro Station or Car Park this tower uses through one of its Underground Concourses. */
export interface Shared { via: Room; tower: World; room: Room }

/**
 * The Metro Station (or a Car Park with a free space) in another tower that this one reaches through
 * one of its own Underground Concourses, when it has none of its own. Null if it has its own, or no
 * concourse leads to one.
 */
export function sharedVia(w: World, kind: 'metro' | 'carPark'): Shared | null {
  if (w.towers.length < 2) return null;
  const usable = (t: World) => {
    for (const r of t.rooms.values()) {
      if (r.kind !== kind || r.noAccess) continue;
      if (kind === 'carPark' && (r.parked ?? 0) >= ROOMS.carPark.capacity) continue;
      return r;
    }
    return undefined;
  };
  for (const r of w.rooms.values()) if (r.kind === kind && !r.noAccess) return null;
  for (const via of w.rooms.values()) {
    if (via.kind !== 'concourse' || via.link === undefined || via.noAccess) continue;
    const t = w.tower(via.link);
    if (!t || t === w) continue;
    const room = usable(t);
    if (room) return { via, tower: t, room };
  }
  return null;
}
