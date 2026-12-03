/**
 * HOTEL — guests, bookings, the Front Desk and housekeeping.
 *
 * How a stay works: every afternoon, each hotel room that is made up and free may be booked for
 * tonight. The chance depends on how much guests like the room (its "appeal": height, noise, places
 * to eat nearby, lift waits, the Front Desk queue and past guests' reviews), your nightly rate,
 * the tower's reputation and the day of the week. Guests arrive in the afternoon or evening, check
 * in at a Front Desk, stay 1–3 nights, eat in your venues, and check out in the morning. After
 * they leave, the room must be made up by a housekeeper before it can be booked again.
 *
 * Guests pay for their whole stay when they check in. Nightly rates at the Standard level are the
 * `rent` of each hotel room in rooms.ts. The 4★ hotel requirement is in stars.ts.
 */
import type { Amenity } from './tenants';

export interface RateLevel {
  name: string;
  /** Nightly rate × this. */
  price: number;
  /** Bookings × this. */
  demand: number;
  /** Guests' appeal of the room: good value pleases them, a steep price annoys them. */
  appeal: number;
}

export const HOTEL = {
  /**
   * The four nightly rate levels (same order as rent levels: Low, Standard, High, Premium).
   * A popular hotel (one that would fill up anyway) earns more at High or Premium; a struggling
   * one fills more rooms at Low.
   */
  RATES: [
    { name: 'Low', price: 0.8, demand: 1.25, appeal: 5 },
    { name: 'Standard', price: 1, demand: 1, appeal: 0 },
    { name: 'High', price: 1.25, demand: 0.8, appeal: -4 },
    { name: 'Premium', price: 1.55, demand: 0.6, appeal: -8 },
  ] as RateLevel[],

  // ───────────── bookings ─────────────
  /** Rooms are booked for tonight between these hours (24h clock), checked once an hour. */
  BOOK_FROM: 12,
  BOOK_TO: 19,
  /** Guests arrive this many hours after booking (at random in the range), never before CHECK_IN_FROM or after ARRIVE_BY. */
  ARRIVE_AFTER: [0.5, 3] as [number, number],
  CHECK_IN_FROM: 14,
  ARRIVE_BY: 22.5,
  /** Appeal at which a room books as often as BASE_OCCUPANCY says; better rooms book more, worse ones far less. */
  APPEAL_PAR: 65,
  /** Share of free rooms booked on a typical night, at par appeal, Standard rate and average reputation. */
  BASE_OCCUPANCY: 0.65,
  /** Most a room can be booked on any night (a few always stay empty). */
  MAX_OCCUPANCY: 0.95,
  /** Friday and Saturday nights book more. */
  WEEKEND_BOOST: 1.2,
  /** How long guests stay (nights), with weights: mostly 1–2 nights. */
  NIGHTS: [1, 2, 3],
  NIGHT_WEIGHTS: [0.45, 0.35, 0.2],
  /** Guests per booking, by room. */
  PARTY: { hotelStandard: [1, 2], hotelTwin: [2, 4], hotelSuite: [1, 2] } as Record<string, [number, number]>,

  // ───────────── the stay ─────────────
  /** Checking out: guests leave their room between these hours on their last morning. */
  CHECK_OUT: [7.5, 11] as [number, number],
  /** Chances each day of a stay: breakfast in a café, a day out in the city, dinner in a restaurant, a drink after. */
  BREAKFAST: 0.5,
  DAY_OUT: 0.55,
  DINNER: 0.65,
  NIGHTCAP: 0.3,
  /** What guests want nearby (0–1), the way tenants do (see tenants.ts): places to eat above all. */
  WANTS: { food: 1, nightlife: 0.6, coffee: 0.5, fitness: 0.25, services: 0.25 } as Partial<Record<Amenity, number>>,
  /** Laundry, toiletries and minibar restocking: cost per room per night sold. */
  SUPPLIES_PER_NIGHT: 9,

  // ───────────── the Front Desk ─────────────
  /** Guests one Front Desk checks in at once (its clerks). */
  CLERKS: 2,
  /** Game minutes one check-in takes (a little more or less at random). */
  CHECK_IN_MIN: 3,
  /** Game minutes a check-out takes at the desk. */
  CHECK_OUT_MIN: 1,
  /** Guests shrug off a wait this long (game minutes); each minute over costs 1 appeal, up to DESK_MAX_PENALTY. */
  DESK_PATIENCE_MIN: 6,
  DESK_MAX_PENALTY: 15,

  // ───────────── reviews ─────────────
  /** Guests' rating of the hotel (0–100; shown as stars out of 5). A new hotel starts here. */
  START_RATING: 60,
  /** Each departing party moves the rating this share of the way to what they thought of their room. */
  RATING_WEIGHT: 0.15,
  /** Appeal per rating point above or below the start. */
  RATING_APPEAL: 0.25,

  // ───────────── housekeeping ─────────────
  /** How fast a housekeeper makes up a room: "mess" removed per game minute in a 4-tile room (a room is 100 after guests leave, so about 30 min; a Suite takes 2.5× as long). */
  MAKE_UP_PER_MIN: 3.4,
  /** In-house housekeepers (need a Linen Room): wage per hour on shift, and how many one room can hold. */
  WAGE: 17,
  PER_ROOM: 4,
  /** Contract housekeepers: charged per housekeeper for every hour of their shift. */
  CONTRACT_RATE: 30,
  CONTRACT_MAX: 12,
};
