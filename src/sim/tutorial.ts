/**
 * The "Getting started" goal list: which goals the tower has met. Goals tick themselves off in any
 * order and stay ticked. The text lives in data/tutorial.ts.
 */
import { XP } from '../data/levels';
import * as progress from './progress';
import { TUTORIAL, type Goal, type GoalId } from '../data/tutorial';
import { isHome, isOffice, isVenue } from '../data/rooms';
import type { TutorialState } from './types';
import type { World } from './world';

/** A fresh goal list for a new tower. */
export const freshState = (): TutorialState => ({ done: [] });

/** Is the goal list showing (started, not skipped or closed)? */
export const active = (w: World): boolean => !!w.tutorial && !w.tutorial.closed;

/** Has the tower met this goal right now? ('rank' is ticked by the UI when Rank is opened.) */
function met(w: World, id: GoalId): boolean {
  const rooms = [...w.rooms.values()];
  switch (id) {
    case 'lobby':
      return rooms.filter((r) => r.kind === 'lobby' && r.level === 0).reduce((n, r) => n + r.w, 0) >= TUTORIAL.LOBBY_TILES;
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

/** Tick these goals (newly met), with one notice saying what's next. */
function tick(w: World, ids: GoalId[], quiet = false) {
  const s = w.tutorial;
  if (!s) return;
  const fresh = ids.filter((id) => !s.done.includes(id));
  if (!fresh.length) return;
  s.done.push(...fresh);
  // each step pays XP once per tower, and not when the list is shown again on a tower that's already done it
  const pay = quiet ? [] : fresh.filter((id) => !s.rewarded?.includes(id));
  if (pay.length) { s.rewarded = [...(s.rewarded ?? []), ...pay]; progress.gain(w, XP.GOAL * pay.length, pay.length > 1 ? 'Goals done' : 'Goal done'); }
  const next = current(w);
  if (!next) {
    s.finished = true;
    w.notify('good', `Getting started: all done! ${TUTORIAL.DONE_TEXT}`);
  } else if (!quiet) {
    const names = fresh.map((id) => goal(id)?.title).join(', ');
    w.notify('good', `${fresh.length > 1 ? 'Goals' : 'Goal'} done: ${names}. Next: ${next.title.toLowerCase()}.`);
  }
  w.stateVersion++;
  w.emit('changed');
}

/** Check every unticked goal. Called after each build and every second or so while the game runs. */
export function update(w: World, quiet = false) {
  const s = w.tutorial;
  if (!s || s.closed || s.finished) return;
  tick(w, TUTORIAL.GOALS.filter((g) => !s.done.includes(g.id) && met(w, g.id)).map((g) => g.id), quiet);
}

/** The UI saw something a goal asks for (e.g. the Rank panel was opened). */
export function seen(w: World, id: GoalId) {
  if (active(w) && !w.tutorial!.finished) tick(w, [id]);
}

export const goal = (id: GoalId): Goal | undefined => TUTORIAL.GOALS.find((g) => g.id === id);

/** The first goal not yet ticked, or null when all are done. */
export function current(w: World): Goal | null {
  const done = w.tutorial?.done ?? [];
  return TUTORIAL.GOALS.find((g) => !done.includes(g.id)) ?? null;
}

export const doneCount = (w: World): number => TUTORIAL.GOALS.filter((g) => w.tutorial?.done.includes(g.id)).length;

/** Skip or close the goal list. */
export function close(w: World) {
  if (!w.tutorial) return;
  w.tutorial.closed = true;
  w.stateVersion++;
  w.emit('changed');
}

/** Show the goal list from the start (Menu): goals the tower already meets tick straight away, quietly. */
export function restart(w: World) {
  const rewarded = [...(w.tutorial?.rewarded ?? []), ...(w.tutorial?.done ?? [])];
  w.tutorial = { ...freshState(), rewarded: [...new Set(rewarded)] };
  update(w, true);
  w.stateVersion++;
  w.emit('changed');
}
