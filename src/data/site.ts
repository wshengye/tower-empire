/**
 * SITE — more than one tower on your site (the site plan).
 *
 * HOW IT WORKS
 *   • The Site button flies the camera out to a 3D view of your whole site. Tap a tower to fly back
 *     in: each tower is still built side-on, exactly as before.
 *   • "Add a tower" buys the land for another tower: drag its outline anywhere on the site, turn it a
 *     quarter at a time, and drop it where it doesn't overlap another tower's land. Open ground
 *     between towers is lawn.
 *   • The towers share one bank balance, one star rating and level, and one season. Stars count every
 *     tower: population is added up, and a room the checklist asks for counts in any tower. Each tower
 *     keeps its own tenants, reputation, happiness and Finances page. Event cards and the promotion
 *     review happen at your first tower.
 *   • A Sky Link (a room, from ★3) connects a tower to another one. Nobody actually walks across: the
 *     other tower's shops, cafés, gyms and green space count as in reach for this tower's people, with
 *     the crossing time added (`LINK_S` plus the walk between the towers at `WALK_MPS`).
 *
 * TO EDIT: change the numbers below.
 */
export const SITE = {
  /** Towers on one site, counting your first. */
  MAX_TOWERS: 4,
  /** The star each tower needs: [unused, your first, the 2nd, the 3rd, the 4th]. */
  UNLOCK_STAR: [0, 1, 3, 4, 5],
  /** What the land for each tower costs (an 80-tile lot, 160 m wide; plots next door can be bought later, as usual). */
  LAND_COST: [0, 0, 400_000, 900_000, 2_000_000],
  /** Open ground kept between two towers' land, in metres. */
  GAP_M: 6,
  /** How far a tower's land reaches behind the back of its rooms, and in front of its pavement, in metres. */
  BACK_M: 14,
  FRONT_M: 6,
  /** Towers go within this distance of the middle of your first tower's lot, in metres. */
  RADIUS_M: 700,
  /** A new tower's outline snaps to this grid, in metres. */
  SNAP_M: 4,
  /**
   * Sky Link: seconds to cross the link itself, and the pace between the towers (metres a second, the
   * same as walking inside a tower: balance.ts WALK_SPEED). Places across count fully within a trip of
   * a minute and not at all past three (tenants.ts AMENITY), so towers far apart gain little.
   */
  LINK_S: 10,
  WALK_MPS: 4,
};
