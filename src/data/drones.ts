/**
 * DRONE PORT — air taxis that fly visitors straight to a pad high on the tower (Milestone 5).
 *
 * HOW IT WORKS
 *   • A Drone Port is a terminal with a landing pad on its roof, so it needs open sky: nothing can be
 *     built above it.
 *   • While the tower has one, a share of visitors (`SHARE`) fly in by air taxi instead of coming in
 *     from the street. They land on the Drone Port's floor, so they skip the lobby and the lifts up,
 *     and they leave the same way.
 *   • An air taxi comes whenever someone is waiting to fly in or out, at most once every
 *     `INTERVAL_MIN` minutes per port. It lands, drops off and picks up to `SEATS` people, and leaves.
 *   • Every passenger pays a landing fee (`FARE`), each way.
 *   • Each Drone Port also makes the tower easier to reach, so more visitors come (`ACCESS`).
 *
 * TO EDIT: change the numbers below. Times are in-game minutes unless they say seconds.
 */
export const DRONES = {
  /** Share of visitors who fly in, while there are seats on the next taxis (see QUEUE_MAX). */
  SHARE: 0.2,
  /** Each Drone Port adds this to the tower's reach (the metro adds 0.7), for up to `ACCESS_PORTS` ports. */
  ACCESS: 0.25,
  ACCESS_PORTS: 2,
  /** Seats in an air taxi. */
  SEATS: 8,
  /** Fewest in-game minutes between taxis at one port. */
  INTERVAL_MIN: 15,
  /** If this many are already waiting to fly in to a port, new visitors come by road instead. */
  QUEUE_MAX: 16,
  /** Landing fee per passenger, each way ($). */
  FARE: 20,
  /** Sim seconds a taxi takes to land (and to take off), and how long it waits on the pad. */
  LAND_S: 1.5,
  DWELL_S: 2.5,
  /** Visitors who fly in are big spenders: the chance they make an extra stop before leaving (others: 0.3). */
  EXTRA_STOP: 0.6,
};
