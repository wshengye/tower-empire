/**
 * SECURITY — the Security HQ: guards on patrol, fewer troublemakers and thefts, faster responses.
 *
 * HOW IT WORKS
 *   • A Security HQ (★3, in rooms.ts) has a team of 4. `PATROLLERS` of them walk the tower's public
 *     places (lobbies, sky lobbies, shops and venues, the car park) one floor after another, stopping
 *     a few minutes at each. The rest watch the camera wall.
 *   • With an HQ, trouble at the bar and thefts (shoplifting, stolen laptops) happen `CRIME_MUL` as
 *     often, and theft cards offer a free "check the cameras" option that usually catches them.
 *   • When you send your security team to a fire or trouble, an HQ sends `HQ_CREW` people, who are
 *     due sooner (`HQ_DUE_MIN`, game minutes) and work faster (`HQ_WORK_MUL` × the usual time).
 *     A plain Security Office (2 people) still works as before.
 */
export const SECURITY = {
  /** Guards out on patrol from each HQ. */
  PATROLLERS: 2,
  /** Game minutes a patrol stops at each place, [shortest, longest]. */
  STOP_MIN: [6, 12] as [number, number],
  /** With a Security HQ, bar trouble and thefts come this much as often (0.35 = about a third). */
  CRIME_MUL: 0.35,
  /** Your team from an HQ: how many go, how soon they're due, and how fast they work. */
  HQ_CREW: 4,
  HQ_DUE_MIN: 8,
  HQ_WORK_MUL: 0.6,
};
