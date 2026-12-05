/**
 * CLEARANCE — building over outdoor rooms.
 *
 * HOW IT WORKS
 *   • An outdoor room (terraces, the pool, the open-air cinema, the street plaza, the park, the
 *     playground, the dog run…) keeps `FLOORS` empty floors of open air above it. Above that you can
 *     build again: an outdoor room can also go under a floor that is already high enough.
 *   • The first floor over that open air needs a structure to hold it up, and that stretch of floor
 *     costs more per tile (the price of the complex engineering):
 *       – resting on two buildings: with a tower on both sides of it on the floor below (between twin
 *         towers), a deep steel truss spans the gap from one to the other. `BRIDGE_TILE` per tile.
 *       – heavy support: held from one side only, by a steel truss on thick columns that stand in the
 *         outdoor space. `HEAVY_TILE` per tile.
 *     Floors above that one stand on it as usual (the normal floor price).
 *   • `FULL_SKY` rooms still need open sky all the way up: nothing above them at any height (drones
 *     land from above; the Sky Pavilion is the glass crown on top of the tower).
 *   • Floor under a floor held up this way (where its columns stand) can't be trimmed away.
 *
 * TO EDIT: change the numbers below. A normal floor tile costs BALANCE.SLAB_COST (100).
 */
import type { RoomKind } from './rooms';

export const CLEARANCE = {
  /** Empty floors that must stay above an outdoor room (3 = 12 m of open air). */
  FLOORS: 3,
  /** Price per floor tile held up from one side by a truss and columns. */
  HEAVY_TILE: 1_500,
  /** Price per floor tile spanning between two buildings (towers on both sides). */
  BRIDGE_TILE: 1_000,
  /** Heavy support: a column under the outer end, and another every this many tiles (1 tile = 2 m). */
  COLUMN_EVERY: 4,
  /** Rooms that still need open sky all the way up. */
  FULL_SKY: ['dronePort', 'skyPavilion'] as RoomKind[],
};
