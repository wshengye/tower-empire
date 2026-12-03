/**
 * TWIN TOWER — a second tower beside the first, joined by sky bridges (Milestone 6).
 *
 * HOW IT WORKS
 *   • From the level that opens the Sky Bridge (data/levels.ts), laying floor with the Floor tool at
 *     least `GAP_MIN` tiles away from a floor's existing floor (floor 1 and up) starts a second tower
 *     there instead of filling the space between. It rises from the shared ground floor; the floors
 *     underneath it are built for you, as usual. The build hint says "starts a twin tower" first.
 *   • Rooms, lifts and stairs never start one: placed far away, the floor between is filled in as
 *     always. Placed over the open air between twin towers lower down, they carry the towers up.
 *     Filling the open air in on a floor joins the towers there.
 *   • Floors split between the towers have open air in between. People can't cross it, except on
 *     a Sky Bridge painted across the whole gap on that floor.
 *   • Power, water and data plant rooms serve a band of floors in both towers (shared services), but
 *     people still need a way across: a sky bridge, or the shared ground floor.
 *   • Icon (★6) asks for `ICON_FLOORS` floors with both towers side by side, joined by a sky bridge.
 *
 * TO EDIT: change the numbers below.
 */
export const TWIN = {
  /** The narrowest open-air gap between twin towers, in tiles (1 tile = 2 m). */
  GAP_MIN: 6,
  /** Floors with both towers side by side that Icon (★6) asks for. */
  ICON_FLOORS: 20,
};
