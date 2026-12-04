/**
 * TUTORIAL — the tutorial coach: the first steps a new player is walked through, the grand opening
 * that rewards finishing them, and one-off tips the first time each new system turns up later.
 *
 * HOW THE COACH WORKS
 *   • Each step points at what to press next: a glowing ring on the button (Build, then the right
 *     tab, then the card), then a see-through outline on the tower where to build it. A one-line
 *     tip sits beside the ring. Steps tick themselves off as soon as the tower meets them, in any
 *     order (the checks are in sim/tutorial.ts), and pay XP (XP.GOAL in data/levels.ts).
 *   • A player's first tower has to do the `required` steps (lobby, office, lift). Then a Skip
 *     button appears. On later towers they can skip from the start.
 *   • On a new tower the clock waits until the floors are connected (HOLD_CLOCK), so nobody loses
 *     the first morning reading.
 *   • Finishing every step sets off the grand opening (OPENING): the player cuts a ribbon in the
 *     lobby, confetti flies, the city sends a gift and a crowd of first-day visitors comes in.
 *     Skipping the steps skips the grand opening too.
 *   • After that, TIPS: one short tip the first time each new system turns up (an emergency, a
 *     dirty lobby, the first season goals...), pointing at where to deal with it. Each tip shows
 *     once per player, and they can be switched off in the Menu.
 *
 * TO EDIT
 *   • Titles and texts freely. `place` is the tip once the right build tool is picked (mouse);
 *     `placeTouch` is the same on a touch screen. `hint` is the tip before that.
 *   • To add a step: add its id to GoalId, an entry in GOALS, and a check in sim/tutorial.ts.
 *   • To add a tip: add its id to TipId, an entry in TIPS, and a check in sim/tutorial.ts (tipMet).
 */
import type { RoomKind } from './rooms';
import type { TransportKind } from './transport';

export type GoalId = 'lobby' | 'office' | 'connect' | 'tenant' | 'home' | 'venue' | 'profit' | 'rank';

/** What a step is about: a room or transport to build, the clock running, or a panel to open. */
export type GoalShow = { room: RoomKind } | { transport: TransportKind } | { play: true } | { panel: 'finance' | 'ranks' };

export interface Goal {
  id: GoalId;
  title: string;
  /** One short sentence: what to do (and why it matters). Shown until the right tool is picked. */
  hint: string;
  /** Once the right build tool is picked (mouse): how to build it on the outline. */
  place?: string;
  /** The same on a touch screen. */
  placeTouch?: string;
  show: GoalShow;
  /** A player's first tower must do this step before Skip appears. */
  required?: boolean;
}

export const TUTORIAL = {
  /** Lobby tiles needed on the ground floor to tick the first step. */
  LOBBY_TILES: 8,
  /** How wide the lobby outline is on an empty lot (tiles of 2 m). Room for a lift, a home, an office and a café above. */
  LOBBY_OUTLINE: 14,
  /** Sim seconds between step checks while the game runs (they're also checked after every build). */
  CHECK_EVERY_S: 1,
  /** On a new tower (day 1, no tenants yet), the clock waits until the floors are connected. */
  HOLD_CLOCK: true,
  GOALS: [
    {
      id: 'lobby', title: 'Paint a lobby', required: true,
      hint: 'Open Build. People walk into your tower through the lobby, from both ends.',
      place: 'Drag along the outline to paint at least 8 tiles of Lobby.',
      placeTouch: 'Tap the outline, pull its ◀ ▶ ends to stretch it, then tap ✓.',
      show: { room: 'lobby' },
    },
    {
      id: 'office', title: 'Build an office', required: true,
      hint: 'Open Build. Offices pay rent every day.',
      place: 'Click the outline to put a Small Office above the lobby. The floor under it is built for you.',
      placeTouch: 'Tap the outline to put a Small Office above the lobby, then tap ✓.',
      show: { room: 'officeSmall' },
    },
    {
      id: 'connect', title: 'Connect the floors', required: true,
      hint: 'Open Build. People need a way up to the office.',
      place: 'Drag up the outline, from the lobby to the office floor, to build a Lift.',
      placeTouch: 'Tap the outline, pull its ▲ ▼ ends so it reaches the office floor, then tap ✓.',
      show: { transport: 'liftStd' },
    },
    {
      id: 'tenant', title: 'Sign your first tenant',
      hint: 'The clock is running. Companies come to look at empty offices they can reach: speed up to meet them sooner.',
      show: { play: true },
    },
    {
      id: 'home', title: 'Build a home',
      hint: 'Open Build. Residents pay rent and spend money in your shops.',
      place: 'Click the outline to put a Studio where the lift reaches.',
      placeTouch: 'Tap the outline to put a Studio where the lift reaches, then tap ✓.',
      show: { room: 'aptStudio' },
    },
    {
      id: 'venue', title: 'Open a café',
      hint: 'Open Build. Tenants buy coffee and lunch, and visitors come in from the street.',
      place: 'Click the outline to put a Café where the lift reaches.',
      placeTouch: 'Tap the outline to put a Café where the lift reaches, then tap ✓.',
      show: { room: 'cafe' },
    },
    {
      id: 'profit', title: 'Make a profit for a day',
      hint: 'Rent and sales are added up at midnight. Finances shows what comes in and what goes out.',
      show: { panel: 'finance' },
    },
    {
      id: 'rank', title: 'See what ★2 needs',
      hint: 'Tap your stars. Every level opens something new, and Rank shows what ★2 needs.',
      show: { panel: 'ranks' },
    },
  ] as Goal[],

  /** The grand opening, when every step is done. */
  OPENING: {
    /** The city's gift when the ribbon is cut. */
    GIFT: 15_000,
    /** First-day visitors who come in over the next `CROWD_HOURS` game hours (if there's somewhere open for them). */
    CROWD: 24,
    CROWD_HOURS: 1.5,
    /** With nowhere open for them yet, the crowd tries again this many game minutes later (for up to a day). */
    RETRY_MIN: 10,
    /** It happens straight away between these hours; otherwise at `NEXT_HOUR` the next morning. */
    DAY_HOURS: [9, 18] as [number, number],
    NEXT_HOUR: 10,
  },

  /** Said when the ribbon is cut. */
  DONE_TEXT: 'You know the basics. Keep growing toward ★2: tap your stars any time to see what it takes.',
};

// ───────────────────────── tips for later ─────────────────────────

export type TipId = 'liftQueue' | 'unhappy' | 'dirty' | 'emergency' | 'rubbish' | 'seasonGoals' | 'pets' | 'shortage' | 'critic' | 'loss';

/**
 * Where a tip's ring goes: a button in the game's screen, or a place on the tower (the lift with
 * the queue). `show` is what its "Show me" button does.
 */
export type TipPoint = 'build' | 'overlays' | 'finance' | 'cleaning' | 'pets' | 'season' | 'crisis' | 'critic' | 'lift';
export type TipShow = { panel: 'finance' | 'cleaning' | 'pets' | 'season' | 'build' | 'press' } | { overlay: 'satisfaction' | 'utilities' | 'dirt' } | { lift: true } | { crisis: true } | { follow: 'critic' };

export interface Tip {
  id: TipId;
  title: string;
  text: string;
  point: TipPoint;
  show: TipShow;
}

/** In the order they're most likely to turn up. Each one shows once per player. */
export const TIPS: Tip[] = [
  {
    id: 'liftQueue', title: 'A queue at the lift',
    text: 'Tap the lift and add cars (up to 6) so people wait less. Long waits make tenants unhappy.',
    point: 'lift', show: { lift: true },
  },
  {
    id: 'unhappy', title: 'An unhappy tenant',
    text: 'The Happiness view colours every room. Tap a red one to see what it wants.',
    point: 'overlays', show: { overlay: 'satisfaction' },
  },
  {
    id: 'loss', title: 'A day in the red',
    text: 'Yesterday cost more than it earned. Finances shows where the money goes, and a loan can tide you over.',
    point: 'finance', show: { panel: 'finance' },
  },
  {
    id: 'dirty', title: 'Getting grubby',
    text: 'Dirty places put people off. Book cleaners in the Cleaning panel, or build a Janitor\'s Room.',
    point: 'cleaning', show: { panel: 'cleaning' },
  },
  {
    id: 'emergency', title: 'An emergency',
    text: 'Tap it to see where it is. A Maintenance Room or Security Office sends your own crew, faster.',
    point: 'crisis', show: { crisis: true },
  },
  {
    id: 'rubbish', title: 'Rubbish is piling up',
    text: 'The kerbside bins are full. Build a Bin Store (Build → Utilities) to hold the bags until the truck comes.',
    point: 'build', show: { panel: 'build' },
  },
  {
    id: 'seasonGoals', title: 'Season goals',
    text: 'Each season sets three goals that pay cash and XP when it ends. Tap the season to see them.',
    point: 'season', show: { panel: 'season' },
  },
  {
    id: 'pets', title: 'Pets are allowed now',
    text: 'Apply for a Pet-Friendly Certificate in the Pets panel, then pick pet floors. Pet owners pay more.',
    point: 'pets', show: { panel: 'pets' },
  },
  {
    id: 'shortage', title: 'Running short',
    text: 'Some floors are short of power, water or data. The Utilities view shows which; plant rooms are under Build → Utilities.',
    point: 'overlays', show: { overlay: 'utilities' },
  },
  {
    id: 'critic', title: 'A mystery shopper',
    text: 'A critic is visiting your shops and cafés. Busy, clean, well-run places earn a better review.',
    point: 'critic', show: { follow: 'critic' },
  },
];

/** When a tip counts as "turned up". */
export const TIP_RULES = {
  /** People waiting at one stop of a lift. */
  LIFT_QUEUE: 10,
  /** A leased home or office this unhappy (0–100). */
  UNHAPPY_SAT: 35,
  /** Somewhere this dirty (0–100). */
  DIRTY: 55,
  /** Real seconds between two tips, so they never pile up. */
  GAP_S: 25,
};
