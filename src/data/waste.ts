/**
 * WASTE — rubbish, Bin Stores and the morning collection truck.
 *
 * HOW IT WORKS
 *   • Homes, hotel guests, offices and busy venues make rubbish all day (bags per day below).
 *   • It waits in your Bin Stores. With none, the city's kerbside bins beside the tower take a
 *     little (`KERB_BAGS`). Anything beyond that piles up on the pavement.
 *   • Every morning at `TRUCK_HOUR` a collection truck pulls up and takes the lot, charging
 *     `PER_BAG` for each bag ("Rubbish collection" in the finances).
 *   • While rubbish is piling up (or it was when the truck last came), tenants, guests and event
 *     organisers grumble: up to `OVERFLOW_SAT` satisfaction. Nothing else breaks.
 *
 * Rule of thumb: a Bin Store holds about a day's rubbish for 40 homes or 2 busy restaurants.
 */
import type { RoomCategory } from './rooms';

export const WASTE = {
  /** Bags a day for each resident of a home. */
  PER_RESIDENT: 0.5,
  /** Bags a day for each hotel guest staying the night. */
  PER_GUEST: 0.4,
  /** Bags a day for each office worker. */
  PER_WORKER: 0.1,
  /** Bags for each customer a venue served yesterday, by category. Kitchens make the most. */
  PER_CUSTOMER: { food: 0.08, retail: 0.04, services: 0.03, leisure: 0.03, hotel: 0.05 } as Partial<Record<RoomCategory, number>>,

  /** Bags one Bin Store holds. */
  BIN_STORE_BAGS: 80,
  /** Bags the city's kerbside bins beside the tower hold (with or without a Bin Store). */
  KERB_BAGS: 20,

  /** The truck comes at this hour every morning (24h clock). */
  TRUCK_HOUR: 6,
  /** What the city charges for each bag it takes away. */
  PER_BAG: 0.6,
  /** The truck's visit in game seconds (1 game minute = 0.5 s): driving in, loading, driving off. */
  TRUCK_IN_S: 6,
  TRUCK_LOAD_S: 20,
  TRUCK_OUT_S: 6,

  /** Satisfaction line, and the most it costs, while rubbish is piling up. */
  OVERFLOW_LABEL: 'Rubbish piling up',
  OVERFLOW_SAT: 8,
  /** The full penalty kicks in when the overflow is this share of a day's rubbish (smaller spills cost less). */
  FULL_PENALTY_SHARE: 0.25,

  /** Towers built before rubbish existed get this many game days before overflow starts to bite. */
  GRACE_DAYS: 3,
};
