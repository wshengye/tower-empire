/**
 * NEIGHBOURS & ANCHORS — where you put things next to each other matters.
 *
 * FOOD HALLS
 *   Food places (cafés, restaurants, bars, the Food Court …) side by side on one floor, with at most
 *   FOOD_HALL.GAP tiles of anything else between each pair, form a cluster. With FOOD_HALL.MIN or more
 *   trading, it's a food hall: each one pulls PULL_PER more custom for every other member (at most
 *   PULL_MAX), and the hall draws visitors in from the street (DRAW_PER of draw for each member).
 *   Festoon lights are strung across it.
 *
 * ANCHORS
 *   Big names that people come for (ANCHORS.KINDS) lift the shops, services and leisure places around
 *   them: PULL more custom on the anchor's own floor, NEAR_SHARE of that up to REACH floors above or
 *   below. Only the best anchor counts.
 *
 * Shopkeepers can see all this: an empty unit that would join a food hall or sit by an anchor leases
 * that much sooner (LEASE_SHARE of the pull it would get).
 *
 * FLOOR NEIGHBOURS (happiness, shown in the room's breakdown)
 *   Offices like a coffee place on their own floor (COFFEE); homes like a corner shop on theirs
 *   (CORNER_SHOP). Homes right next door to a kitchen (any food place but the coffee kinds, touching
 *   on the same floor) put up with the cooking smells (SMELLS).
 *
 * "On the same floor" means the same tower on a split twin-tower floor. Only places that are trading
 * count (leased, or run by you and not closed).
 */
import type { RoomKind } from './rooms';

export const NEIGHBOURS = {
  FOOD_HALL: {
    /** Most tiles of anything else between two food places in one cluster. */
    GAP: 3,
    /** Food places trading in a cluster before it counts as a food hall. */
    MIN: 3,
    /** Extra custom for each other member … */
    PULL_PER: 0.08,
    /** … at most. */
    PULL_MAX: 0.3,
    /** Visitors drawn in from the street, per member (a Café alone draws 1). */
    DRAW_PER: 0.3,
  },
  ANCHORS: {
    KINDS: ['supermarket', 'departmentStore', 'cinema', 'foodCourt'] as RoomKind[],
    /** Extra custom for shops, services and leisure places on the anchor's floor … */
    PULL: 0.25,
    /** … this share of it up to REACH floors away. */
    NEAR_SHARE: 0.5,
    REACH: 2,
  },
  /** An empty unit leases sooner by this share of the pull it would get. */
  LEASE_SHARE: 1.5,
  COFFEE: {
    KINDS: ['cafe', 'bakery', 'bubbleTea', 'terraceCafe'] as RoomKind[],
    /** Offices with one trading on their floor. */
    SAT: 4,
  },
  CORNER_SHOP: {
    KINDS: ['convenience'] as RoomKind[],
    /** Homes with one trading on their floor. */
    SAT: 3,
  },
  /** Homes right next door to a kitchen. */
  SMELLS: -3,
};
