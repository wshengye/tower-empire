/**
 * PARKING — the hourly fee you charge in your car parks.
 *
 * HOW IT WORKS
 *   1. Tap any Car Park and set the hourly fee (one fee for every car park in the tower).
 *   2. Drivers pay when they drive out: the fee × the hours they were parked (rounded up, at least
 *      1 hour), but never more than DAY_CAP_HOURS' worth in one stay (the "daily maximum").
 *      Office workers and residents mostly hit the daily maximum; visitors pay for an hour or two.
 *   3. The higher the fee, the fewer visitors drive (DEMAND below). Put-off drivers take the metro
 *      if the tower has a station (PUT_OFF_METRO), or come on foot or by bus (PUT_OFF_WALK); the
 *      rest stay away, so you lose their spending in your shops too. Parking cheaper than fair
 *      brings a few more visitors than usual.
 *   4. Tenants who drive to work or home grumble when the fee is above the fair rate (and like free
 *      parking). The happiness line only counts the share of the household or office who drive.
 *
 * Money is in dollars per game hour of parking.
 */
export const PARKING = {
  /** What the city thinks is a fair hourly fee. New towers start here. */
  FAIR_RATE: 2,
  /** The fee stepper: lowest, highest and step. 0 = free parking. */
  MIN_RATE: 0,
  MAX_RATE: 12,
  STEP: 0.5,
  /** A stay never costs more than this many hours' fee (the daily maximum). */
  DAY_CAP_HOURS: 5,

  /**
   * How many would-be drivers still drive at a fee, compared with the fair fee:
   *   demand = FREE_DEMAND ÷ (1 + CURVE × (fee ÷ fair)²)
   * With the numbers below: free 125%, fair 100%, 2× fair 63%, 3× fair 38%, 4× fair 25%.
   */
  FREE_DEMAND: 1.25,
  CURVE: 0.25,
  /** Of the drivers a high fee puts off: share who take the metro instead (if there's a station). */
  PUT_OFF_METRO: 0.7,
  /** … and, with no station, share who walk or take the bus. The rest don't come at all. */
  PUT_OFF_WALK: 0.35,
  /** A car park makes the tower easier to reach: +this many visitors (as a share) at the fair fee, scaled by demand above 100%. */
  ACCESS: 0.2,

  /** Tenants: happiness lost for each fair-fee's worth above fair (×  the share of them who drive), up to TENANT_MAX. */
  TENANT_PER_FAIR: 8,
  TENANT_MAX: 15,
  /** Free parking: happiness gained (× the share who drive). A fee between free and fair scales between the two. */
  TENANT_FREE: 3,
};
