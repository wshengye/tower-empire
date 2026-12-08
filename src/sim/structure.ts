/**
 * Structure & ageing (numbers in data/structure.ts):
 *  - Outrigger Trusses: the frame rises SPAN floors above the street or the last truss; floors past
 *    that sway. A truss's floor is a plant floor (more supply and reach for plant rooms there).
 *  - The Wind Damper: a tower over DAMPER.FROM floors needs one near its top, or its upper floors
 *    sway in the wind (and its lifts slow in storms).
 *  - Wear: rooms age each day and people notice once they look tired; refurbishing makes them new.
 * Each tower (World) has its own frame. Nothing here imports other sim systems except seasons and
 * upgrades, so economy, hotel, utilities … can all read it.
 */
import { AGEING, STRUCTURE, type WearGroup } from '../data/structure';
import { PLANTS } from '../data/utilities';
import { ROOMS, isFunctionRoom, isHome, isHotelRoom, isOffice, isOperated, isTenantRoom, isVenue, type RoomKind } from '../data/rooms';
import { DAY } from './time';
import type { Room, Transport } from './types';
import { levelName, type World } from './world';
import * as seasons from './seasons';
import * as upg from './upgrades';

const S = STRUCTURE, D = STRUCTURE.DAMPER, A = AGEING;

export interface Frame {
  /** Levels of the tower's Outrigger Trusses, low to high (one entry per level). */
  outriggers: number[];
  /** The trusses on each level (their `output` upgrades strengthen the plant floor). */
  byLevel: Map<number, Room[]>;
  /** The highest floor with a room on it. */
  top: number;
  /** Taller than DAMPER.FROM floors? */
  needsDamper: boolean;
  /** The Wind Damper that steadies the top, if one is high enough. */
  damper: Room | null;
  /** Wind Dampers built too low to help (the tower grew past them). */
  lowDampers: Room[];
}

const cache = new WeakMap<World, { key: string; f: Frame }>();

/** The tower's frame: where its trusses are, how tall it is, and whether its top is steadied. */
export function frame(w: World): Frame {
  // building, moving, demolishing and installing upgrades all bump stateVersion; a plant floor's
  // boost reads the trusses' upgrades live (plantFloorBonus), so it's right even mid-install
  const key = `${w.stateVersion}:${w.rooms.size}`;
  const hit = cache.get(w);
  if (hit && hit.key === key) return hit.f;
  const byLevel = new Map<number, Room[]>();
  const dampers: Room[] = [];
  let top = 0;
  for (const r of w.rooms.values()) {
    if (r.level > top) top = r.level;
    if (r.kind === 'outrigger' && r.level >= 1) { const a = byLevel.get(r.level); if (a) a.push(r); else byLevel.set(r.level, [r]); }
    if (r.kind === 'windDamper') dampers.push(r);
  }
  const needsDamper = top > D.FROM;
  let damper: Room | null = null;
  const lowDampers: Room[] = [];
  for (const d of dampers) {
    if (d.level >= top - damperBand(d)) { if (!damper || d.level > damper.level) damper = d; }
    else lowDampers.push(d);
  }
  const f: Frame = { outriggers: [...byLevel.keys()].sort((a, b) => a - b), byLevel, top, needsDamper, damper, lowDampers };
  cache.set(w, { key, f });
  return f;
}

/** How many floors below the top a Wind Damper may stand and still steady it (its upgrades stretch this). */
export const damperBand = (r: Room) => Math.round(D.TOP_BAND * upg.mul(r, 'output'));

/** Still in the grace period an old save gets before swaying counts? */
export const inGrace = (w: World) => w.t < w.structGrace;

// ───────────────────────── swaying ─────────────────────────
/** The last thing holding the frame up below a floor: the highest truss at or below it (0 = the street). */
export function baseOf(w: World, level: number): number {
  let base = 0;
  for (const o of frame(w).outriggers) if (o <= level) base = o; else break;
  return base;
}

/** Floors a level is past the span (0 = steady). */
export function swayAt(w: World, level: number): number {
  if (level < 1) return 0;
  return Math.max(0, level - baseOf(w, level) - S.SPAN);
}

/** Does this floor sway in the wind (a tall tower with no damper near its top)? */
export function windy(w: World, level: number): boolean {
  const f = frame(w);
  return f.needsDamper && !f.damper && level > D.FROM;
}

/** Today's wind, 0 … ~1.6 (by the weather with seasons on; an ordinary day without). */
export const wind = (w: World) => (seasons.on(w) ? D.WIND[seasons.weather(w)] : D.CALM_WIND);

/** People whose comfort swaying spoils: homes, offices, hotel rooms, function rooms. */
const feelsSway = (k: RoomKind) => isTenantRoom(k) || isHotelRoom(k) || isFunctionRoom(k);

/** Lift speed share in a storm for a lift reaching the swaying top of a tower with no damper. */
export function liftWind(w: World, tr: Transport): number {
  if (tr.top <= D.FROM || !seasons.trouble(w) || inGrace(w)) return 1;
  if (seasons.weather(w) !== 'storm' || !windy(w, tr.top)) return 1;
  return D.STORM_LIFT;
}

// ───────────────────────── wear ─────────────────────────
/** Which wear rate a room ages at, or null for rooms that don't wear (steel, staff rooms, lobbies …). */
export function wearGroup(k: RoomKind): WearGroup | null {
  if (isHome(k)) return 'home';
  if (isOffice(k)) return 'office';
  if (isHotelRoom(k)) return 'hotel';
  if (isFunctionRoom(k)) return 'function';
  if (isVenue(k) && !isOperated(k)) return 'venue';
  if (PLANTS[k] || k === 'generator') return 'plant';
  return null;
}

/** 0 (fine) … 1 (worn out): how much of the wear people notice. */
export function wearShare(r: Room): number {
  const v = r.wear ?? 0;
  return v <= A.TIRED_FROM ? 0 : Math.min(1, (v - A.TIRED_FROM) / (100 - A.TIRED_FROM));
}

/** A plant room's or generator's output share left after wear. */
export const wearMul = (r: Room) => 1 - A.PLANT_LOSS * wearShare(r);

export type Condition = 'new' | 'good' | 'tired' | 'worn';
export function condition(r: Room): Condition {
  const v = r.wear ?? 0;
  return v >= A.WORN_FROM ? 'worn' : v >= A.TIRED_FROM ? 'tired' : v >= A.REFURB_FROM ? 'good' : 'new';
}
export const CONDITION_NAME: Record<Condition, string> = { new: 'Like new', good: 'Good', tired: 'A bit tired', worn: 'Worn out' };

/** A day of wear (or `days` of it, away). `away` counts yesterday's customers (today's are unknown). */
export function age(w: World, days = 1, away = false) {
  for (const r of w.rooms.values()) {
    const g = wearGroup(r.kind);
    if (!g) continue;
    let d = A.WEAR_PER_DAY[g];
    const idle = r.closed || ((isTenantRoom(r.kind) || g === 'venue') && r.status === 'vacant' && r.mode !== 'run');
    if (idle) d *= A.VACANT_MUL;
    d += (away ? r.customersYesterday : r.customersToday) * A.PER_CUSTOMER;
    r.wear = Math.min(100, (r.wear ?? 0) + d * days);
  }
}

export function refurbCost(r: Room): number {
  return Math.round(Math.max(A.REFURB_MIN, ROOMS[r.kind].cost * A.REFURB_SHARE * ((r.wear ?? 0) / 100)));
}

export function cannotRefurbish(w: World, r: Room): string | null {
  if (!wearGroup(r.kind)) return 'This room doesn\'t wear out';
  if ((r.wear ?? 0) < A.REFURB_FROM) return 'Still like new';
  if (refurbCost(r) > w.funds) return 'Not enough funds';
  return null;
}

/** Refurbish: pay, and the room is like new (its tenants are pleased for a while). Null, or why not. */
export function refurbish(w: World, r: Room): string | null {
  const why = cannotRefurbish(w, r);
  if (why) return why;
  w.charge(refurbCost(r), 'Refurbishing');
  r.wear = 0;
  r.refurbT = w.t + A.FRESH_DAYS * DAY;
  w.afterRefurbish(r);
  return null;
}

// ───────────────────────── plant floors ─────────────────────────
/** Extra supply share for plant rooms on this level (0 if it isn't a plant floor). */
export function plantFloorBonus(w: World, level: number): number {
  const os = frame(w).byLevel.get(level);
  if (!os) return 0;
  let best = 0;
  for (const o of os) best = Math.max(best, S.PLANT_FLOOR_OUTPUT + upg.bonus(o, 'output'));
  return best;
}
export const isPlantFloor = (w: World, level: number) => frame(w).byLevel.has(level);
/** A plant room's supply multiplier from its floor and its wear. */
export const plantMul = (w: World, r: Room) => (1 + plantFloorBonus(w, r.level)) * wearMul(r);
/** Extra floors of reach, up and down, for a plant room on a plant floor. */
export const plantReachExtra = (w: World, level: number) => (isPlantFloor(w, level) ? S.PLANT_FLOOR_REACH : 0);

// ───────────────────────── what people feel ─────────────────────────
export function satParts(w: World, r: Room): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = [];
  if (feelsSway(r.kind) && !inGrace(w)) {
    const past = swayAt(w, r.level);
    if (past > 0) {
      const v = Math.round(Math.min(S.SWAY_MAX, past * S.SWAY_PER_FLOOR));
      if (v) out.push({ label: `The floor sways (${past} floor${past === 1 ? '' : 's'} past the last Outrigger Truss)`, value: -v });
    }
    if (windy(w, r.level)) {
      const v = Math.round(D.SAT * wind(w));
      if (v) out.push({ label: seasons.on(w) && seasons.weather(w) === 'storm' ? 'Swaying in the storm (no Wind Damper)' : 'Swaying in the wind (no Wind Damper)', value: -v });
    }
  }
  if (wearGroup(r.kind) && wearGroup(r.kind) !== 'plant') {
    const v = Math.round(A.WEAR_SAT * wearShare(r));
    if (v) out.push({ label: condition(r) === 'worn' ? 'Worn out: needs refurbishing' : 'Looking a bit tired', value: -v });
    if (r.refurbT !== undefined && r.refurbT > w.t) out.push({ label: 'Just refurbished', value: A.FRESH_SAT });
  }
  return out;
}

// ───────────────────────── the advisor ─────────────────────────
export interface SwayRun { lo: number; hi: number; base: number }
/** Runs of floors with people on them that sway past the span. */
export function swayingFloors(w: World): SwayRun[] {
  const levels = new Set<number>();
  for (const r of w.rooms.values()) if (feelsSway(r.kind) && swayAt(w, r.level) > 0) levels.add(r.level);
  const sorted = [...levels].sort((a, b) => a - b);
  const runs: SwayRun[] = [];
  for (const l of sorted) {
    const base = baseOf(w, l), last = runs[runs.length - 1];
    if (last && last.base === base) last.hi = l;
    else runs.push({ lo: l, hi: l, base });
  }
  return runs;
}

const lastWorn = new WeakMap<World, number>();

export function advise(w: World) {
  const grace = inGrace(w) ? ` It starts to count in ${Math.max(1, Math.ceil((w.structGrace - w.t) / DAY))} days.` : '';
  const runs = swayingFloors(w);
  if (runs.length) {
    const r = runs[0];
    w.notify('warn', `${r.lo === r.hi ? levelName(r.lo) + ' sways' : `${levelName(r.lo)}–${levelName(r.hi)} sway`}: more than ${S.SPAN} floors above ${r.base ? `the Outrigger Truss on ${levelName(r.base)}` : 'the street'}. Build an Outrigger Truss (Build → Utilities) on or below ${levelName(r.base + S.SPAN)}.${grace}`, { focus: { level: r.lo, x: w.lot.x0 + 4 } });
  }
  const f = frame(w);
  if (f.needsDamper && !f.damper && [...w.rooms.values()].some((r) => feelsSway(r.kind) && r.level > D.FROM)) {
    w.notify('warn', `Your tower is over ${D.FROM} floors: the floors above ${levelName(D.FROM)} sway in the wind${f.lowDampers.length ? ', and your Wind Damper is too far below the top' : ''}. Build a Wind Damper on ${levelName(Math.max(1, f.top - D.TOP_BAND))} or higher.${grace}`, { focus: { level: f.top, x: w.lot.x0 + 4 } });
  }
  const worn = [...w.rooms.values()].filter((r) => wearGroup(r.kind) && (r.wear ?? 0) >= A.WORN_FROM).sort((a, b) => (b.wear ?? 0) - (a.wear ?? 0));
  if (worn.length > (lastWorn.get(w) ?? 0)) {
    const r = worn[0];
    w.notify('info', `${worn.length} room${worn.length > 1 ? 's are' : ' is'} worn out (most: ${ROOMS[r.kind].name} on ${levelName(r.level)}). Refurbish ${worn.length > 1 ? 'them from their panels' : 'it from its panel'}: people there are losing patience.`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
  }
  lastWorn.set(w, worn.length);
}
