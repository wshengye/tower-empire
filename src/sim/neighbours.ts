/**
 * Neighbours & anchors (numbers in data/neighbours.ts): food halls, anchors that lift the shops
 * around them, and what homes and offices think of the places on their floor. Worked out once per
 * change to the tower (cached on stateVersion), so choosing a venue can read it cheaply.
 */
import { NEIGHBOURS } from '../data/neighbours';
import { ROOMS, isHome, isOffice, isOperated, isVenue, type RoomKind } from '../data/rooms';
import type { Room } from './types';
import type { World } from './world';

const N = NEIGHBOURS, FH = N.FOOD_HALL, AN = N.ANCHORS;

/** A run of food places on one floor; a food hall once `trading` reaches FOOD_HALL.MIN. */
export interface Cluster { level: number; x0: number; x1: number; ids: number[]; trading: number }

interface State {
  key: string;
  /** Venue choice multiplier for trading places (1 = no help). */
  pull: Map<number, number>;
  /** For empty units: the pull share they'd get if leased. */
  potential: Map<number, number>;
  clusterOf: Map<number, Cluster>;
  halls: Cluster[];
  anchorOf: Map<number, { anchor: Room; near: boolean; share: number }>;
  /** Floor keys (World.amenityKey) with a coffee place / corner shop trading. */
  coffee: Set<number>;
  shop: Set<number>;
}

/** Leased, or run by you and open, and reachable. */
export const trading = (r: Room) => isVenue(r.kind) && !isOperated(r.kind) && !r.closed && !r.noAccess && (r.status !== 'vacant' || r.mode === 'run');
const isFood = (k: RoomKind) => ROOMS[k].category === 'food' && isVenue(k) && !isOperated(k);
const isAnchor = (k: RoomKind) => AN.KINDS.includes(k);
const lifted = (k: RoomKind) => isVenue(k) && !isOperated(k) && !isAnchor(k) && (ROOMS[k].category === 'retail' || ROOMS[k].category === 'services' || ROOMS[k].category === 'leisure');

const cache = new WeakMap<World, State>();

function state(w: World): State {
  const key = `${w.stateVersion}:${w.rooms.size}`;
  const hit = cache.get(w);
  if (hit && hit.key === key) return hit;
  const s: State = { key, pull: new Map(), potential: new Map(), clusterOf: new Map(), halls: [], anchorOf: new Map(), coffee: new Set(), shop: new Set() };
  const food = new Map<number, Room[]>();
  const anchors: Room[] = [];
  for (const r of w.rooms.values()) {
    const fk = w.amenityKey(r.level, r.x);
    if (isFood(r.kind)) { const a = food.get(fk); if (a) a.push(r); else food.set(fk, [r]); }
    if (!trading(r)) continue;
    if (isAnchor(r.kind)) anchors.push(r);
    if (N.COFFEE.KINDS.includes(r.kind)) s.coffee.add(fk);
    if (N.CORNER_SHOP.KINDS.includes(r.kind)) s.shop.add(fk);
  }
  // food clusters: neighbours along each floor with small gaps between them
  const help = (id: number, r: Room, share: number) => {
    if (share <= 0) return;
    if (trading(r)) s.pull.set(id, (s.pull.get(id) ?? 1) * (1 + share));
    else s.potential.set(id, Math.max(s.potential.get(id) ?? 0, share));
  };
  for (const list of food.values()) {
    list.sort((a, b) => a.x - b.x);
    let run: Room[] = [];
    const close = () => {
      if (!run.length) return;
      const n = run.filter(trading).length;
      const c: Cluster = { level: run[0].level, x0: run[0].x, x1: Math.max(...run.map((r) => r.x + r.w)), ids: run.map((r) => r.id), trading: n };
      if (n >= FH.MIN) s.halls.push(c);
      for (const r of run) {
        s.clusterOf.set(r.id, c);
        const others = n - (trading(r) ? 1 : 0);
        if (others + 1 >= FH.MIN) help(r.id, r, Math.min(FH.PULL_MAX, FH.PULL_PER * others));
      }
      run = [];
    };
    for (const r of list) {
      const prev = run[run.length - 1];
      if (prev && r.x - (prev.x + prev.w) > FH.GAP) close();
      run.push(r);
    }
    close();
  }
  // anchors: the best one within reach lifts each shop, service and leisure place
  if (anchors.length) {
    for (const r of w.rooms.values()) {
      if (!lifted(r.kind)) continue;
      let best: { anchor: Room; near: boolean; share: number } | null = null;
      for (const a of anchors) {
        const d = Math.abs(a.level - r.level);
        if (d > AN.REACH || (d === 0 && w.sideOf(a.level, a.x) !== w.sideOf(r.level, r.x))) continue;
        const share = d === 0 ? AN.PULL : AN.PULL * AN.NEAR_SHARE;
        if (!best || share > best.share) best = { anchor: a, near: d > 0, share };
      }
      if (best) { s.anchorOf.set(r.id, best); help(r.id, r, best.share); }
    }
  }
  cache.set(w, s);
  return s;
}

/** How much likelier people are to choose this place, from its neighbours (venue choice weight). */
export const pull = (w: World, r: Room) => state(w).pull.get(r.id) ?? 1;

/** An empty unit leases sooner if it would join a food hall or sit by an anchor. */
export const leaseMul = (w: World, r: Room) => 1 + N.LEASE_SHARE * (state(w).potential.get(r.id) ?? 0);

/** Visitors a food hall member draws in from the street, on top of its own. */
export function drawBonus(w: World, r: Room): number {
  const c = state(w).clusterOf.get(r.id);
  return c && c.trading >= FH.MIN && trading(r) ? FH.DRAW_PER : 0;
}

/** The tower's food halls (for the renderer's festoon lights and the inspector). */
export const halls = (w: World) => state(w).halls;

/** What the inspector says about a venue's neighbours. */
export function info(w: World, r: Room): { cluster?: Cluster; hall: boolean; anchor?: { anchor: Room; near: boolean; share: number }; pull: number; potential: number } {
  const s = state(w), cluster = s.clusterOf.get(r.id);
  return { cluster, hall: !!cluster && cluster.trading >= FH.MIN, anchor: s.anchorOf.get(r.id), pull: s.pull.get(r.id) ?? 1, potential: s.potential.get(r.id) ?? 0 };
}

const isKitchen = (r: Room | undefined) => !!r && isFood(r.kind) && !N.COFFEE.KINDS.includes(r.kind) && trading(r);

/** Homes and offices: what they think of the places on their floor. */
export function satParts(w: World, r: Room): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = [];
  const s = state(w), fk = w.amenityKey(r.level, r.x);
  if (isOffice(r.kind) && s.coffee.has(fk)) out.push({ label: 'Coffee on this floor', value: N.COFFEE.SAT });
  if (isHome(r.kind)) {
    if (s.shop.has(fk)) out.push({ label: 'Corner shop on this floor', value: N.CORNER_SHOP.SAT });
    if (isKitchen(w.roomAt(r.level, r.x - 1)) || isKitchen(w.roomAt(r.level, r.x + r.w))) out.push({ label: 'Cooking smells next door', value: N.SMELLS });
  }
  return out;
}
