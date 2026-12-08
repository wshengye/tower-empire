/**
 * LIFT SERVICE — lifts wear out as they work, and a Maintenance Room's crew services them at night.
 *
 * HOW IT WORKS
 *   • Every lift car has a wear level, from 0 (just serviced) to 1 (worn out). Each stop at a floor
 *     adds `WEAR_PER_STOP`, so the busiest cars wear out first.
 *   • Worn cars jam more. When an emergency comes up, a lift jam is `JAM_FRESH` × as likely as usual
 *     if every car is freshly serviced, and `JAM_WORN` × as likely if they're all worn out. The car
 *     that jams is more likely to be a worn one.
 *   • A Maintenance Room's crew services lifts between `HOURS` (game time, at night when lifts are
 *     quiet). They take the most worn car that is past `SERVICE_FROM`, hold it at its landing, and
 *     work on it for `WORK_MIN` game minutes. It comes back as good as new. One car at a time per room.
 *     If they're called to an emergency, they drop the service and go.
 *   • Fixing a jam also helps: the lift engineer leaves the car as good as new; your maintenance crew
 *     takes off `CREW_FIX_SHARE` of its wear.
 *   • While you're away, cars wear `AWAY_WEAR_PER_DAY` a day, and each Maintenance Room services
 *     `AWAY_CARS_PER_NIGHT` cars a night.
 *
 * SENDING SOMEONE YOURSELF (the lift's panel, Condition: tap "Service" by a car)
 *   • "Send your crew": a Maintenance Room's crew services that car now, at any hour, for free. Their
 *     room has to have nothing else on (another car, an emergency).
 *   • "Call a lift engineer": the lift company's engineer drives over (`ENGINEER_DRIVE_MIN`) and
 *     services it for `ENGINEER_FEE`. No Maintenance Room needed. You pay when you call them, and get
 *     it back if the job can't go ahead (the car or lift is gone, or it jams first).
 *   • Either way the car stops taking new calls, drops off whoever's aboard, then waits at its landing
 *     while they work on it (`WORK_MIN`). A car below `MANUAL_FROM` worn has just been serviced, so
 *     the option isn't offered.
 */
export const LIFT_SERVICE = {
  /** Wear per stop at a floor (1 = worn out). 0.001 = worn out after about 1,000 stops: a week or two for a quiet car, a few days for a busy one. */
  WEAR_PER_STOP: 0.001,
  /** How likely a lift jam is next to the usual odds: all cars fresh from a service … all worn out. */
  JAM_FRESH: 0.3,
  JAM_WORN: 3,
  /** The crew services cars more worn than this. */
  SERVICE_FROM: 0.2,
  /** Game hours the crew services lifts: from, to (1 and 5 = 1am to 5am). */
  HOURS: [1, 5] as [number, number],
  /** Game minutes the crew spends on one car, [shortest, longest]. */
  WORK_MIN: [30, 45] as [number, number],
  /** Fixing a jam, your maintenance crew takes this share of the car's wear off (the lift engineer takes it all). */
  CREW_FIX_SHARE: 0.5,
  /** Away from the game: wear a car picks up each day, and cars each Maintenance Room services each night. */
  AWAY_WEAR_PER_DAY: 0.15,
  AWAY_CARS_PER_NIGHT: 5,
  /** "Call a lift engineer": what it costs, and how long they take to drive over (game minutes, from, to). */
  ENGINEER_FEE: 400,
  ENGINEER_DRIVE_MIN: [20, 35] as [number, number],
  /** Cars less worn than this aren't offered a service (they've just had one). */
  MANUAL_FROM: 0.05,
  /** How a car's condition reads in the lift's panel, by wear (below 0.25 is the first, and so on). */
  CONDITION: ['Good', 'Fair', 'Worn', 'Needs a service'],
};

/** "1am", "5am", "12pm" … for the panels. */
export const clockHour = (h: number) => `${h % 12 || 12}${h % 24 < 12 ? 'am' : 'pm'}`;
