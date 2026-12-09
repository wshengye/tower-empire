/**
 * BALANCE — the main tuning knobs for Tower Empire.
 *
 * Every number here is safe to tweak. Save the file and the dev server reloads.
 * Times are in "sim seconds": 1 sim second = 1 real second at 1× speed.
 */
export const BALANCE = {
  // ───────────── World geometry ─────────────
  /** Width of one build tile, in metres. */
  TILE_M: 2,
  /** Height of one floor, in metres. */
  FLOOR_M: 4,
  /** Thickness of the structural slab between floors, in metres. */
  SLAB_M: 0.3,
  /** Depth of every room (front opening to back wall), in metres. */
  ROOM_DEPTH_M: 8,
  /** Walkway in front of the rooms where people walk, in metres. */
  WALKWAY_M: 2,
  /** How many tiles wide the building lot is. */
  LOT_TILES: 80,
  /** Deepest basement level allowed (5 = B5). */
  MAX_BASEMENT: 5,

  // ───────────── Time ─────────────
  /** Real seconds for one in-game day at 1× speed (720 = 12 minutes). */
  DAY_SECONDS: 720,
  /** Speed multipliers offered on the speed buttons. */
  SPEEDS: [0, 1, 2, 4] as const,

  // ───────────── Money ─────────────
  START_FUNDS: 150_000,
  /** Cost of each new floor tile above ground (charged when a room or floor needs it). */
  SLAB_COST: 100,
  /** Cost of each new basement tile (digging is expensive). */
  DIG_COST: 400,
  /** Share of the build cost refunded when you demolish something. */
  DEMOLISH_REFUND: 0.5,
  /** Moving an empty room costs this share of its build price (plus any new floor tiles it needs). */
  MOVE_COST_SHARE: 0.1,
  /** If funds stay below this for BANKRUPT_DAYS in a row, it is game over. */
  BANKRUPT_LIMIT: -20_000,
  BANKRUPT_DAYS: 7,

  // ───────────── People movement ─────────────
  /** Walking speed, metres per sim second. */
  WALK_SPEED: 4,
  /** Sim seconds to climb one floor of stairs (up / down). */
  STAIRS_UP_S: 9,
  STAIRS_DOWN_S: 6,
  /** Sim seconds per floor on an escalator. */
  ESCALATOR_S: 4,
  /** People start getting stressed after waiting this long for a lift. */
  PATIENCE_S: 20,
  /**
   * People waiting for a lift look again: the first time RETHINK_FIRST_S sim seconds after they join the
   * queue, then every RETHINK_S. They go by their own place in the queue (and the car on its way, if
   * they'll fit in it). If another lift, or the stairs, would get them there at least SWITCH_MIN_S sooner,
   * and at least SWITCH_SHARE of their wait sooner, they walk over. At most SWITCH_MAX times a trip, and
   * not once their car is about to arrive (under SWITCH_MIN_S away). At most RETHINK_PER_STEP people look
   * again in one sim step, so a big crowd doesn't slow the game down.
   */
  RETHINK_FIRST_S: 0.6,
  RETHINK_S: 2,
  SWITCH_MIN_S: 1.5,
  SWITCH_SHARE: 0.25,
  SWITCH_MAX: 2,
  RETHINK_PER_STEP: 40,
  /**
   * Once the tower has a Service Lift, staff treat each ride in a guest lift as this many sim seconds
   * slower, so they take the service lift unless it's a long way round.
   */
  STAFF_GUEST_LIFT_S: 25,
  /** Stress gained per second of waiting beyond patience (stress is 0–100). */
  STRESS_PER_WAIT_S: 1.2,
  /** Stress recovered per sim second while inside a room. */
  STRESS_RECOVERY: 0.15,

  // ───────────── Time well spent → happiness (every minute counts) ─────────────
  // Every trip someone makes (the commute, lunch, shopping, a visit, the walk from one shop to the
  // next) is timed: how long they waited for lifts, and how long the rest of the trip took.
  // Times here are sim seconds: 1 s = 2 game minutes (a game hour is 30 s).
  //   Homes and offices show two lines in their satisfaction: "Lift waits" and "Travel time".
  //   Visitors and hotel guests turn each trip into a 0–100 score (reputation, hotel rating).
  //   Shops: customers who had a long trip there spend less (and a leased shop pays less rent).
  /** A lift wait this short is fine; every second longer costs WAIT_PTS_PER_S on "Lift waits". */
  WAIT_FAIR_S: 4,
  WAIT_PTS_PER_S: 0.6,
  /** Lowest and highest the "Lift waits" line can go. */
  WAIT_LINE: [-25, 12] as [number, number],
  /** A fair trip takes this long: a commute in or out, or an errand (lunch, shopping, a visit) … */
  TRAVEL_FAIR_S: { commute: 22, errand: 20 },
  /** … plus this much for each floor travelled (people living high up expect a longer ride; express lifts beat it). */
  TRAVEL_FAIR_PER_FLOOR_S: 0.6,
  /** Every second longer than a fair trip costs this much on "Travel time". */
  TRAVEL_PTS_PER_S: 0.5,
  TRAVEL_LINE: [-20, 10] as [number, number],
  /** One trip's score (0–100) is this plus twice both lines (so a quick trip scores 100). */
  TRIP_SCORE_BASE: 66,
  /** A shop customer who scored 0 on the way there buys this share of what a happy one would. */
  FED_UP_SPEND: 0.7,
  /** How strongly each new trip moves a room's averages (0–1). */
  TRIP_EMA: 0.15,

  // ───────────── Satisfaction ─────────────
  /** Starting point for every room's satisfaction before modifiers. */
  SAT_BASE: 55,
  /** Multiplier on (commute score − 70). */
  SAT_COMMUTE_WEIGHT: 0.7,
  /** Satisfaction below this for MOVE_OUT_DAYS days in a row → tenant leaves. */
  MOVE_OUT_BELOW: 30,
  MOVE_OUT_DAYS: 3,
  /** Chance per in-game hour that a vacant room leases, before modifiers. */
  LEASE_CHANCE_PER_HOUR: 0.25,

  // ───────────── Visitors & reputation ─────────────
  /** Visitors per in-game hour per unit of "draw" at peak hours. */
  VISITORS_PER_DRAW: 3,
  /** Reputation the tower starts with (0–100). */
  START_REPUTATION: 50,
  /** Fraction of people who prefer to drive / take the metro (when available). */
  CAR_SHARE: 0.35,
  METRO_SHARE: 0.45,

  // ───────────── Metro ─────────────
  /** In-game minutes between trains. */
  TRAIN_INTERVAL_MIN: 20,
  /** Sim seconds a train waits at the platform. */
  TRAIN_DWELL_S: 3,

  // ───────────── Offline catch-up ─────────────
  /** Real seconds away that count as one in-game day of catch-up. */
  OFFLINE_SECONDS_PER_DAY: 3600,
  /** Most in-game days the tower runs while you're away, unless the player picks otherwise in Menu. */
  OFFLINE_MAX_DAYS: 3,
  /** The choices in Menu → When the game is closed (0 = pause: the tower waits where you left it). */
  OFFLINE_DAY_CHOICES: [0, 1, 3, 7],
  /** A tab or app in the background for less than this many real minutes just carries on. */
  OFFLINE_MIN_HIDDEN_MIN: 5,

  // ───────────── Saving ─────────────
  AUTOSAVE_LOCAL_S: 30,
  AUTOSAVE_CLOUD_S: 120,
  SAVE_SLOTS: 3,
} as const;

/**
 * Rent levels you can set per room, applied to its fair rent (worked out from size, height,
 * amenities, noise and tower prestige): income multiplier, satisfaction effect, and how much
 * faster or slower a vacant room finds a tenant.
 */
export const RENT_TIERS = [
  { name: 'Low', income: 0.8, sat: 15, lease: 1.6 },
  { name: 'Standard', income: 1.0, sat: 0, lease: 1.0 },
  { name: 'High', income: 1.2, sat: -10, lease: 0.7 },
  { name: 'Premium', income: 1.4, sat: -25, lease: 0.45 },
] as const;

/**
 * What moves a home's or office's fair rent (each a share of its base rent in rooms.ts).
 * Shops and restaurants you lease out are priced by footfall instead (rentPerCustomer in rooms.ts).
 */
export const RENT_LOCATION = {
  /** Apartments: +1.5% per floor up, at most +45%. */
  VIEW_PER_FLOOR: 0.015,
  VIEW_MAX: 0.45,
  /** Offices: +0.8% per floor up, at most +25%. */
  ADDRESS_PER_FLOOR: 0.008,
  ADDRESS_MAX: 0.25,
  /** Offices: ±10% for food within lunch reach. Homes: +5% each for shops and for food in reach. */
  AMENITY: 0.1,
  /** −1.5% per point of neighbour noise (noise is capped at 25 points). */
  NOISE_PER_POINT: 0.015,
  /** +4% per star rank above ★1. */
  PER_STAR: 0.04,
};

/** Old saves (before real prices) had every amount about this many times bigger. */
export const OLD_MONEY_SCALE = 25;

/** Max floors above ground for each star rank (index = stars). */
export const MAX_FLOORS_BY_STAR = [0, 20, 40, 60, 100, 120, 160];

/**
 * VISITOR DAYS — on top of weekends, the season and weather, festivals and press buzz, every day
 * the city sends more or fewer visitors than usual. Each day is rolled from the tower's seed, so
 * it's fixed: reloading doesn't change it.
 *
 * TO EDIT: SPREAD is how far an ordinary day can drift (0.15 = anywhere from −15% to +15%).
 * A busy or quiet day replaces that drift with its own number. The average works out at about
 * 1, so these change how bumpy visitor numbers are, not how many come over a week.
 */
export const VISITOR_DAYS = {
  /** Weekends bring this many times more visitors. */
  WEEKEND: 1.4,
  /** An ordinary day: up to this much above or below usual. */
  SPREAD: 0.15,
  /** Chance of a busy day, and how much busier it is. */
  BUSY_CHANCE: 0.12,
  BUSY: 1.35,
  /** Chance of a quiet day, and how much quieter it is. */
  QUIET_CHANCE: 0.12,
  QUIET: 0.7,
  /** Why it's busy or quiet (one is picked for the day and shown in Finance). */
  BUSY_REASONS: [
    'a big match in the city',
    'a cruise ship is in port',
    'a concert across the street',
    'payday crowds',
    'a street fair nearby',
    'a tour bus convention in town',
  ],
  QUIET_REASONS: [
    'a transport strike',
    'roadworks outside',
    'everyone is watching the cup final at home',
    'a slow day in the city',
    'a new mall opened across town',
  ],
};

/**
 * LAND — the lot starts BALANCE.LOT_TILES wide (80 tiles = 160 m). Buy the plot next door on
 * either side to widen it: room for a street plaza, wider floors, or a twin tower later on.
 *
 * TO EDIT: a plot is PLOT_TILES wide; you can buy up to MAX_PLOTS on each side. The first plot
 * costs FIRST_PLOT_COST and each plot after that (on either side) costs PLOT_COST_GROWTH times
 * the one before. (Raising MAX_PLOTS is safe; lowering it or PLOT_TILES would cut off land players
 * have already bought.)
 */
export const LAND = {
  PLOT_TILES: 10,
  /** Plots for sale on each side (10 = up to 200 m more on each side: 560 m of land in all). */
  MAX_PLOTS: 10,
  FIRST_PLOT_COST: 40_000,
  PLOT_COST_GROWTH: 1.35,
};
