/**
 * Power, water and data: who supplies each floor (your plant rooms, the city, or nobody), what the
 * city charges, and what running short does. Numbers live in data/utilities.ts.
 *
 * The picture is worked out again after every build (demand depends only on what's built):
 *   1. Each floor's demand per network: its rooms (by tile) plus lifts and escalators (power).
 *   2. Plant rooms fill floors above the city's reach first (they've nowhere else to turn), then the
 *      rest, each from the bottom up. Each floor takes from the plant rooms that reach it, the one
 *      whose reach ends soonest first, so plants with long reach save capacity for far floors.
 *   3. What's left is bought from the city on floors within its reach; above that it's a shortage.
 *   4. Backup Generators claim the lifts they can keep going in a power cut (whole shaft in reach,
 *      up to their car limit), oldest lift first.
 *
 * Power cuts themselves are emergencies (sim/emergencies.ts); `cutRisk` says how much likelier the
 * supply makes them, and `backup` which lifts keep full speed when one happens.
 */
import * as progress from './progress';
import * as seasons from './seasons';
import { NETWORKS, NETWORK_ORDER, PLANTS, UTILITIES, type Network, type PlantDef } from '../data/utilities';
import { ROOMS, isOffice, isPlant, type RoomKind } from '../data/rooms';
import { TRANSPORT } from '../data/transport';
import { DAY } from './time';
import type { Room } from './types';
import { levelName, type World } from './world';
import * as upg from './upgrades';
import * as structure from './structure';

/** One network's picture, per floor. */
export interface NetState {
  demand: Map<number, number>;
  own: Map<number, number>;
  city: Map<number, number>;
  short: Map<number, number>;
  /** Units each plant room is supplying (by room id). */
  load: Map<number, number>;
  totals: { demand: number; own: number; city: number; short: number; capacity: number };
}

export interface UtilState {
  nets: Record<Network, NetState>;
  /** Lift speed share in a brownout, by transport id (1 = full speed). */
  liftPower: Map<number, number>;
  /** Lifts a Backup Generator keeps going in a power cut: transport id → generator room id. */
  backup: Map<number, number>;
}

/** Nothing built yet. */
export const blank = (): UtilState => ({ nets: { power: empty(), water: empty(), data: empty() }, liftPower: new Map(), backup: new Map() });
const empty = (): NetState => ({ demand: new Map(), own: new Map(), city: new Map(), short: new Map(), load: new Map(), totals: { demand: 0, own: 0, city: 0, short: 0, capacity: 0 } });
const add = (m: Map<number, number>, k: number, v: number) => m.set(k, (m.get(k) ?? 0) + v);

export const plantOf = (k: RoomKind): PlantDef | undefined => PLANTS[k];
/** Floors a plant room on this level reaches. */
export const reach = (p: PlantDef, level: number): [number, number] => [level - p.down, level + p.up];
/** Can the city's mains supply this floor? Every floor before ★3, then only up to `CITY_REACH`. */
/** Floors a plant room reaches, with a plant floor's extra reach (sim/structure.ts). */
export function reachOf(w: World, r: Room, p: PlantDef): [number, number] {
  const [lo, hi] = reach(p, r.level), more = structure.plantReachExtra(w, r.level);
  return [lo - more, hi + more];
}
/** What a plant room supplies: its own, its upgrades, a plant floor's boost, less any wear. */
export const supplyOf = (w: World, r: Room, p: PlantDef) => p.supply * upg.mul(r, 'output') * structure.plantMul(w, r);
export const cityReaches = (w: World, level: number) => !progress.has(w, 'shortages') || level <= UTILITIES.CITY_REACH;

/** What this room needs each day: [power, water, data]. */
export function demandOf(k: RoomKind): [number, number, number] {
  const d = ROOMS[k];
  const per = UTILITIES.DEMAND_OVERRIDE[k] ?? UTILITIES.DEMAND[d.category];
  return [per[0] * d.tiles, per[1] * d.tiles, per[2] * d.tiles];
}
const NI: Record<Network, 0 | 1 | 2> = { power: 0, water: 1, data: 2 };

/** Work the whole picture out again. Called after every build and on load. */
export function refresh(w: World) {
  const nets = { power: empty(), water: empty(), data: empty() } as Record<Network, NetState>;
  const plants: { r: Room; p: PlantDef }[] = [];
  // air conditioning in summer and heatwaves, heating in winter (from ★2: data/seasons.ts)
  const pm = seasons.powerMul(w);
  for (const r of w.rooms.values()) {
    const p = plantOf(r.kind);
    if (p) { plants.push({ r, p }); continue; }
    const d = demandOf(r.kind);
    for (const n of NETWORK_ORDER) if (d[NI[n]] > 0) add(nets[n].demand, r.level, d[NI[n]] * (n === 'power' ? pm : 1));
  }
  // lifts draw power along their shaft; escalators at their foot
  for (const tr of w.transports.values()) {
    const def = TRANSPORT[tr.kind];
    if (def.isLift) {
      const per = (UTILITIES.LIFT_POWER * tr.cars) / (tr.top - tr.bottom + 1);
      for (let l = tr.bottom; l <= tr.top; l++) add(nets.power.demand, l, per);
    } else if (tr.kind === 'escalator') add(nets.power.demand, tr.bottom, UTILITIES.ESCALATOR_POWER);
  }
  for (const n of NETWORK_ORDER) {
    const net = nets[n];
    const mine = plants.filter((x) => x.p.network === n).map((x) => {
      const [lo, hi] = reachOf(w, x.r, x.p);
      return { id: x.r.id, lo, hi, left: supplyOf(w, x.r, x.p) };
    });
    net.totals.capacity = mine.reduce((t, m) => t + m.left, 0);
    // floors the city can't reach come first (they've no other supply), then the rest, each from the bottom up
    const levels = [...net.demand.keys()].sort((a, b) => Number(cityReaches(w, a)) - Number(cityReaches(w, b)) || a - b);
    for (const l of levels) {
      const need = net.demand.get(l)!;
      let got = 0;
      for (const m of mine.filter((m) => l >= m.lo && l <= m.hi && m.left > 0).sort((a, b) => a.hi - b.hi)) {
        const take = Math.min(m.left, need - got);
        m.left -= take; got += take;
        add(net.load, m.id, take);
        if (got >= need - 1e-9) break;
      }
      const rest = Math.max(0, need - got);
      net.own.set(l, got);
      if (cityReaches(w, l)) net.city.set(l, rest); else net.short.set(l, rest);
      net.totals.demand += need; net.totals.own += got;
      if (cityReaches(w, l)) net.totals.city += rest; else net.totals.short += rest;
    }
  }
  // lifts slow down in a brownout, by how short of power the floors they serve are
  const liftPower = new Map<number, number>();
  for (const tr of w.transports.values()) {
    if (!TRANSPORT[tr.kind].isLift) continue;
    let s = 0, k = 0;
    for (let l = tr.bottom; l <= tr.top; l++) { s += share(nets.power, l); k++; }
    const avg = k ? s / k : 1;
    liftPower.set(tr.id, 1 - (1 - avg) * (1 - UTILITIES.BROWNOUT_LIFT));
  }
  // generators: each lift whose whole shaft one reaches, while it has cars to spare (oldest lift first)
  const G = UTILITIES.GENERATOR;
  const gens = [...w.rooms.values()].filter((r) => r.kind === 'generator').map((r) => ({ id: r.id, lo: r.level - G.DOWN, hi: r.level + G.UP, left: generatorCars(r) }));
  const backup = new Map<number, number>();
  const lifts = [...w.transports.values()].filter((t) => TRANSPORT[t.kind].isLift).sort((a, b) => a.id - b.id);
  for (const tr of lifts) {
    const g = gens.find((x) => x.lo <= tr.bottom && tr.top <= x.hi && x.left >= tr.cars);
    if (g) { g.left -= tr.cars; backup.set(tr.id, g.id); }
  }
  w.util = { nets, liftPower, backup };
}

/** Share of a floor's demand that's met (by you or the city), 0–1. */
function share(net: NetState, level: number): number {
  const d = net.demand.get(level) ?? 0;
  return d <= 0 ? 1 : 1 - (net.short.get(level) ?? 0) / d;
}
export const shareAt = (w: World, n: Network, level: number) => share(w.util.nets[n], level);

/** Shortages don't bite yet (an old tower's first days after utilities arrived). */
export const inGrace = (w: World) => w.t < w.utilGrace;

/** Unhappiness from running short, for a room's satisfaction breakdown. */
export function satParts(w: World, r: Room): { label: string; value: number }[] {
  if (isPlant(r.kind) || inGrace(w)) return [];
  const d = demandOf(r.kind);
  const out: { label: string; value: number }[] = [];
  for (const n of NETWORK_ORDER) {
    if (d[NI[n]] <= 0) continue;
    const s = shareAt(w, n, r.level);
    if (s >= 0.999) continue;
    const mul = n === 'data' && isOffice(r.kind) ? UTILITIES.DATA_OFFICE_MUL : 1;
    const v = -Math.round(NETWORKS[n].shortSat * (1 - s) * mul);
    if (v) out.push({ label: NETWORKS[n].shortLabel, value: v });
  }
  return out;
}

/** The lift's speed share from brownouts (1 = full speed). */
export const liftPower = (w: World, trId: number): number => (inGrace(w) ? 1 : w.util.liftPower.get(trId) ?? 1);

/** What the city charges per day for the top-up it supplies. */
export function cityBill(w: World): number {
  let t = 0;
  for (const n of NETWORK_ORDER) t += w.util.nets[n].totals.city * NETWORKS[n].cityPrice;
  return t;
}

/** "12F–20F" for the floors running short on this network, or '' when none are. */
export function shortFloors(w: World, n: Network): string {
  const ls = [...w.util.nets[n].short.entries()].filter(([, v]) => v > 0.01).map(([l]) => l).sort((a, b) => a - b);
  if (!ls.length) return '';
  return ls[0] === ls[ls.length - 1] ? levelName(ls[0]) : `${levelName(ls[0])}–${levelName(ls[ls.length - 1])}`;
}

/** Every floor on your own power, water and data (the 5★ "Utility networks" goal). */
export function selfSufficient(w: World): { met: boolean; progress: number; text: string } {
  let need = 0, own = 0;
  const missing: string[] = [];
  for (const n of NETWORK_ORDER) {
    const t = w.util.nets[n].totals;
    need += t.demand; own += t.own;
    if (t.demand > 0 && t.own < t.demand - 0.01) missing.push(NETWORKS[n].name.toLowerCase());
  }
  const progress = need > 0 ? own / need : 0;
  return { met: need > 0 && !missing.length, progress, text: missing.length ? `${Math.round(progress * 100)}% own supply · short on ${missing.join(', ')}` : 'All your own' };
}

/**
 * How much likelier a power cut is than usual (× its chance), and why, from the state of the supply:
 * floors running short make cuts likelier, a Substation running flat out more so, and every floor on
 * your own supply makes them rarer. During an old tower's grace period it's never worse than usual.
 */
export function cutRisk(w: World): { mul: number; why: string } {
  const p = w.util.nets.power.totals, R = UTILITIES.CUT_RISK;
  if (p.demand < 0.01) return { mul: 1, why: 'Normal' };
  let mul = 1, why = 'Normal';
  if (p.short > 0.01) {
    mul = 1 + (R.SHORT_MAX - 1) * Math.min(1, (p.short / p.demand) * 3);
    why = `Higher: floors running short of power (${shortFloors(w, 'power')})`;
  } else if (p.city < 0.01) {
    mul = R.SELF;
    why = 'Lower: every floor is on your own supply';
  }
  const flat = [...w.rooms.values()].some((r) => r.kind === 'substation' && (w.util.nets.power.load.get(r.id) ?? 0) >= supplyOf(w, r, PLANTS.substation!) * R.FLAT_OUT_LOAD);
  if (flat) {
    mul *= R.FLAT_OUT;
    why = mul > 1 ? (p.short > 0.01 ? `${why}, and a Substation running flat out` : 'Higher: a Substation is running flat out') : `${why}, though a Substation is running flat out`;
  }
  if (inGrace(w) && mul > 1) return { mul: 1, why: 'Normal (for now: your tower is still in its grace period)' };
  return { mul, why };
}

/** Lift cars a Backup Generator keeps going in a power cut (more with a bigger tank or a second engine). */
export const generatorCars = (r: Room) => Math.round(UTILITIES.GENERATOR.CARS * upg.mul(r, 'output') * structure.wearMul(r));

/** Lifts in the tower, and how many a Backup Generator keeps going in a power cut. */
export function liftsBacked(w: World): { backed: number; lifts: number } {
  let lifts = 0;
  for (const t of w.transports.values()) if (TRANSPORT[t.kind].isLift) lifts++;
  return { backed: w.util.backup.size, lifts };
}

/** A Backup Generator's job, for the inspector: the floors it reaches and the lifts and cars it backs. */
export function generatorInfo(w: World, r: Room): { lo: number; hi: number; lifts: number; cars: number; outOfReach: number } {
  const G = UTILITIES.GENERATOR;
  let lifts = 0, cars = 0, outOfReach = 0;
  for (const [trId, gid] of w.util.backup) {
    if (gid !== r.id) continue;
    lifts++; cars += w.transports.get(trId)?.cars ?? 0;
  }
  for (const t of w.transports.values()) if (TRANSPORT[t.kind].isLift && !w.util.backup.has(t.id)) outOfReach++;
  return { lo: r.level - G.DOWN, hi: r.level + G.UP, lifts, cars, outOfReach };
}

/** One advisor line a day while anything runs short (or the grace period is ending). */
export function advise(w: World) {
  const parts: string[] = [];
  for (const n of NETWORK_ORDER) {
    const f = shortFloors(w, n);
    if (f) parts.push(`${NETWORKS[n].name.toLowerCase()} on ${f}`);
  }
  if (!parts.length) return;
  const grace = inGrace(w) ? ` Shortages start to bite in ${Math.max(1, Math.ceil((w.utilGrace - w.t) / DAY))} day${Math.ceil((w.utilGrace - w.t) / DAY) === 1 ? '' : 's'}.` : '';
  w.notify('warn', `Running short of ${parts.join('; ')}. The city's supply only reaches ${levelName(UTILITIES.CITY_REACH)}: build a Substation, Water Tanks & Pumps or a Comms Room (Build → Utilities) within reach of those floors.${grace}`);
}

/** A plant room's job, for the inspector. */
export function plantInfo(w: World, r: Room): { network: Network; supply: number; used: number; lo: number; hi: number } | null {
  const p = plantOf(r.kind);
  if (!p) return null;
  const [lo, hi] = reachOf(w, r, p);
  return { network: p.network, supply: supplyOf(w, r, p), used: w.util.nets[p.network].load.get(r.id) ?? 0, lo, hi };
}
