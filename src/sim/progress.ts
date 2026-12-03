/**
 * Progress: XP, levels and what's unlocked (numbers and the ladder in data/levels.ts).
 *
 * - XP only goes up. `w.level` is the highest level whose XP is reached and whose star the tower
 *   has; it's worked out again after every XP gain and promotion, and each new level is announced.
 * - What you can build: anything opened by your level. Towers from before levels (`legacyStars`)
 *   also keep everything their star opened under the old rules.
 * - Systems that switch on with a star (`has`): emergencies, rubbish, shortages and so on.
 * - `w.sandbox` (tests and the dev sandbox) opens everything and switches every system on.
 */
import { CRIME_WAVE_MUL, FEATURE_STAR, LEVELS, XP, type Feature, type LevelDef, type Unlock } from '../data/levels';
import { ROOMS, type RoomKind } from '../data/rooms';
import { TRANSPORT, type TransportKind } from '../data/transport';
import type { World } from './world';

const isRoom = (k: Unlock): k is RoomKind => k in ROOMS;
export const unlockName = (k: Unlock) => (isRoom(k) ? ROOMS[k].name : TRANSPORT[k as TransportKind].name);

const LEVEL_OF = new Map<Unlock, number>();
for (const L of LEVELS) for (const k of L.unlocks) LEVEL_OF.set(k, L.level);

export const maxLevel = () => LEVELS[LEVELS.length - 1].level;
export const levelDef = (n: number): LevelDef | undefined => LEVELS[n - 1];

/** The level that opens this room or transport (anything not on the ladder: the first level of its old star). */
export function unlockLevel(k: Unlock): number {
  const n = LEVEL_OF.get(k);
  if (n !== undefined) return n;
  const star = isRoom(k) ? ROOMS[k].unlockStar : TRANSPORT[k as TransportKind].unlockStar;
  return LEVELS.find((L) => L.star === star)?.level ?? 1;
}

/** Can this be built yet? */
export function unlocked(w: World, k: Unlock): boolean {
  if (w.sandbox) return true;
  if (unlockLevel(k) <= w.level) return true;
  const old = isRoom(k) ? ROOMS[k].unlockStar : TRANSPORT[k as TransportKind].unlockStar;
  return w.legacyStars > 0 && old <= w.legacyStars;
}

/** Why it can't be built yet ("Unlocks at level 7"), or undefined. */
export function lockReason(w: World, k: Unlock): string | undefined {
  if (unlocked(w, k)) return undefined;
  const n = unlockLevel(k);
  const L = levelDef(n);
  return L?.starUp ? `Unlocks at ★${L.star} (level ${n})` : `Unlocks at level ${n}`;
}

/** Is this system switched on yet? */
export const has = (w: World, f: Feature) => w.sandbox || w.stars >= FEATURE_STAR[f];

/** Bar trouble and thefts: how much more often they come at this star (by the real star, even in the sandbox). */
export const crimeWave = (w: World) => (w.stars >= FEATURE_STAR.crimeWave ? CRIME_WAVE_MUL : 1);

/** The highest level the tower's XP and star allow. */
export function levelFor(xp: number, stars: number): number {
  let n = 1;
  for (const L of LEVELS) {
    if (L.star > stars || L.xp > xp) break;
    n = L.level;
  }
  return n;
}

/** The XP that fills a whole tier: what a tower from before levels starts with at its star. */
export function tierXp(stars: number): number {
  let xp = 0;
  for (const L of LEVELS) if (L.star <= stars) xp = L.xp;
  return xp;
}

/** Where the level bar is: progress to the next level, or waiting for a promotion. */
export function bar(w: World): { level: number; next?: LevelDef; progress: number; xpIn: number; xpNeed: number; waitingForStar?: number } {
  const cur = levelDef(w.level)!;
  const next = levelDef(w.level + 1);
  if (!next) return { level: w.level, progress: 1, xpIn: 0, xpNeed: 0 };
  if (next.star > w.stars) return { level: w.level, next, progress: 1, xpIn: 0, xpNeed: 0, waitingForStar: next.star };
  const need = next.xp - cur.xp;
  const got = Math.max(0, Math.min(need, w.xp - cur.xp));
  return { level: w.level, next, progress: need > 0 ? got / need : 1, xpIn: got, xpNeed: need };
}

/** Work out the level again and announce each new one. */
export function check(w: World) {
  const n = levelFor(w.xp, w.stars);
  while (w.level < n) {
    w.level++;
    const L = levelDef(w.level)!;
    w.stateVersion++;
    // a star's first level is announced by the promotion itself
    if (!L.starUp) {
      const names = L.unlocks.map(unlockName);
      // the level-up card says it on screen; the log keeps a note
      w.notify('good', `Level ${L.level}!${names.length ? ` New: ${names.join(', ')}.` : ''}`, { toast: false });
      w.emit('levelUp', L.level);
    }
  }
}

/** Earn XP (with a word on what for, shown by the level bar). */
export function gain(w: World, amount: number, why: string) {
  if (amount <= 0) return;
  w.xp += Math.round(amount);
  w.lastXp = { amount: Math.round(amount), why, t: w.t };
  check(w);
}

/** The first of each kind of room or transport built earns XP. */
export function built(w: World, k: Unlock) {
  if (w.builtKinds.has(k)) return;
  w.builtKinds.add(k);
  gain(w, XP.FIRST_BUILD, `First ${unlockName(k)}`);
}

/** At midnight: XP for the day's profit and visitors. */
export function endOfDay(w: World, profit: number, visitors: number) {
  const fromProfit = Math.min(XP.PROFIT_MAX, Math.max(0, Math.floor(profit / XP.PROFIT_PER)));
  const fromVisitors = Math.floor(visitors / XP.VISITORS_PER);
  gain(w, fromProfit + fromVisitors, 'The day\'s profit and visitors');
}

/** A tower from before levels: a full tier of XP for its star, and everything its star opened stays open. */
export function migrate(w: World) {
  w.legacyStars = w.stars;
  w.xp = tierXp(w.stars);
  w.level = levelFor(w.xp, w.stars);
  for (const r of w.rooms.values()) w.builtKinds.add(r.kind);
  for (const t of w.transports.values()) w.builtKinds.add(t.kind);
}
