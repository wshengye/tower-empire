/**
 * LOANS — borrowing from the bank.
 *
 * One loan at a time. You can borrow up to LIMIT_SHARE of what your tower is worth (what you paid
 * for its rooms, lifts, stairs and upgrades), and never less than MIN_LIMIT, so the limit grows as
 * the tower does. You repay the same amount every midnight for TERM_DAYS days; each day's interest
 * is DAILY_RATE on what you still owe. Pay it all off early any time, with no fee.
 */
export const LOANS = {
  /** Share of the tower's value you can borrow. */
  LIMIT_SHARE: 0.5,
  /** The smallest limit, so a brand-new tower can still borrow. */
  MIN_LIMIT: 50_000,
  /** Limits and amounts are rounded down to this. */
  ROUND_TO: 5_000,
  /** Days to repay. */
  TERM_DAYS: 30,
  /** Interest per day on what's still owed (0.006 ≈ 9.5% extra over the 30 days). */
  DAILY_RATE: 0.006,
  /** The amounts offered, as shares of your limit. */
  CHOICES: [0.25, 0.5, 1],
};
