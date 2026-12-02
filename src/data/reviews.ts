/**
 * REVIEWS — mystery shoppers, their articles, and what an article does to the tower.
 *
 * A mystery shopper walks in from the street, rides your lifts, visits a few of your venues and
 * judges everything they see. When they leave, their paper prints an article with a score from
 * 1★ to 5★. Two kinds of visit:
 *   • Promotion review: once you've met every other item on the next star's checklist, a shopper
 *     comes within a few days. Their score must reach that star's bar (see `review` in stars.ts).
 *   • Surprise review: every week or two, whatever your rank. It only moves reputation.
 * Every article nudges reputation and gives visitor numbers a short boost (or dent).
 */

export const REVIEWS = {
  // ── when they come ──
  /** A promotion review arrives this many game days after you meet the rest of the checklist (random in between). */
  PROMO_DELAY_DAYS: [0.5, 3] as [number, number],
  /** After a failed promotion review, the next one comes this many days later. */
  RETRY_DAYS: 7,
  /** Surprise reviewers come every this many days (random in between). */
  SURPRISE_DAYS: [7, 14] as [number, number],
  /** A new tower's first surprise reviewer comes no sooner than this. */
  FIRST_SURPRISE_DAYS: 6,
  /** Shoppers only walk in between these hours (when most venues are open). */
  ARRIVE_HOURS: [10, 17] as [number, number],

  // ── the visit ──
  /** How many venues they try to visit (fewer if the tower has fewer kinds). */
  STOPS: 3,
  /** They give up and leave after this many game hours inside. */
  MAX_HOURS: 6,
  /** A thought bubble stays up for this many sim seconds (30 sim seconds = one game hour). */
  BUBBLE_S: 20,
  /** A lift wait this long (sim seconds) gets a complaint (20 = 40 game minutes, when people start to get stressed). */
  LONG_WAIT_S: 20,
  /** A lift that comes within this many sim seconds gets praise (5 = 10 game minutes). */
  QUICK_WAIT_S: 5,
  /** A trip longer than this (sim seconds) gets a "long way round" complaint (70 ≈ 2⅓ game hours). */
  LONG_TRIP_S: 70,

  // ── scoring: each part scores 0–100, then they're blended into 1★–5★ ──
  WEIGHTS: { access: 0.3, clean: 0.2, venues: 0.35, vibe: 0.15 },
  /** One terrible area drags the whole score down: this share of the final score is the worst part's score. */
  WORST_PART_WEIGHT: 0.3,
  /** Likewise one terrible moment drags its part down: this share of a part's score is its worst moment. */
  WORST_MOMENT_WEIGHT: 0.25,
  /** Cleanliness score = 100 − dirt × this (dirt runs 0–100). */
  DIRT_PENALTY: 1.2,
  /** Venue score by how many different kinds of venue are open: 1 kind, 2, 4, 8 or more. */
  VARIETY: [[1, 30], [2, 50], [4, 72], [8, 95]] as [number, number][],
  /** Food & shops: a leased venue scores this before upgrades (tenants run it decently). */
  LEASED_BASE: 68,
  /** Venues you run: score by average staff skill (1–5). */
  SKILL_SCORE: [0, 35, 52, 68, 84, 98],
  /** Venues you run: prices above fair lose this many points per 10% over (bargains gain half that). */
  OVERPRICE_PER_10: 9,
  /** Floors this high or more get a "great view" bonus. */
  VIEW_LEVEL: 20,

  // ── what an article does ──
  /** Reputation change per star above or below 3★ (a 5★ article: +10; a 1★ article: −10). */
  REP_PER_STAR: 5,
  /** Visitor boost per star above or below 3★ (0.1 = +10% visitors). It fades each day by FADE. */
  BUZZ_PER_STAR: 0.1,
  BUZZ_FADE: 0.8,
  /** How many past articles the Press tab keeps. */
  KEEP: 24,
};

/** Made-up papers and blogs that send shoppers. */
export const PAPERS = ['The Daily Skyline', 'Metro Ledger', 'City Bites', 'The Urban Courier', 'Weekend Out', 'The Vertical'];

/** Headlines by score. {tower} is replaced with your tower's name. */
export const HEADLINES: [number, string[]][] = [
  [4.5, ['{tower} is the city\'s new must-visit', 'Sky-high standards at {tower}', '{tower} gets almost everything right']],
  [3.5, ['{tower} is worth the trip', 'Plenty to like at {tower}', 'A good afternoon out at {tower}']],
  [2.5, ['{tower}: promising, but rough around the edges', 'Mixed feelings about {tower}', '{tower} could be great, but isn\'t yet']],
  [1.5, ['{tower} has a long way to go', 'Disappointment at {tower}', 'Hard work: an afternoon at {tower}']],
  [0, ['Avoid {tower} for now', '{tower} is not ready for visitors', 'Our worst day out this year: {tower}']],
];

/** Closing lines by score. */
export const VERDICTS: [number, string[]][] = [
  [4.5, ['Go. Then go again.', 'This is what a modern tower should feel like.']],
  [3.5, ['I\'ll be back.', 'Recommended, with small caveats.']],
  [2.5, ['Worth a look if you\'re nearby, but don\'t make a special trip.', 'Fix the basics and this could shine.']],
  [1.5, ['I left in a worse mood than I arrived.', 'Not yet. Maybe next year.']],
  [0, ['Stay away until they sort it out.', 'I won\'t be back.']],
];

/** What each part of the score is called (score breakdown in the article). */
export const PART_NAMES = { access: 'Getting around', clean: 'Cleanliness', venues: 'Food & shops', vibe: 'Atmosphere' };
/** How the article opens its paragraph about the best part… */
export const PART_PRAISE = {
  access: 'Getting around was a breeze.', clean: 'The place was kept beautifully clean.',
  venues: 'The food and shops were the highlight.', vibe: 'It had a great atmosphere.',
};
/** …and about the worst part. */
export const PART_GRIPE = {
  access: 'Getting around was a slog.', clean: 'Cleanliness let it down.',
  venues: 'The food and shops let it down.', vibe: 'The atmosphere fell flat.',
};
