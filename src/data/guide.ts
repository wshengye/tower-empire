/**
 * FOOD QUALITY and THE BRASS SPOON GUIDE (a made-up city restaurant guide).
 *
 * QUALITY (0–100) — every café, restaurant and bar has one, shown in its inspector.
 *   Leased places: their vendor level's quality (data/brands.ts) plus the brand's own flair,
 *     minus dirt and fed-up customers, plus upgrades.
 *   Places you run: RUN_BASE + RUN_PER_SKILL for each point of your staff's average skill above 1,
 *     plus a host or server on the team, plus upgrades, minus dirt and customers turned away.
 *   Event cards can raise or lower it for a while (a food scare, a menu revamp).
 *   Better food brings more customers (QUALITY_PULL).
 *
 * THE GUIDE — from ★OPEN_STAR, an anonymous inspector eats at one of your food places every
 *   EVERY_DAYS or so. It comes as an event card (you choose how to prepare), and the verdict
 *   follows a day later: up to 3 Brass Spoons, by the quality on the day (THRESHOLDS) ± a little
 *   luck. A place gains at most one spoon per visit, and loses one if it slips KEEP_MARGIN below
 *   the bar for the spoons it holds. Places with spoons are checked again about every REVISIT_DAYS.
 *   Spoons bring visitors from across the city, more customers, higher rent (or prices, if you run
 *   it), reputation and XP; but a starred kitchen expects more customers, and is prouder.
 */
export const GUIDE = {
  NAME: 'The Brass Spoon Guide',
  SPOON: 'Brass Spoon',
  ICON: '🥄',
  /** Inspectors start coming at this star rank. */
  OPEN_STAR: 2,
  /** Days between inspections (random in between); the first comes FIRST_DAYS after the guide opens. */
  EVERY_DAYS: [6, 10] as [number, number],
  FIRST_DAYS: 3,
  /** Places below this quality aren't worth an inspector's time (unless they already hold spoons). */
  CONSIDER: 58,
  /** A place with spoons is inspected again about this often (in days). */
  REVISIT_DAYS: 30,
  /** Quality on the day needed for 1, 2 and 3 spoons. */
  THRESHOLDS: [72, 84, 93],
  /** A place keeps its spoons unless it falls this far below the bar for them. */
  KEEP_MARGIN: 3,
  /** The inspector's day: their score is the quality ± up to this much. */
  LUCK: 4,

  // ── what spoons do (each, per spoon) ──
  /** Pull on visitors from outside the tower (+35% each). */
  DRAW_PER_SPOON: 0.35,
  /** How much more often customers in the tower choose it. */
  PULL_PER_SPOON: 0.2,
  /** Rent a leased place pays (+20% each); fair prices at a place you run (+12% each). */
  RENT_PER_SPOON: 0.2,
  PRICE_PER_SPOON: 0.12,
  /** Customers it expects each day (+10% each). */
  EXPECT_PER_SPOON: 0.1,
  /** A leased place's happiness from holding spoons. */
  PRIDE_PER_SPOON: 4,
  /** Reputation and XP when a spoon is won (lost spoons cost the reputation back). */
  REP_PER_SPOON: 2,
  XP_PER_SPOON: 40,

  // ── quality ──
  /** Customers pick a place (1 − QUALITY_PULL/2 + QUALITY_PULL × quality/100) times as often: 0.75× at 0, 1.25× at 100. */
  QUALITY_PULL: 0.5,
  RUN_BASE: 38,
  RUN_PER_SKILL: 11,
  /** A host, server or sommelier on the team. */
  RUN_SUPPORT: 4,
  /** Each installed upgrade that improves prices or happiness. */
  UPGRADE: 3,
  /** Quality lost per point of dirt penalty (× the vendor's fussiness for leased places). */
  DIRT: 0.6,
  /** Quality lost per point of customer mood below 85 (long waits and trips here). */
  MOOD: 0.2,
  /** Quality lost at a place you run if every customer were turned away (scaled by the share turned away). */
  TURNED_AWAY: 15,

  /** What the food critic writes about a place with spoons ({name}, {n}, {spoons} are filled in). */
  CRITIC_NOTE: '{name} wears its {n} {spoons} proudly, and the cooking earns every one.',
};
