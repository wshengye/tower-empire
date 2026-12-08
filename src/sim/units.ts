/**
 * Homes and offices: who the tenant is, what they think of the amenities nearby, and add-on
 * upgrades for any unit. Tunables are in data/tenants.ts and data/upgrades.ts.
 */
import { AMENITY, AMENITY_NAMES, AMENITY_OF, likelyTenant, tenantById, tenantsFor, type Amenity, type TenantType } from '../data/tenants';
import { upgradeById, upgradesForKind, type UpgradeDef } from '../data/upgrades';
import * as upg from './upgrades';
import { BALANCE } from '../data/balance';
import { isFunctionRoom, isHotelRoom, isOperated, isTenantRoom, isTowerLink, isVenue } from '../data/rooms';
import { dayOf } from './time';
import type { Room } from './types';
import { concourseSeconds, crossingSeconds, groundSeconds } from './site';
import type { World } from './world';
import * as business from './business';
import { segsOf } from './floors';
import * as seasons from './seasons';
import * as pets from './pets';
import { PET_WANTS } from '../data/pets';

const T = BALANCE.TILE_M;

// ───────────────────────── tenants ─────────────────────────
/** The tenant renting this unit, or (if it's empty) the kind of tenant it would most likely attract. */
export function tenantOf(r: Room): TenantType | undefined {
  return tenantById(r.tenant) ?? likelyTenant(r.kind);
}

/** Pick who moves in, from the tenant types that like this kind of unit. */
export function pickTenant(w: World, r: Room): TenantType | undefined {
  const opts = tenantsFor(r.kind);
  if (!opts.length) return undefined;
  // on a pet floor, tenants who dislike pets are less keen (data/pets.ts)
  const wt = opts.map((o) => o.w * pets.pickFactor(w, r, o.t.id));
  let x = w.rng.next() * wt.reduce((t, v) => t + v, 0);
  for (let i = 0; i < opts.length; i++) { x -= wt[i]; if (x <= 0) return opts[i].t; }
  return opts[opts.length - 1].t;
}

/** For saves from before tenant types: the likeliest tenant that fits the people already living there. */
export function guessTenant(r: Room): TenantType | undefined {
  const opts = tenantsFor(r.kind).sort((a, b) => b.w - a.w);
  const n = r.occupants.length;
  return (opts.find((o) => !o.t.people || (n >= o.t.people[0] && n <= o.t.people[1])) ?? opts[0])?.t;
}

// ───────────────────────── amenities ─────────────────────────
/** Is this business open for trade (so it counts as an amenity)? */
function trading(w: World, r: Room): boolean {
  if (r.status === 'vacant' || r.noAccess || seasons.closedForSeason(w, r.kind)) return false;
  if (business.isRun(r)) return !r.closed && !business.staffingProblem(w, r);
  return true;
}

/** The places open for trade in a tower, by the amenity they count as. */
function amenityRooms(w: World): Map<Amenity, Room[]> {
  const by = new Map<Amenity, Room[]>();
  for (const r of w.rooms.values()) {
    const cats = AMENITY_OF[r.kind];
    if (!cats || !trading(w, r)) continue;
    for (const c of cats) { let a = by.get(c); if (!a) { a = []; by.set(c, a); } a.push(r); }
  }
  return by;
}

/**
 * Route time inside a tower from where a Sky Link arrives (the same floor if the tower has one, or
 * else its ground floor) to its nearest place of each kind: its own places only, never on through
 * its own links.
 */
function amenitiesFrom(w: World, level: number): Partial<Record<Amenity, number>> {
  const out: Partial<Record<Amenity, number>> = {};
  const lv = w.strips.has(level) ? level : 0;
  const s = w.strips.get(lv);
  const by = amenityRooms(w);
  if (!s || !by.size) return out;
  const tree = w.graph.search(w, [{ level: lv, x: ((s.x0 + s.x1) / 2) * T, cost: 0 }]);
  for (const [c, rooms] of by) {
    let best = Infinity;
    for (const r of rooms) best = Math.min(best, tree.costTo(r.level, (r.x + r.w / 2) * T).cost / upg.mul(r, 'reach'));
    out[c] = best;
  }
  return out;
}

/**
 * Route time from each floor with homes, offices or hotel rooms to the nearest amenity of each kind.
 * The site's other towers (data/site.ts) count too, with the trip to the way across and the crossing
 * added: every tower is joined to the others at ground level (across the lawn, slower in bad weather),
 * and a Sky Link or an Underground Concourse is a quicker way over. Nobody actually walks across.
 */
export function refreshAmenities(w: World) {
  w.amenity.clear();
  // one search per floor, or per tower on a floor split between twin towers (w.amenityKey)
  const keys = new Map<number, [number, number]>();
  for (const r of w.rooms.values()) if (isTenantRoom(r.kind) || isHotelRoom(r.kind) || isFunctionRoom(r.kind)) keys.set(w.amenityKey(r.level, r.x), [r.level, r.x]);
  const by = amenityRooms(w);
  const links: { level: number; x: number; cross: number; there: Partial<Record<Amenity, number>> }[] = [];
  const s0 = w.strips.get(0);
  if (s0 && w.towers.length > 1) {
    // across the lawn, lobby to lobby: every tower has this, free
    const wx = seasons.weather(w);
    for (const to of w.towers) if (to !== w) links.push({ level: 0, x: (s0.x0 + s0.x1) / 2, cross: groundSeconds(w, to, wx), there: amenitiesFrom(to, 0) });
  }
  for (const r of w.rooms.values()) {
    if (!isTowerLink(r.kind) || r.link === undefined || r.noAccess) continue;
    const to = w.tower(r.link);
    if (!to || to === w) continue;
    // a moving walkway (a `reach` upgrade) makes the crossing quicker
    const cross = (r.kind === 'concourse' ? concourseSeconds(w, to) : crossingSeconds(w, to)) / upg.mul(r, 'reach');
    links.push({ level: r.level, x: r.x + r.w / 2, cross, there: amenitiesFrom(to, r.level) });
  }
  for (const [key, [level, x]] of keys) {
    const s = w.strips.get(level);
    if (!s) continue;
    const seg = segsOf(s).find(([a, b]) => x >= a && x < b) ?? [s.x0, s.x1];
    const out: Partial<Record<Amenity, number>> = {};
    if (by.size || links.length) {
      const tree = w.graph.search(w, [{ level, x: ((seg[0] + seg[1]) / 2) * T, cost: 0 }]);
      for (const [c, rooms] of by) {
        let best = Infinity;
        // a `reach` upgrade (a fountain, an agility course …) makes the place count as nearer
        for (const r of rooms) best = Math.min(best, tree.costTo(r.level, (r.x + r.w / 2) * T).cost / upg.mul(r, 'reach'));
        out[c] = best;
      }
      for (const l of links) {
        const toLink = tree.costTo(l.level, l.x * T).cost;
        if (toLink === Infinity) continue;
        for (const [c, t] of Object.entries(l.there) as [Amenity, number][]) out[c] = Math.min(out[c] ?? Infinity, toLink + l.cross + t);
      }
    }
    w.amenity.set(key, out);
  }
}

/** 1 when an amenity is a short trip away, fading to 0 when it's too far (or there is none). */
export function closeness(cost: number | undefined): number {
  if (cost === undefined || cost === Infinity) return 0;
  if (cost <= AMENITY.FULL_S) return 1;
  return Math.max(0, 1 - (cost - AMENITY.FULL_S) / (AMENITY.NONE_S - AMENITY.FULL_S));
}

export interface AmenityLine { amenity: Amenity; label: string; want: number; have: number; seconds: number; sat: number }

/** What this unit's tenant wants nearby: their usual wants, plus their pet's (a dog needs walking). */
export function wantsOf(r: Room): Partial<Record<Amenity, number>> {
  const t = tenantOf(r);
  if (!t) return {};
  return r.pet ? { ...t.wants, ...PET_WANTS[r.pet] } : t.wants;
}

/** What this unit's tenant thinks of each amenity they care about. */
export function amenityLines(w: World, r: Room): AmenityLine[] {
  const t = tenantOf(r);
  if (!t) return [];
  const costs = w.amenity.get(w.amenityKey(r.level, r.x)) ?? {};
  const out: AmenityLine[] = [];
  for (const [a, want] of Object.entries(wantsOf(r)) as [Amenity, number][]) {
    const sec = costs[a] ?? Infinity;
    const have = closeness(sec);
    out.push({ amenity: a, label: AMENITY_NAMES[a], want, have, seconds: sec, sat: want * (have * AMENITY.SAT_HAVE - (1 - have) * AMENITY.SAT_MISSING) });
  }
  return out.sort((a, b) => b.want - a.want);
}

/** 0 … 1: how well the amenities nearby match what the tenant wants. */
export function amenityScore(w: World, r: Room): number {
  const lines = amenityLines(w, r);
  const tot = lines.reduce((s, l) => s + l.want, 0);
  return tot ? lines.reduce((s, l) => s + l.want * l.have, 0) / tot : 0.5;
}

export function amenitySat(w: World, r: Room): number {
  const v = amenityLines(w, r).reduce((s, l) => s + l.sat, 0);
  return Math.max(AMENITY.SAT_MIN, Math.min(AMENITY.SAT_MAX, v));
}

// ───────────────────────── upgrades (data/upgrades.ts; sums in sim/upgrades.ts) ─────────────────────────
export const installed = upg.installed;
export const bonus = upg.bonus;
export const noiseFactor = upg.noiseFactor;

/** The upgrades on offer for this room (its kind's own first, then the shared ones), plus any it already has. */
export function upgradesFor(r: Room): UpgradeDef[] {
  const list = upgradesForKind(r.kind);
  for (const u of installed(r)) if (!list.includes(u)) list.push(u);
  return list;
}

/** Why an upgrade can't be installed right now, or null. */
export function cannotInstall(w: World, r: Room, u: UpgradeDef): string | null {
  if (r.upgrades?.includes(u.id)) return 'Installed';
  if (!upgradesForKind(r.kind).includes(u)) return 'Not for this kind of room';
  if (u.star && w.stars < u.star) return `Opens at ★${u.star}`;
  if (u.big) {
    if (business.isRun(r)) { if (!r.closed) return 'Close the business first'; }
    else if (isHotelRoom(r.kind)) { if (r.occupants.length) return 'Wait until the guests check out'; }
    else if (isFunctionRoom(r.kind)) { if (w.functionOnDay(r.id, dayOf(w.t))) return "Wait until after today's event"; }
    else if (isTenantRoom(r.kind) || (isVenue(r.kind) && !isOperated(r.kind))) {
      if (r.status !== 'vacant') return isVenue(r.kind) ? 'Needs the unit empty (no tenant)' : 'Needs the unit empty';
    }
  }
  if (u.cost > w.funds) return 'Not enough funds';
  return null;
}

/** When big jobs can go in, for the upgrades panel. */
export function bigJobHint(r: Room): string {
  if (business.isRun(r)) return 'Big jobs need the business closed.';
  if (isHotelRoom(r.kind)) return 'Big jobs need the room free of guests.';
  if (isFunctionRoom(r.kind)) return 'Big jobs wait for a day with no event.';
  if (isTenantRoom(r.kind) || (isVenue(r.kind) && !isOperated(r.kind))) return 'Big jobs need the unit empty.';
  return 'Big jobs go in any time here: the crew works around it.';
}

export function install(w: World, r: Room, id: string): string | null {
  const u = upgradeById(id);
  if (!u) return 'Unknown upgrade';
  const why = cannotInstall(w, r, u);
  if (why) return why;
  w.charge(u.cost, 'Renovation');
  (r.upgrades ??= []).push(u.id);
  r.upgradeCost = (r.upgradeCost ?? 0) + u.cost;
  w.afterUpgrade(u);
  w.stateVersion++;
  w.emit('changed');
  return null;
}
