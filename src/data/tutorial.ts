/**
 * TUTORIAL — the "Getting started" goal list a new player can follow, or skip.
 *
 * Goals tick themselves off as soon as the tower meets them, in any order (the checks are in
 * sim/tutorial.ts). The card shows the first unticked goal with its hint and a "Show me" button,
 * which picks the right build tool, presses play, or opens a panel.
 *
 * Edit the titles and hints freely. To add a goal, add its id to GoalId, an entry here, and a check
 * in sim/tutorial.ts.
 */
import type { RoomKind } from './rooms';
import type { TransportKind } from './transport';

export type GoalId = 'lobby' | 'office' | 'connect' | 'tenant' | 'home' | 'venue' | 'profit' | 'rank';

/** What "Show me" does: pick a room or transport to build, press play, or open a panel. */
export type GoalShow = { room: RoomKind } | { transport: TransportKind } | { play: true } | { panel: 'finance' | 'ranks' };

export interface Goal {
  id: GoalId;
  title: string;
  /** One or two short sentences: what to do, and why it matters. */
  hint: string;
  show: GoalShow;
  /** The button label (defaults to "Show me"). */
  button?: string;
}

export const TUTORIAL = {
  /** Lobby tiles needed on the ground floor to tick the first goal. */
  LOBBY_TILES: 8,
  /** Sim seconds between goal checks while the game runs (they're also checked after every build). */
  CHECK_EVERY_S: 1,
  GOALS: [
    {
      id: 'lobby', title: 'Paint a lobby',
      hint: 'Drag along the ground floor to paint at least 8 tiles of Lobby. People walk in from both ends.',
      show: { room: 'lobby' }, button: 'Pick Lobby',
    },
    {
      id: 'office', title: 'Build an office',
      hint: 'Place a Small Office on the floor above the lobby. The floor under it is built for you.',
      show: { room: 'officeSmall' }, button: 'Pick Small Office',
    },
    {
      id: 'connect', title: 'Connect the floors',
      hint: 'People need a way up. Drag a Lift up from the lobby to the floors it should serve (Stairs are cheaper for a floor or two).',
      show: { transport: 'liftStd' }, button: 'Pick Lift',
    },
    {
      id: 'tenant', title: 'Sign your first tenant',
      hint: 'Press play. Companies come to look at empty offices they can reach, and move in if they like them. Standard rent is a good start.',
      show: { play: true }, button: 'Press play',
    },
    {
      id: 'home', title: 'Build a home',
      hint: 'Add a Studio. Residents pay rent, live in the tower all week and spend money in your shops. Bigger homes open as you level up.',
      show: { room: 'aptStudio' }, button: 'Pick Studio',
    },
    {
      id: 'venue', title: 'Open a café',
      hint: 'Add a Café on a floor people can reach. Tenants buy coffee and lunch, and visitors come in from the street.',
      show: { room: 'cafe' }, button: 'Pick Café',
    },
    {
      id: 'profit', title: 'Make a profit for a day',
      hint: 'The day\'s rent and sales are added up at midnight. Finances shows what comes in and what goes out.',
      show: { panel: 'finance' }, button: 'Open Finances',
    },
    {
      id: 'rank', title: 'See your level and what ★2 needs',
      hint: 'Every level opens something new to build. Rank shows what\'s next, how to earn XP, and what ★2 needs: level 5, more people, happy tenants and a good review.',
      show: { panel: 'ranks' }, button: 'Open Rank',
    },
  ] as Goal[],
  /** Shown when every goal is ticked. */
  DONE_TEXT: 'You know the basics. Keep growing toward ★2: open Rank any time to see what it takes.',
};
