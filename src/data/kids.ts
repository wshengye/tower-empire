/**
 * KIDS — the school run, summer holidays, and somewhere to play (Milestone 10).
 *
 * Who the kids are: in a Family home, everyone after the two parents is a school-age kid (a
 * family of 3 to 5 has 1 to 3 kids). Little ones who go to Daycare are counted separately: one
 * parent drops them off in the morning (see TRIPS.DAYCARE_* in trips.ts).
 *
 * A school day (weekdays, except in the summer holidays when seasons are on):
 *  - around SCHOOL_RUN the kids set off, and a parent who works outside the tower leaves with them;
 *  - with a Tower School in reach (and a free seat) they go there, and stay until it closes;
 *    otherwise they walk out to a school in town and are back home around BACK_HOME;
 *  - if every grown-up in the home works outside the tower, the kids go to a Kids' Club after
 *    school (if there's one in reach) until their parents are home;
 *  - some go out to play after school (a Playground or the Arcade).
 * In the summer holidays the Tower School shuts, kids are home all day and go out to play more,
 * the Kids' Club runs a holiday camp for working families, and kids with nowhere to play get bored.
 *
 * Hours use a 24h clock (7.5 = 07:30). Route costs are in sim seconds (a minute of walking ≈ 60).
 */

export const KIDS = {
  /** The tenant type that has kids, and how many grown-ups a family home has (everyone after them is a kid). */
  TENANT: 'family',
  PARENTS: 2,

  // ── the school run ──
  /** When the kids set off for school (average, and how much it varies, in hours). */
  SCHOOL_RUN: 7.5,
  SCHOOL_RUN_SD: 0.1,
  /** Kids at a school in town are back home around this hour. */
  BACK_HOME: 15.7,
  BACK_HOME_SD: 0.15,
  /** Furthest a family will send the kids to the Tower School or the Kids' Club (route time). */
  SCHOOL_MAX_COST: 300,
  CLUB_MAX_COST: 300,
  /** Kids leave the Tower School or Kids' Club this long before it closes, at most (hours, random). */
  LEAVE_BEFORE_CLOSE: [0.05, 0.5] as [number, number],
  /** In the summer holidays, working families take the kids to the Kids' Club's holiday camp around this hour. */
  CAMP_START: 8.2,

  // ── play ──
  /** Chance of going out to play: after school on a school day, and up to twice a day at weekends and in the holidays. */
  PLAY_AFTER_SCHOOL: 0.35,
  PLAY_WEEKEND: [0.6, 0.35] as [number, number],
  PLAY_HOLIDAY: [0.75, 0.5] as [number, number],
  /** When they go (24h clock). */
  PLAY_AFTER_SCHOOL_WINDOW: [16.1, 18.2] as [number, number],
  PLAY_DAY_WINDOW: [9.5, 18] as [number, number],
  /** Furthest kids go to play (route time). */
  PLAY_MAX_COST: 180,

  // ── happiness for family homes (bonus lines, on top of their usual wants) ──
  SAT: {
    /** A Tower School in reach: a short school run. Scaled down when there are more kids than seats. */
    school: 6,
    /** A Kids' Club in reach, for families where every grown-up works outside the tower. */
    club: 4,
    /** Somewhere to play in reach (a Playground, or the Arcade). */
    play: 3,
    /** Summer holidays with nowhere to play in reach. */
    bored: -6,
  },
};
