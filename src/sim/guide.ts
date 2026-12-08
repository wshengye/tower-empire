/**
 * Food quality and the Brass Spoon Guide: every café, restaurant and bar has a quality score; from
 * ★2 an anonymous inspector visits one now and then (as an event card), and awards or takes away
 * spoons. Numbers are in data/guide.ts; what each vendor level brings is in data/brands.ts.
 */
import { GUIDE } from '../data/guide';
import { CHEF_FIRST, CHEF_LAST } from '../data/brands';
import { XP } from '../data/levels';
import type { RoomKind } from '../data/rooms';
import { DAY } from './time';
import { hash } from './rng';
import type { Room } from './types';
import type { World } from './world';
import * as brands from './brands';
import * as business from './business';
import * as cleaning from './cleaning';
import * as progress from './progress';
import * as units from './units';

export interface GuideVisit {
  t: number; roomId: number; name: string; kind: RoomKind;
  /** The inspector's score on the day, and spoons before and after. */
  score: number; before: number; after: number;
}
export interface GuideState {
  /** When the next inspection is due (0 = the guide hasn't started on this tower). */
  nextT: number;
  history: GuideVisit[];
}

export const fresh = (): GuideState => ({ nextT: 0, history: [] });
export const fromSave = (d?: Partial<GuideState>): GuideState => ({ nextT: d?.nextT ?? 0, history: (d?.history ?? []).map((v) => ({ ...v })) });
export const isDefault = (s: GuideState) => !s.nextT && !s.history.length;

export const isOpen = (w: World) => w.stars >= GUIDE.OPEN_STAR;
export const spoonsOf = (r: Room) => r.brand?.spoons ?? 0;
export const spoonText = (n: number) => GUIDE.ICON.repeat(n);
export const spoonWord = (n: number) => `${n} ${GUIDE.SPOON}${n === 1 ? '' : 's'}`;

// ───────────────────────── quality ─────────────────────────
export interface QualityPart { label: string; value: number }

/** Food quality with the reasons (cafés, restaurants and bars that are trading). */
export function qualityParts(w: World, r: Room): { total: number; parts: QualityPart[] } {
  const parts: QualityPart[] = [];
  const lv = brands.levelDef(r);
  const run = business.isRun(r);
  if (run) {
    parts.push({ label: 'Base', value: GUIDE.RUN_BASE });
    const team = business.staffOf(w, r.id);
    if (team.length) {
      const sk = team.reduce((t, s) => t + s.skill, 0) / team.length;
      parts.push({ label: `Your staff (skill ${sk.toFixed(1)})`, value: Math.round(GUIDE.RUN_PER_SKILL * (sk - 1)) });
      const def = business.bizDef(r);
      const support = def?.roles.find((rd) => rd.rate === 0 && team.some((s) => s.role === rd.id));
      if (support) parts.push({ label: `A ${support.name.toLowerCase()} on the team`, value: GUIDE.RUN_SUPPORT });
    } else parts.push({ label: 'Nobody in the kitchen', value: -20 });
    const d = r.bizY && r.bizY.served + r.bizY.lost > 0 ? r.bizY : r.biz;
    if (d && d.lost > 0) parts.push({ label: 'Customers turned away (rushed service)', value: -Math.round(GUIDE.TURNED_AWAY * d.lost / (d.served + d.lost)) });
  } else if (lv) {
    parts.push({ label: `${brands.levelName(r)} kitchen`, value: lv.quality });
    if (r.brand?.flair) parts.push({ label: r.brand.flair > 0 ? 'A chef with flair' : 'An off-day kitchen', value: r.brand.flair });
  } else parts.push({ label: 'Base', value: 55 });
  // a kitchen upgrade adds its own `quality`; any other that improves prices or happiness adds GUIDE.UPGRADE
  const ups = units.installed(r).filter((u) => u.quality || u.price || u.sat);
  if (ups.length) parts.push({ label: `Upgrades (${ups.length})`, value: ups.reduce((t, u) => t + (u.quality ?? GUIDE.UPGRADE), 0) });
  const dirt = cleaning.roomPenalty(r.dirt ?? 0);
  if (dirt) parts.push({ label: 'Not very clean', value: -Math.round(dirt * GUIDE.DIRT * (run ? 1 : brands.fussy(r))) });
  if (r.custMood !== undefined && r.custMood < 85 && !run) parts.push({ label: 'Customers arrive fed up', value: -Math.round((85 - r.custMood) * GUIDE.MOOD) });
  for (const m of w.incidents.mods) if (m.kind === 'quality' && m.roomId === r.id && m.until > w.t) parts.push({ label: m.label, value: m.value });
  const total = Math.max(0, Math.min(100, parts.reduce((t, p) => t + p.value, 0)));
  return { total, parts };
}

/** Quality as worked out on the hour (or now, if it hasn't been yet). */
export function quality(w: World, r: Room): number {
  return r.quality ?? qualityParts(w, r).total;
}

/** How much more often customers choose this place: vendor level, food quality and spoons. */
export function pull(w: World, r: Room): number {
  if (!r.brand) return 1;
  const lv = brands.levelDef(r)?.pull ?? 1;
  const q = brands.isFood(r.kind) ? 1 - GUIDE.QUALITY_PULL / 2 + GUIDE.QUALITY_PULL * quality(w, r) / 100 : 1;
  return lv * q * (1 + GUIDE.PULL_PER_SPOON * spoonsOf(r));
}

/** Fair prices at a place you run go up with its spoons. */
export function pricePart(r: Room): { label: string; value: number } | null {
  const n = spoonsOf(r);
  return n ? { label: spoonWord(n), value: GUIDE.PRICE_PER_SPOON * n } : null;
}

// ───────────────────────── inspections ─────────────────────────
/** Food places an inspector might visit, and how likely each is. */
function candidates(w: World): { v: Room; wt: number }[] {
  const out: { v: Room; wt: number }[] = [];
  for (const r of w.rooms.values()) {
    if (!brands.isFood(r.kind) || r.status === 'vacant' || r.noAccess || !r.brand) continue;
    const n = spoonsOf(r);
    const q = quality(w, r);
    if (q < GUIDE.CONSIDER && !n) continue;
    const since = r.brand.inspectedT === undefined ? Infinity : (w.t - r.brand.inspectedT) / DAY;
    let wt = since === Infinity ? 2 : since > GUIDE.REVISIT_DAYS ? (n ? 3 : 1) : n ? 0.1 : 0.3;
    wt *= 0.5 + q / 100;
    out.push({ v: r, wt });
  }
  return out;
}

/** The place the next inspector will visit (null if none is worth it). */
export function pick(w: World): Room | null {
  const c = candidates(w);
  const total = c.reduce((t, x) => t + x.wt, 0);
  if (total <= 0) return null;
  let x = w.rng.next() * total;
  for (const k of c) { x -= k.wt; if (x <= 0) return k.v; }
  return c[c.length - 1].v;
}

/** Is an inspection due? (It comes as the next event card.) */
export function due(w: World): boolean {
  return isOpen(w) && w.guide.nextT > 0 && w.t >= w.guide.nextT && candidates(w).length > 0;
}

/** The inspection card went out: book the next one. */
export function scheduled(w: World) {
  w.guide.nextT = w.t + w.rng.range(GUIDE.EVERY_DAYS[0], GUIDE.EVERY_DAYS[1]) * DAY;
}

/** Each game hour: work out food quality, and start the guide once the tower reaches its star rank. */
export function hourly(w: World) {
  for (const r of w.rooms.values()) {
    if (!brands.isFood(r.kind) || r.status === 'vacant') { if (r.quality !== undefined) r.quality = undefined; continue; }
    r.quality = qualityParts(w, r).total;
  }
  if (isOpen(w) && !w.guide.nextT) w.guide.nextT = w.t + GUIDE.FIRST_DAYS * DAY;
}

/** The inspector's verdict, with `boost` from how the player prepared. Returns lines for the result. */
export function inspect(w: World, r: Room, boost: number): { lines: string[]; delta: number } {
  if (!r.brand || r.status === 'vacant') return { lines: ['The place had closed before the inspector came'], delta: 0 };
  const q = qualityParts(w, r).total;
  const score = Math.round(Math.max(0, Math.min(100, q + boost + (r.brand.prep ?? 0) + w.rng.range(-GUIDE.LUCK, GUIDE.LUCK))));
  const before = spoonsOf(r);
  const earned = GUIDE.THRESHOLDS.filter((t) => score >= t).length;
  let after = before;
  if (earned > before) after = before + 1;
  else if (before > 0 && score < GUIDE.THRESHOLDS[before - 1] - GUIDE.KEEP_MARGIN) after = before - 1;
  r.brand.spoons = after;
  r.brand.inspectedT = w.t;
  r.brand.prep = undefined;
  w.guide.history.push({ t: w.t, roomId: r.id, name: r.brand.name, kind: r.kind, score, before, after });
  if (w.guide.history.length > 30) w.guide.history.shift();
  w.version++; // the sign shows its spoons
  const need = GUIDE.THRESHOLDS[Math.min(before, 2)];
  if (after > before) {
    w.reputation = Math.min(100, w.reputation + GUIDE.REP_PER_SPOON * after);
    progress.gain(w, GUIDE.XP_PER_SPOON * after + XP.EVENT, `${GUIDE.SPOON} for ${r.brand.name}`);
    return { lines: [`${spoonText(after)} ${after === 1 ? 'Its first' : 'Another'} ${GUIDE.SPOON}! ${spoonWord(after)} now (scored ${score})`, `Reputation +${GUIDE.REP_PER_SPOON * after}`], delta: after - before };
  }
  if (after < before) {
    w.reputation = Math.max(0, w.reputation - GUIDE.REP_PER_SPOON);
    return { lines: [`Lost a ${GUIDE.SPOON}: ${after ? `${spoonWord(after)} left` : 'none left'} (scored ${score}; ${GUIDE.THRESHOLDS[before - 1]} keeps it)`, `Reputation −${GUIDE.REP_PER_SPOON}`], delta: after - before };
  }
  if (before > 0) return { lines: [`Kept ${spoonWord(before)} ${spoonText(before)} (scored ${score})`], delta: 0 };
  return { lines: [`No spoon this time (scored ${score}; ${need} needed)`], delta: 0 };
}

/** A scandal: the place loses a spoon straight away (if it has one). */
export function loseSpoon(w: World, r: Room): string | null {
  const n = spoonsOf(r);
  if (!n || !r.brand) return null;
  r.brand.spoons = n - 1;
  w.reputation = Math.max(0, w.reputation - GUIDE.REP_PER_SPOON);
  w.version++;
  return `${r.brand.name} lost a ${GUIDE.SPOON}`;
}

/** A chef's name for a card about this room, the same all day (so the text and the result agree). */
export function chefFor(w: World, r?: Room): string {
  const k = Math.floor(w.t / DAY) * 31 + (r?.id ?? 7);
  return `${CHEF_FIRST[Math.floor(hash(k) * CHEF_FIRST.length)]} ${CHEF_LAST[Math.floor(hash(k * 3 + 1) * CHEF_LAST.length)]}`;
}

/** Spooned places, most spoons first. */
export function spooned(w: World): Room[] {
  return [...w.rooms.values()].filter((r) => spoonsOf(r) > 0).sort((a, b) => spoonsOf(b) - spoonsOf(a) || a.level - b.level);
}
