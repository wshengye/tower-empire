/**
 * The tutorial coach: which first steps the tower has met, where the coach suggests building next
 * (the outline on the tower), the clock waiting on a brand-new tower, the grand opening, and when
 * each later tip has turned up. Steps tick themselves off in any order and stay ticked. Texts and
 * numbers live in data/tutorial.ts.
 */
import { XP } from '../data/levels';
import * as progress from './progress';
import * as cleaning from './cleaning';
import * as waste from './waste';
import * as pets from './pets';
import { TIP_RULES, TIPS, TUTORIAL, type Goal, type GoalId, type TipId } from '../data/tutorial';
import { ROOMS, isHome, isOffice, isVenue, type RoomKind } from '../data/rooms';
import { TRANSPORT } from '../data/transport';
import { at, dayOf, hourOf, DAY, HOUR, MIN } from './time';
import type { Check } from './world';
import type { Room, Transport, TutorialState } from './types';
import type { World } from './world';

/** A fresh step list for a new tower. */
export const freshState = (): TutorialState => ({ done: [] });

/** Is the coach showing (started, not skipped or closed)? */
export const active = (w: World): boolean => !!w.tutorial && !w.tutorial.closed;

/** Has the tower met this step right now? ('rank' is ticked by the UI when Rank is opened.) */
function met(w: World, id: GoalId): boolean {
  const rooms = [...w.rooms.values()];
  switch (id) {
    case 'lobby':
      return lobbyTiles(w) >= TUTORIAL.LOBBY_TILES;
    case 'office':
      return rooms.some((r) => isOffice(r.kind));
    case 'connect':
      // an office or home above the ground that people can reach
      return rooms.some((r) => (isOffice(r.kind) || isHome(r.kind)) && r.level !== 0 && !r.noAccess);
    case 'tenant':
      return rooms.some((r) => (isOffice(r.kind) || isHome(r.kind)) && r.status === 'occupied');
    case 'home':
      return rooms.some((r) => isHome(r.kind));
    case 'venue':
      return rooms.some((r) => isVenue(r.kind) && !r.noAccess);
    case 'profit':
      return w.stats.some((s) => s.income > s.expenses);
    case 'rank':
      return false;
  }
}

const lobbyTiles = (w: World) => [...w.rooms.values()].filter((r) => r.kind === 'lobby' && r.level === 0).reduce((n, r) => n + r.w, 0);

/** Tick these steps (newly met), with one notice saying what's next. */
function tick(w: World, ids: GoalId[], quiet = false) {
  const s = w.tutorial;
  if (!s) return;
  const fresh = ids.filter((id) => !s.done.includes(id));
  if (!fresh.length) return;
  s.done.push(...fresh);
  // each step pays XP once per tower, and not when the coach is shown again on a tower that's already done it
  const pay = quiet ? [] : fresh.filter((id) => !s.rewarded?.includes(id));
  if (pay.length) { s.rewarded = [...(s.rewarded ?? []), ...pay]; progress.gain(w, XP.GOAL * pay.length, pay.length > 1 ? 'Steps done' : 'Step done'); }
  const next = current(w);
  if (!next) {
    s.finished = true;
    // shown again on a tower that had done it all (or already had its grand opening): no second one
    if (quiet || s.opened) {
      s.closed = true; s.opened = true;
      if (!quiet) w.notify('good', 'Getting started: all done!');
    } else {
      s.opening = openingTime(w);
      w.notify('good', s.opening <= w.t ? 'Getting started: all done! Time for your grand opening.' : `Getting started: all done! Your grand opening is ${openingWhen(w)}.`);
    }
  } else if (!quiet) {
    const names = fresh.map((id) => goal(id)?.title).join(', ');
    w.notify('good', `${fresh.length > 1 ? 'Steps' : 'Step'} done: ${names}. Next: ${next.title.charAt(0).toLowerCase()}${next.title.slice(1)}.`);
  }
  w.stateVersion++;
  w.emit('changed');
}

/** Check every unticked step. Called after each build and every second or so while the game runs. */
export function update(w: World, quiet = false) {
  const s = w.tutorial;
  if (!s || s.closed || s.finished) return;
  tick(w, TUTORIAL.GOALS.filter((g) => !s.done.includes(g.id) && met(w, g.id)).map((g) => g.id), quiet);
}

/** The UI saw something a step asks for (e.g. the Rank panel was opened). */
export function seen(w: World, id: GoalId) {
  if (active(w) && !w.tutorial!.finished) tick(w, [id]);
}

export const goal = (id: GoalId): Goal | undefined => TUTORIAL.GOALS.find((g) => g.id === id);

/** The first step not yet ticked, or null when all are done. */
export function current(w: World): Goal | null {
  const done = w.tutorial?.done ?? [];
  return TUTORIAL.GOALS.find((g) => !done.includes(g.id)) ?? null;
}

export const doneCount = (w: World): number => TUTORIAL.GOALS.filter((g) => w.tutorial?.done.includes(g.id)).length;

/** Are the steps a first tower must do (lobby, office, lift) all done? */
export const requiredDone = (w: World): boolean => TUTORIAL.GOALS.every((g) => !g.required || !!w.tutorial?.done.includes(g.id));

/** Can the player skip the coach? On their first tower only once the required steps are done. */
export const canSkip = (w: World, firstTower: boolean): boolean => !firstTower || requiredDone(w);

/**
 * Does the clock wait? On a brand-new tower (the first day, nobody moved in yet) it waits until the
 * floors are connected, so the first morning isn't lost while the player reads and builds.
 */
export function holdsClock(w: World): boolean {
  const s = w.tutorial;
  if (!TUTORIAL.HOLD_CLOCK || !s || s.closed || s.finished || s.done.includes('connect') || dayOf(w.t) > 0) return false;
  for (const r of w.rooms.values()) if (r.status === 'occupied' && (isOffice(r.kind) || isHome(r.kind))) return false;
  return true;
}

/** Skip or close the coach. */
export function close(w: World) {
  if (!w.tutorial) return;
  w.tutorial.closed = true;
  w.stateVersion++;
  w.emit('changed');
}

/** Show the coach from the start (Menu): steps the tower already meets tick straight away, quietly. */
export function restart(w: World) {
  const rewarded = [...(w.tutorial?.rewarded ?? []), ...(w.tutorial?.done ?? [])];
  const opened = !!w.tutorial?.opened;
  w.tutorial = { ...freshState(), rewarded: [...new Set(rewarded)], opened: opened || undefined };
  update(w, true);
  w.stateVersion++;
  w.emit('changed');
}

/** Towers saved before the grand opening existed that had finished every step: nothing more to show. */
export function migrate(s: TutorialState | undefined) {
  if (s?.finished && s.opening === undefined && !s.opened) { s.opened = true; s.closed = true; }
}

// ───────────────────────── grand opening ─────────────────────────

/** Straight away in the daytime, otherwise the next morning. */
function openingTime(w: World): number {
  const h = hourOf(w.t), [a, b] = TUTORIAL.OPENING.DAY_HOURS;
  if (h >= a && h < b) return w.t;
  return at(dayOf(w.t) + (h >= b ? 1 : 0), TUTORIAL.OPENING.NEXT_HOUR);
}

/** "tomorrow at 10:00", or "at 10:00 this morning" just after midnight. */
export function openingWhen(w: World): string {
  const at10 = `${TUTORIAL.OPENING.NEXT_HOUR}:00`;
  return dayOf(w.tutorial?.opening ?? w.t) > dayOf(w.t) ? `tomorrow at ${at10}` : `at ${at10} this morning`;
}

/** Is the ribbon waiting to be cut? */
export function openingDue(w: World): boolean {
  const s = w.tutorial;
  return !!s && !!s.finished && !s.opened && !s.closed && s.opening !== undefined && w.t >= s.opening;
}

/** Is the grand opening coming (all steps done, ribbon not cut yet)? */
export const openingSoon = (w: World): boolean => !!w.tutorial?.finished && !w.tutorial.opened && !w.tutorial.closed && w.tutorial.opening !== undefined;

/** Where the ribbon goes: the middle of the ground-floor lobby (tiles), or null with no lobby. */
export function ribbonSpot(w: World): { x: number; level: number } | null {
  const span = lobbySpan(w);
  return span ? { x: (span[0] + span[1]) / 2, level: 0 } : null;
}

/** Cut the ribbon: the city's gift, a crowd of first-day visitors on the way, and the coach is done. */
export function cutRibbon(w: World): boolean {
  const s = w.tutorial;
  if (!s || !openingDue(w)) return false;
  const O = TUTORIAL.OPENING;
  s.opened = true;
  s.closed = true;
  s.crowd = O.CROWD;
  s.crowdNext = w.t;
  w.funds += O.GIFT;
  w.income('Grand opening gift', O.GIFT);
  w.notify('good', `🎀 ${w.name} is open! The city sent $${O.GIFT.toLocaleString()}, and first-day visitors are on their way. ${TUTORIAL.DONE_TEXT}`);
  w.stateVersion++;
  w.emit('changed');
  return true;
}

/** Is a first-day visitor due now? (The world sends one in, then tells `crowdSent` whether they came.) */
export const crowdDue = (w: World): boolean => !!w.tutorial?.crowd && w.t >= (w.tutorial.crowdNext ?? 0);

/**
 * A first-day visitor came in (or couldn't: nothing open for them yet, so the crowd waits and tries
 * again shortly, for up to a day).
 */
export function crowdSent(w: World, arrived: boolean) {
  const s = w.tutorial;
  if (!s?.crowd) return;
  if (arrived) s.crowd--;
  s.crowdNext = w.t + (arrived ? (TUTORIAL.OPENING.CROWD_HOURS * HOUR) / TUTORIAL.OPENING.CROWD : TUTORIAL.OPENING.RETRY_MIN * MIN);
  if (!s.crowd || w.t > (s.opening ?? w.t) + DAY) { delete s.crowd; delete s.crowdNext; }
}

// ───────────────────────── where to build: the outline ─────────────────────────

/** Something to outline on the tower, in tiles: floors `level`..`level2`, tiles [x0, x1). */
export interface Outline { level: number; level2: number; x0: number; x1: number }

/** The ground-floor lobby's extent [x0, x1), or null when there's none. */
function lobbySpan(w: World): [number, number] | null {
  let a = Infinity, b = -Infinity;
  for (const r of w.rooms.values()) if (r.kind === 'lobby' && r.level === 0) { a = Math.min(a, r.x); b = Math.max(b, r.x + r.w); }
  return a < b ? [a, b] : null;
}

/** The middle tile: of the lobby, or of the lot before there's one. */
function middle(w: World): number {
  const span = lobbySpan(w);
  return Math.floor(span ? (span[0] + span[1]) / 2 : (w.lot.x0 + w.lot.x1) / 2);
}

/** Fine to suggest: it fits (being short of money right now doesn't move the outline). */
const fits = (c: Check) => c.ok || c.reason === 'Not enough funds';

/** The first lift (or stairs) that reaches above the ground. */
function firstLift(w: World): Transport | undefined {
  const all = [...w.transports.values()].filter((t) => t.top > 0 && t.bottom <= 0 && t.kind !== 'escalator');
  return all.find((t) => TRANSPORT[t.kind].isLift) ?? all[0];
}

/** Tiles outward from `from`: from, from+1, from-1, from+2, ... */
function* outward(from: number, max = 40) {
  yield from;
  for (let d = 1; d <= max; d++) { yield from + d; yield from - d; }
}

/** A spot for a room: on the floors the lift serves (next to what's there), else near the middle on floor 1. */
function roomSpot(w: World, kind: RoomKind): Outline | null {
  const tiles = ROOMS[kind].tiles;
  const lift = firstLift(w);
  const mid = middle(w);
  const keepFree = lift ? null : [mid - 1, mid + 1]; // the lift's spot, until there is one
  const clear = (x: number) => !keepFree || x + tiles <= keepFree[0] || x >= keepFree[1];
  const span = lobbySpan(w);
  const levels = lift ? Array.from({ length: lift.top }, (_, i) => i + 1) : [1];
  // first pass: above the lobby; second: anywhere on those floors
  for (const overLobby of [true, false]) {
    for (const level of levels) {
      const start = lift ? lift.x + lift.w : mid + 1;
      for (const x of outward(start)) {
        // scanning from the lift's right edge outward also tries the left side (x + tiles ≤ lift.x)
        if (lift && x < lift.x + lift.w && x + tiles > lift.x) continue;
        if (!clear(x)) continue;
        if (overLobby && span && (x < span[0] || x + tiles > span[1])) continue;
        if (fits(w.checkRoom(kind, level, x))) return { level, level2: level, x0: x, x1: x + tiles };
      }
    }
  }
  return null;
}

/** A spot for the first lift: beside the first office or home, on lobby tiles, reaching its floor. */
function liftSpot(w: World): Outline | null {
  const rooms = [...w.rooms.values()].filter((r) => (isOffice(r.kind) || isHome(r.kind)) && r.level > 0);
  const top = Math.max(1, ...rooms.map((r) => r.level));
  const first: Room | undefined = rooms[0];
  const span = lobbySpan(w);
  const wide = TRANSPORT.liftStd.tiles;
  const tries = [...(first ? [first.x - wide, first.x + first.w] : []), ...outward(middle(w) - 1)];
  for (const overLobby of [true, false]) {
    for (const x of tries) {
      if (overLobby && span && (x < span[0] || x + wide > span[1])) continue;
      if (fits(w.checkTransport('liftStd', x, 0, top, 1))) return { level: 0, level2: top, x0: x, x1: x + wide };
    }
  }
  return null;
}

/** Where the coach suggests building for this step (null: nothing to outline). */
export function outline(w: World, g: Goal): Outline | null {
  const s = g.show;
  if ('room' in s) {
    if (s.room === 'lobby') {
      const span = lobbySpan(w);
      if (!span) {
        const mid = middle(w), half = Math.floor(TUTORIAL.LOBBY_OUTLINE / 2);
        return { level: 0, level2: 0, x0: mid - half, x1: mid - half + TUTORIAL.LOBBY_OUTLINE };
      }
      // a lobby that's too short: stretch it to the right size around its middle
      const c = (span[0] + span[1]) / 2, half = TUTORIAL.LOBBY_TILES / 2;
      return { level: 0, level2: 0, x0: Math.min(span[0], Math.floor(c - half)), x1: Math.max(span[1], Math.ceil(c + half)) };
    }
    return roomSpot(w, s.room);
  }
  if ('transport' in s) return liftSpot(w);
  return null;
}

// ───────────────────────── tips for later ─────────────────────────

/** The lift stop with the longest queue, if one is long enough for the tip. */
export function liftQueue(w: World): { trId: number; level: number } | null {
  let best: { trId: number; level: number; n: number } | null = null;
  for (const [trId, b] of w.banks) {
    for (const level of b.stops) {
      const n = b.queueLen(level);
      if (n >= TIP_RULES.LIFT_QUEUE && (!best || n > best.n)) best = { trId, level, n };
    }
  }
  return best && { trId: best.trId, level: best.level };
}

/** Has this tip's system turned up in the tower right now? */
export function tipMet(w: World, id: TipId): boolean {
  switch (id) {
    case 'liftQueue': return !!liftQueue(w);
    case 'unhappy':
      for (const r of w.rooms.values()) if (r.status === 'occupied' && (isHome(r.kind) || isOffice(r.kind)) && r.sat < TIP_RULES.UNHAPPY_SAT) return true;
      return false;
    case 'loss': {
      const last = w.stats[w.stats.length - 1];
      return w.stats.length >= 2 && !!last && last.income < last.expenses;
    }
    case 'dirty': return (cleaning.dirtyPlaces(w)[0]?.dirt ?? 0) >= TIP_RULES.DIRTY;
    case 'emergency': return w.incidents.crises.some((c) => c.choice !== undefined);
    case 'rubbish': return progress.has(w, 'rubbish') && waste.severity(w) > 0;
    case 'seasonGoals': return w.seasonsOn && w.season.goals.length > 0;
    case 'pets': return pets.isOpen(w) && w.pets.tier === 0 && !w.sandbox;
    case 'shortage': return (['power', 'water', 'data'] as const).some((n) => w.util.nets[n].totals.short > 0);
    case 'critic': return !!w.critic;
  }
}

/** The first tip that has turned up and hasn't been shown to this player yet. */
export function tipDue(w: World, seenIds: readonly string[]): TipId | null {
  for (const t of TIPS) if (!seenIds.includes(t.id) && tipMet(w, t.id)) return t.id;
  return null;
}
