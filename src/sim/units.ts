/**
 * Homes and offices: who the tenant is, what they think of the amenities nearby, and add-on
 * upgrades for any unit. Tunables are in data/tenants.ts and data/upgrades.ts.
 */
import { AMENITY, AMENITY_NAMES, AMENITY_OF, likelyTenant, tenantById, tenantsFor, type Amenity, type TenantType } from '../data/tenants';
import { UPGRADES, upgradeById, upgradeGroup, type UpgradeDef } from '../data/upgrades';
import { BALANCE } from '../data/balance';
import { ROOMS, isFunctionRoom, isHotelRoom, isTenantRoom, isVenue } from '../data/rooms';
import type { Room } from './types';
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

/** Route time from each floor with homes, offices or hotel rooms to the nearest amenity of each kind. */
export function refreshAmenities(w: World) {
  w.amenity.clear();
  // one search per floor, or per tower on a floor split between twin towers (w.amenityKey)
  const keys = new Map<number, [number, number]>();
  for (const r of w.rooms.values()) if (isTenantRoom(r.kind) || isHotelRoom(r.kind) || isFunctionRoom(r.kind)) keys.set(w.amenityKey(r.level, r.x), [r.level, r.x]);
  const by = new Map<Amenity, Room[]>();
  for (const r of w.rooms.values()) {
    const cats = AMENITY_OF[r.kind];
    if (!cats || !trading(w, r)) continue;
    for (const c of cats) { let a = by.get(c); if (!a) { a = []; by.set(c, a); } a.push(r); }
  }
  for (const [key, [level, x]] of keys) {
    const s = w.strips.get(level);
    if (!s) continue;
    const seg = segsOf(s).find(([a, b]) => x >= a && x < b) ?? [s.x0, s.x1];
    const out: Partial<Record<Amenity, number>> = {};
    if (by.size) {
      const tree = w.graph.search(w, [{ level, x: ((seg[0] + seg[1]) / 2) * T, cost: 0 }]);
      for (const [c, rooms] of by) {
        let best = Infinity;
        for (const r of rooms) best = Math.min(best, tree.costTo(r.level, (r.x + r.w / 2) * T).cost);
        out[c] = best;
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

// ───────────────────────── upgrades ─────────────────────────
export function upgradesFor(r: Room): UpgradeDef[] {
  const g = upgradeGroup(r.kind, ROOMS[r.kind].category);
  return g ? UPGRADES.filter((u) => u.for.includes(g)) : [];
}

export function installed(r: Room): UpgradeDef[] {
  return (r.upgrades ?? []).map(upgradeById).filter((u): u is UpgradeDef => !!u);
}

/** Sum of one effect over the installed upgrades. */
export function bonus(r: Room, key: 'rent' | 'sat' | 'speed' | 'price' | 'footfall' | 'upkeep'): number {
  let v = 0;
  for (const u of installed(r)) v += u[key] ?? 0;
  return v;
}

/** Combined noise multiplier from upgrades (soundproofing). */
export function noiseFactor(r: Room): number {
  let m = 1;
  for (const u of installed(r)) if (u.noise !== undefined) m *= u.noise;
  return m;
}

/** Why an upgrade can't be installed right now, or null. */
export function cannotInstall(w: World, r: Room, u: UpgradeDef): string | null {
  if (r.upgrades?.includes(u.id)) return 'Installed';
  if (!upgradesFor(r).includes(u)) return 'Not for this kind of unit';
  if (u.big) {
    if (business.isRun(r)) { if (!r.closed) return 'Close the business first'; }
    else if (r.status !== 'vacant') return isVenue(r.kind) ? 'Needs the unit empty (no tenant)' : 'Needs the unit empty';
  }
  if (u.cost > w.funds) return 'Not enough funds';
  return null;
}

export function install(w: World, r: Room, id: string): string | null {
  const u = upgradeById(id);
  if (!u) return 'Unknown upgrade';
  const why = cannotInstall(w, r, u);
  if (why) return why;
  w.charge(u.cost, 'Renovation');
  (r.upgrades ??= []).push(u.id);
  r.upgradeCost = (r.upgradeCost ?? 0) + u.cost;
  w.stateVersion++;
  w.emit('changed');
  return null;
}
