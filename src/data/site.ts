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
 *   • Every tower is joined to the others at ground level: paths run across the lawn from lobby to
 *     lobby, free and automatic. The other tower's shops, cafés, gyms and green space count as in reach
 *     for this tower's people, with the walk added (`GROUND_S` plus the walk between the towers), and
 *     rain, storms, snow and heat make that walk longer (`WEATHER_MUL`), so it counts for less.
 *   • A Sky Link (a room, from ★3) is the quicker, weatherproof way across, high up: `LINK_S` plus the
 *     walk between the towers at `WALK_MPS`.
 *   • An Underground Concourse (a basement room, from ★3) runs under the lawn with moving walkways:
 *     `CONCOURSE_S` plus the distance at `CONCOURSE_MPS`, whatever the weather. It also shares stations
 *     and parking: if its tower has no Metro Station (or no Car Park with a free space) and the tower
 *     it goes to does, people arrive and leave through the concourse, and the tower gets `SHARED_ACCESS`
 *     of the extra visitors that station or car park brings its own tower.
 *   • None of these links has people actually walking across to the other tower: what's across simply
 *     counts as in reach, with the time to get there added.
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
  /** Ground link: seconds to get out through one lobby and in through the other (the walk between the towers is added). */
  GROUND_S: 25,
  /** The walk across the lawn takes this many times as long in this weather (missing = 1). */
  WEATHER_MUL: { rain: 1.6, storm: 2.5, snow: 2, heat: 1.3 } as Partial<Record<'clear' | 'cloudy' | 'rain' | 'storm' | 'heat' | 'snow', number>>,
  /** Underground Concourse: seconds to cross the concourse itself, and the pace under the lawn (moving walkways), in metres a second. */
  CONCOURSE_S: 8,
  CONCOURSE_MPS: 6,
  /** A Metro Station or Car Park shared through a concourse brings the tower this share of the extra visitors it brings its own. */
  SHARED_ACCESS: 0.6,
};
