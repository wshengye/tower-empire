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
  /** A critic is this many times as likely to head for a kind of place they like (see `likes`). */
  LIKED_WEIGHT: 3,
  /** They give up and leave after this many game hours inside. */
  MAX_HOURS: 6,
  /** A thought bubble stays up for this many sim seconds (30 sim seconds = one game hour). */
  BUBBLE_S: 20,
  /** A lift wait this long (sim seconds) gets a complaint (12 = 24 game minutes). Each critic's `patience` scales it. */
  LONG_WAIT_S: 12,
  /** A lift that comes within this many sim seconds gets praise (4 = 8 game minutes). */
  QUICK_WAIT_S: 4,
  /** A trip (not counting lift waits) this much longer than a fair one gets a "long way round" complaint (15 = 30 game minutes). */
  TRIP_OVER_S: 15,
  /** A lift car this full (share of its capacity) when they squeeze in gets a "packed lift" complaint. */
  CROWDED_SHARE: 0.8,
  /** Score for a packed lift (a critic's `crowdCare` makes it worse). */
  CROWDED_SCORE: 55,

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

// ───────────────────────── the critics ─────────────────────────
/*
 * Each paper sends the same critic every time, and each critic has their own taste:
 *   • weights    how much each part of the visit counts towards their score (they add up to 1)
 *   • likes      room kinds or categories they head for first (3× as likely to pick)
 *   • patience   multiplies how long a lift wait has to be before they complain (below 1 = impatient)
 *   • priceCare  multiplies how hard overpricing hits a venue you run (above 1 = counts every cent)
 *   • crowdCare  how much a packed lift bothers them (1 = normal)
 *   • focus      the extra fact they always mention (see `beat line` in sim/reviews.ts)
 *   • say        their own wording for moments of the visit; anything missing uses SAY below
 *
 * Placeholders in the wording, filled in from what actually happened:
 *   {place} / {Place}  "the Café on 3F" / "The Café on 3F"
 *   {floor}            where they waited for the lift      {wait}   how long they waited
 *   {n}                other people squeezed in the lift   {from} {to}  where a trip started and ended
 *   {time}             how long that trip took             {over}   how much longer than it should
 *   {staff} {role}     a member of staff on duty and their job (venues you run)
 *   {height}           how high a room is, in metres       {clock}  the time of day
 *   {weather}          "sunny", "rainy"…                   {weatherNoun} "sunshine", "rain"…
 *   {n} in variety lines: how many kinds of venue are open
 * Intros also get {when} ("a rainy Tuesday in autumn"), {hours}, {tower}, {stars}, {floors} and {stops}.
 *
 * What they say about a venue (pricey, bargain, greatService… leasedOk) follows what they had there,
 * e.g. "I started at the Café on 3F, where I had the latte ($4.80)." + " Genuinely delicious."
 * Start a line with "food:" to use it only at places to eat and drink, or "other:" for everywhere else
 * (so a food critic never calls a T-shirt delicious).
 */
export type ReviewMoment =
  | 'lobbyDirty' | 'lobbySpotless' | 'lobbyOk' | 'concierge' | 'mediaWall' | 'robots' | 'walkways'
  | 'waitLong' | 'waitQuick' | 'crowded' | 'tripLong' | 'tripOk' | 'tripSlow' | 'stuck' | 'lost'
  | 'closed' | 'full' | 'noStaff'
  | 'view' | 'decor' | 'packed' | 'empty' | 'buzzy' | 'outdoorNice' | 'outdoorPoor'
  | 'dirty' | 'spotless' | 'cleanOk'
  | 'pricey' | 'bargain' | 'greatService' | 'slowService' | 'decent' | 'leasedGreat' | 'leasedMeh' | 'leasedOk'
  | 'varietyRich' | 'varietyMid' | 'varietyPoor' | 'neverIn';

export type CriticFocus = 'tower' | 'waits' | 'menu' | 'spend' | 'family' | 'height';

export interface CriticDef {
  id: string;
  name: string;
  paper: string;
  /** Their job, shown on the byline: "food critic". */
  beat: string;
  /** What they care about, for the "just walked in" notice. */
  cares: string;
  weights: { access: number; clean: number; venues: number; vibe: number };
  likes: string[];
  patience: number;
  priceCare: number;
  crowdCare: number;
  focus: CriticFocus;
  /** How the article opens. */
  intro: string[];
  headlines: [number, string[]][];
  verdicts: [number, string[]][];
  praise?: Partial<Record<'access' | 'clean' | 'venues' | 'vibe', string>>;
  gripe?: Partial<Record<'access' | 'clean' | 'venues' | 'vibe', string>>;
  say: Partial<Record<ReviewMoment, string[]>>;
}

export const CRITICS: CriticDef[] = [
  {
    id: 'skyline', name: 'Margot Ellery', paper: 'The Daily Skyline', beat: 'city columnist',
    cares: 'a bit of everything', focus: 'tower',
    weights: { access: 0.3, clean: 0.2, venues: 0.35, vibe: 0.15 }, likes: [], patience: 1, priceCare: 1, crowdCare: 1,
    intro: [
      'I arrived at {clock} on {when} and spent {hours} at {tower}, a ★{stars} tower of {floors}, stopping at {stops}.',
      'Every so often a tower asks to be taken seriously. I walked into {tower} (★{stars}, {floors}) at {clock} on {when} and tried {stops}.',
    ],
    headlines: [
      [4.5, ['{tower} is the city\'s new must-visit', '{tower} gets almost everything right']],
      [3.5, ['{tower} is worth the trip', 'A good afternoon out at {tower}']],
      [2.5, ['{tower}: promising, but rough around the edges', 'Mixed feelings about {tower}']],
      [1.5, ['{tower} has a long way to go', 'Hard work: an afternoon at {tower}']],
      [0, ['Avoid {tower} for now', '{tower} is not ready for visitors']],
    ],
    verdicts: [
      [4.5, ['Go. Then go again.', 'This is what a modern tower should feel like.']],
      [3.5, ['I\'ll be back.', 'Recommended, with small caveats.']],
      [2.5, ['Worth a look if you\'re nearby, but don\'t make a special trip.', 'Fix the basics and this could shine.']],
      [1.5, ['I left in a worse mood than I arrived.', 'Not yet. Maybe next year.']],
      [0, ['Stay away until they sort it out.', 'I won\'t be back.']],
    ],
    say: {},
  },
  {
    id: 'bites', name: 'Rafael Osei', paper: 'City Bites', beat: 'food critic',
    cares: 'the food above all, and clean kitchens', focus: 'menu',
    weights: { access: 0.15, clean: 0.25, venues: 0.45, vibe: 0.15 }, likes: ['food'], patience: 1.15, priceCare: 1, crowdCare: 1,
    intro: [
      'I came hungry. I arrived at {clock} on {when} and ate my way round {tower}, a ★{stars} tower of {floors}: {stops}.',
      'A tower is only as good as its kitchens. At {clock} on {when} I went looking for lunch at {tower} (★{stars}, {floors}) and ended up at {stops}.',
    ],
    headlines: [
      [4.5, ['Come hungry: {tower} is a feast', 'The best meal I\'ve had all season was at {tower}']],
      [3.5, ['Good eating at {tower}', '{tower} serves up a solid afternoon']],
      [2.5, ['{tower}: the menu needs work', 'Hit and miss at {tower}']],
      [1.5, ['{tower} left a bad taste', 'I went hungry at {tower}']],
      [0, ['Send it back: {tower}', 'Don\'t eat at {tower}']],
    ],
    verdicts: [
      [4.5, ['Book a table. Then book another.', 'Worth crossing the city for.']],
      [3.5, ['I\'d eat here again.', 'Good food, with room for dessert.']],
      [2.5, ['Fine for a quick bite, nothing more.', 'The kitchens need a firmer hand.']],
      [1.5, ['I\'ll be eating elsewhere.', 'Undercooked, in every sense.']],
      [0, ['Avoid. Bring sandwiches.', 'The worst lunch of my year.']],
    ],
    praise: { venues: 'The food was the star.', clean: 'The kitchens and tables were spotless, which tells you a lot.' },
    gripe: { venues: 'The food let it down.', clean: 'Hygiene worried me.' },
    say: {
      pricey: ['food:Good cooking can justify a price; this didn\'t.', 'food:I\'ve eaten better for half that.'],
      bargain: ['food:Honest food at an honest price.', 'food:At that price I nearly ordered seconds.'],
      greatService: ['food:{staff}, the {role}, clearly cares: everything came out just right.', 'food:Bright, confident cooking, and {staff}, the {role}, timed it perfectly.'],
      slowService: ['food:It arrived late and lukewarm; {staff} was doing their best.', 'food:A long wait, then a muddled plate. {staff}, the {role}, needs help.'],
      decent: ['food:Competent, if not memorable.', 'food:Well made, if a little safe.'],
      leasedGreat: ['food:Genuinely delicious. I\'d come back for that alone.', 'food:Fresh, generous and full of flavour.'],
      leasedMeh: ['food:Bland and tired: reheated rather than cooked.', 'food:Soggy, salty and forgettable.'],
      leasedOk: ['food:Nothing wrong, nothing to write home about.', 'food:Perfectly edible.'],
      dirty: ['{Place} had sticky tables and a floor I\'d rather not describe. Where there\'s food, that worries me.'],
      spotless: ['{Place} was spotless, front and back.'],
      varietyRich: ['{n} different kinds of places to eat, drink and shop: a food lover could graze here all day.'],
      varietyPoor: ['For a food lover there\'s almost nothing here.'],
      neverIn: ['I never managed to eat a thing.'],
    },
  },
  {
    id: 'ledger', name: 'Dana Whitlock', paper: 'Metro Ledger', beat: 'business columnist',
    cares: 'time: lift waits and getting around quickly', focus: 'waits',
    weights: { access: 0.45, clean: 0.2, venues: 0.25, vibe: 0.1 },
    likes: ['cafe', 'bar', 'restaurant', 'convenience', 'sushiBar', 'fineDining', 'bakery'], patience: 0.7, priceCare: 0.8, crowdCare: 1.1,
    intro: [
      'I had a gap between meetings, so at {clock} on {when} I put {tower} (★{stars}, {floors}) to the test: {stops}.',
      'Time is the only thing I can\'t buy more of. I spent {hours} at {tower}, a ★{stars} tower of {floors}, arriving at {clock} on {when} and stopping at {stops}.',
    ],
    headlines: [
      [4.5, ['{tower} runs like clockwork', 'Time well spent at {tower}']],
      [3.5, ['{tower} gets you where you\'re going', 'A smooth operator: {tower}']],
      [2.5, ['{tower} needs to pick up the pace', 'Waiting game at {tower}']],
      [1.5, ['{tower} wastes your time', 'Stuck in the slow lane at {tower}']],
      [0, ['{tower}: an afternoon I won\'t get back', 'Gridlock at {tower}']],
    ],
    verdicts: [
      [4.5, ['If only every building worked like this.', 'Efficient, elegant, done.']],
      [3.5, ['I\'d hold a meeting here.', 'Solid. Keep the lifts this quick.']],
      [2.5, ['Leave extra time.', 'Fix the lifts and it\'s a contender.']],
      [1.5, ['Not with my schedule.', 'I\'ve had faster afternoons at the dentist.']],
      [0, ['Write it off.', 'A masterclass in wasted time.']],
    ],
    praise: { access: 'Getting around was fast and painless.' },
    gripe: { access: 'Getting around ate my afternoon.' },
    say: {
      waitLong: ['I stood on {floor} for {wait} waiting for a lift. Time is money, and that was expensive.', '{wait} for a lift on {floor}. I could have cleared my inbox.'],
      waitQuick: ['The lift on {floor} came in {wait}. Efficient.'],
      walkways: ['Moving walkways across the lobby: a few seconds saved, every time. I approve.'],
      concierge: ['The concierge had me on my way to {place} in seconds.'],
      crowded: ['Rush-hour crush: {n} of us packed into one lift car on {floor}.'],
      tripLong: ['{From} to {to}: {time}, roughly {over} more than it should take. That\'s a meeting missed.'],
      tripOk: ['{From} to {to}: no fuss.', 'Straight from {from} to {to}, no time wasted.'],
      greatService: ['{staff}, the {role}, was quick and sharp: in and out in good time.'],
      slowService: ['Slow service; I checked my watch twice.'],
      closed: ['I tried {place}, but it was closed. Nobody had told the sign.'],
    },
  },
  {
    id: 'courier', name: 'Benny Lau', paper: 'The Urban Courier', beat: 'bargain hunter',
    cares: 'value for money', focus: 'spend',
    weights: { access: 0.25, clean: 0.15, venues: 0.45, vibe: 0.15 },
    likes: ['retail', 'fastFood', 'foodCourt', 'bubbleTea', 'marketStalls', 'noodleBar', 'curryHouse'], patience: 1, priceCare: 1.8, crowdCare: 1,
    intro: [
      'How far does your money go at {tower}? I found out at {clock} on {when}, at a ★{stars} tower of {floors}, trying {stops}.',
      'I went to {tower} (★{stars}, {floors}) with my wallet out and my eyes open, arriving at {clock} on {when}. Stops: {stops}.',
    ],
    headlines: [
      [4.5, ['{tower} is the best value in town', 'Big fun, small bill at {tower}']],
      [3.5, ['{tower}: good value, mostly', 'Your money goes far at {tower}']],
      [2.5, ['{tower}: check the prices first', 'Some deals, some duds at {tower}']],
      [1.5, ['{tower} is not worth the money', 'Overpriced and underwhelming: {tower}']],
      [0, ['Keep your wallet shut at {tower}', '{tower} is a rip-off']],
    ],
    verdicts: [
      [4.5, ['Every cent well spent.', 'Tell your friends before the prices go up.']],
      [3.5, ['Fair value. I\'d go back.', 'A decent day out that won\'t break the bank.']],
      [2.5, ['Pick your stops carefully.', 'Go for the cheap bits, skip the rest.']],
      [1.5, ['Your money is better spent elsewhere.', 'Too dear for what you get.']],
      [0, ['Save your money.', 'I want a refund.']],
    ],
    praise: { venues: 'The prices were the highlight.' },
    gripe: { venues: 'Too much of it was overpriced.' },
    say: {
      pricey: ['Daylight robbery.', 'At those prices I\'ll take my wallet elsewhere.'],
      bargain: ['Now that\'s what I call value.', 'Cheaper than the high street, and better.'],
      decent: ['Fair enough for the money.', 'You get what you pay for.'],
      greatService: ['{staff}, the {role}, made it feel worth every cent.', 'Friendly service from {staff}, the {role}, at no extra charge.'],
      leasedGreat: ['Good stuff at a fair price.', 'Worth every cent.', 'I\'d pay that again happily.'],
      leasedMeh: ['Not worth the money.', 'I wanted my money back.'],
      leasedOk: ['Fair value.', 'Reasonable, no more.', 'Priced about right.'],
      view: ['The view from {place}, {height} up, is the best free thing in the building.'],
    },
  },
  {
    id: 'weekend', name: 'Jo Adebayo', paper: 'Weekend Out', beat: 'family days-out blogger',
    cares: 'clean, roomy and fun for the kids', focus: 'family',
    weights: { access: 0.2, clean: 0.3, venues: 0.25, vibe: 0.25 },
    likes: ['leisure', 'bubbleTea', 'fastFood', 'bakery', 'terraceCafe', 'pocketPark', 'arcade', 'cinema', 'toyStore'], patience: 0.85, priceCare: 1.2, crowdCare: 1.6,
    intro: [
      'We took the kids to {tower} (★{stars}, {floors}) on {when}, arriving at {clock}, and tried {stops}.',
      'Two kids, one buggy, {hours}. We tackled {tower}, a ★{stars} tower of {floors}, from {clock} on {when}: {stops}.',
    ],
    headlines: [
      [4.5, ['{tower}: the perfect family day out', 'The kids want to move into {tower}']],
      [3.5, ['A fun family day at {tower}', '{tower} is great with little ones']],
      [2.5, ['{tower} with kids? Plan ahead', '{tower}: some fun, some tantrums']],
      [1.5, ['{tower} is hard work with kids', 'Tears before teatime at {tower}']],
      [0, ['Don\'t take the kids to {tower}', 'Our worst family day out: {tower}']],
    ],
    verdicts: [
      [4.5, ['The kids are already asking when we\'re going back.', 'Family day out, sorted.']],
      [3.5, ['A good day for all of us.', 'Recommended for families.']],
      [2.5, ['Fine for an hour, but bring snacks.', 'Grown-ups might enjoy it more than the kids.']],
      [1.5, ['We left early.', 'Not one for the little ones.']],
      [0, ['Never again with the kids.', 'Avoid with children.']],
    ],
    praise: { vibe: 'The kids loved the atmosphere.', clean: 'Everywhere was clean, which every parent notices.' },
    gripe: { access: 'Getting round with a buggy was a nightmare.', clean: 'It was too grubby for little hands.' },
    say: {
      lobbyDirty: ['The lobby was grubby: litter and sticky doors, not a great start with little ones.'],
      robots: ['The kids chased the little robot cleaners round the lobby. Best free entertainment in the building.'],
      waitLong: ['{wait} waiting for a lift on {floor} with two restless kids felt like a week.'],
      waitQuick: ['The lift on {floor} came in {wait}, before the kids could get bored.'],
      crowded: ['Getting the buggy into a lift with {n} other people on {floor} was not fun.'],
      packed: ['{Place} was packed; we kept losing each other.'],
      empty: ['{Place} was almost empty at {clock}. The kids found it a bit eerie.'],
      buzzy: ['{Place} was lively and the kids loved it.'],
      dirty: ['{Place} was grubby. Not somewhere I\'d let the kids touch anything.'],
      spotless: ['{Place} was spotless, which every parent notices.'],
      outdoorNice: ['The kids ran around {place} in the {weatherNoun} while I sat down for once.'],
      outdoorPoor: ['We tried {place}, but in the {weatherNoun} nobody wanted to stay.'],
      greatService: ['{staff}, the {role}, was brilliant with the kids.'],
      leasedGreat: ['food:The kids devoured it.', 'food:Clean plates all round, even from the fussy one.', 'other:The kids loved it.', 'Big smiles all round.'],
      leasedOk: ['Fine for a family stop.', 'Nobody complained, which counts as a win.'],
      leasedMeh: ['The kids were bored within minutes.', 'Not much there for a family.'],
      pricey: ['That adds up fast with a family.'],
    },
  },
  {
    id: 'vertical', name: 'Ines Varga', paper: 'The Vertical', beat: 'design columnist',
    cares: 'views, style and atmosphere', focus: 'height',
    weights: { access: 0.2, clean: 0.2, venues: 0.2, vibe: 0.4 },
    likes: ['leisure', 'fineDining', 'rooftopBar', 'observationDeck', 'skyGarden', 'skyPavilion', 'terraceGarden', 'terraceCafe'], patience: 1, priceCare: 0.6, crowdCare: 1,
    intro: [
      'I judge buildings by how they feel. I arrived at {tower} (★{stars}, {floors}) at {clock} on {when} and walked through {stops}.',
      'A tower should lift the spirits as well as the people. At {clock} on {when} I spent {hours} at {tower}, a ★{stars} tower of {floors}, visiting {stops}.',
    ],
    headlines: [
      [4.5, ['{tower} is a triumph of the skyline', 'Rare grace at {tower}']],
      [3.5, ['{tower} has real presence', 'Something special is rising at {tower}']],
      [2.5, ['{tower}: good bones, no soul yet', 'Unfinished business at {tower}']],
      [1.5, ['{tower} is a missed opportunity', 'Function without feeling at {tower}']],
      [0, ['{tower} is an eyesore inside', 'Nothing to look at: {tower}']],
    ],
    verdicts: [
      [4.5, ['Architecture at its most generous.', 'The skyline is better for it.']],
      [3.5, ['Well worth a look.', 'Give it time to mature; it\'s nearly there.']],
      [2.5, ['It needs a designer\'s eye.', 'Pleasant, but forgettable.']],
      [1.5, ['A building that doesn\'t care how you feel.', 'Missed potential on every floor.']],
      [0, ['Hard to love.', 'I left wanting to forget it.']],
    ],
    praise: { vibe: 'The building has real atmosphere.' },
    gripe: { vibe: 'It has no atmosphere to speak of.' },
    say: {
      lobbyDirty: ['The lobby is a building\'s handshake, and this one was grubby.'],
      lobbySpotless: ['The lobby was immaculate, a good first gesture.'],
      mediaWall: ['The lobby\'s media wall is bold, perhaps too bold, but it gives the room a pulse.'],
      view: ['From {place}, {height} up, the city spreads out like a map. Breathtaking.', 'The view from {place} ({height} up) alone justifies the trip.'],
      decor: ['{Place} has been fitted out with real care: good materials, good light.'],
      empty: ['{Place} was empty at {clock}: a beautiful room with no life in it.'],
      packed: ['{Place} was so packed you couldn\'t see the room.'],
      buzzy: ['{Place} felt alive: well proportioned and well used.'],
      outdoorNice: ['{Place}, open to a {weather} sky, is the building at its best.'],
      outdoorPoor: ['{Place} would be lovely, but not in the {weatherNoun}.'],
      dirty: ['{Place} was neglected: scuffs and grime undo whatever the designers intended.'],
    },
  },
];

/** Wording for every moment, used when a critic has none of their own. */
export const SAY: Record<ReviewMoment, string[]> = {
  lobbyDirty: ['The ground-floor lobby was grubby: litter, scuffed floors, sticky doors.', 'First impressions matter, and the lobby was dirty.'],
  lobbySpotless: ['The lobby was spotless when I walked in at {clock}.', 'I walked into a gleaming lobby.'],
  lobbyOk: ['The lobby could have done with a mop.'],
  concierge: ['The concierge sent me straight to {place}.', 'A friendly concierge pointed me to {place}.'],
  mediaWall: ['A giant media wall in the lobby stopped me in my tracks.', 'The lobby\'s media wall had a small crowd watching it.'],
  robots: ['Little robot cleaners hummed around the lobby, keeping it spotless.'],
  walkways: ['Moving walkways whisked me across the lobby.'],
  waitLong: ['I waited {wait} for a lift on {floor}.', 'The lift on {floor} took {wait} to come.'],
  waitQuick: ['The lift on {floor} came in {wait}. I barely broke stride.', 'Lifts came quickly: {wait} on {floor}.'],
  crowded: ['The lift on {floor} was rammed: I squeezed in with {n} other people.'],
  tripLong: ['Getting from {from} to {to} took {time}, about {over} longer than it should.'],
  tripOk: ['Getting from {from} to {to} was easy.', 'From {from} to {to} without a hitch.', 'Finding my way from {from} to {to} was simple.'],
  tripSlow: ['Getting from {from} to {to} took a while.', 'From {from} to {to} was slower than it should be.'],
  stuck: ['I couldn\'t find a way to {place}.'],
  lost: ['I got lost: there was no way through.'],
  closed: ['I tried {place}, but it was closed.'],
  full: ['I tried {place}, but it was full.'],
  noStaff: ['I tried {place}, but it was too short-staffed to serve me.'],
  view: ['The view from {place}, {height} up, was stunning.'],
  decor: ['{Place} has been beautifully done up.'],
  packed: ['{Place} was packed. I could barely move.'],
  empty: ['{Place} was almost empty at {clock}, which never feels great.'],
  buzzy: ['{Place} had a nice buzz.'],
  outdoorNice: ['Sitting out at {place} on a {weather} day was a joy.'],
  outdoorPoor: ['{Place} was a washout in the {weatherNoun}.'],
  dirty: ['{Place} needed a good clean.'],
  spotless: ['{Place} was spotless.'],
  cleanOk: ['{Place} was clean enough.'],
  pricey: ['Steep for what you get.', 'The prices made me wince.', 'Good, but not at that price.'],
  bargain: ['A bargain.', 'Great value.', 'I\'d happily have paid more.'],
  greatService: ['{staff}, the {role}, really knew what they were doing.', '{staff}, the {role}, made it a pleasure.', 'Slick, friendly service from {staff}, the {role}.'],
  slowService: ['Service was slow and muddled; {staff} looked swamped.', 'I waited ages; {staff}, the {role}, was out of their depth.', 'Slow and disorganised.'],
  decent: ['Decent.', 'Fine, if unremarkable.', 'No complaints.'],
  leasedGreat: ['Excellent.', 'Really very good.', 'food:Delicious, and properly made.', 'A highlight of the day.'],
  leasedMeh: ['It felt tired and half-hearted.', 'Forgettable.', 'It needs a refresh.'],
  leasedOk: ['Perfectly pleasant.', 'Nice enough.', 'Solid, if not exciting.'],
  varietyRich: ['There\'s real choice here: {n} different kinds of places to eat, drink and shop.'],
  varietyMid: ['There are {n} kinds of places to eat, drink and shop.'],
  varietyPoor: ['There is only one kind of place to go.'],
  neverIn: ['I never managed to get into a single place.'],
};

/**
 * The middle of the article: what they had at each stop, in order. {place}, {verb} ("had",
 * "picked up", "paid for"), {items} and {price}. A stop with nothing to buy uses `browse`.
 */
export const ORDER_LINES = {
  only: ['At {place} I {verb} {items} ({price}).', 'I headed for {place} and {verb} {items} ({price}).'],
  first: ['I started at {place}, where I {verb} {items} ({price}).', 'First stop: {place}. I {verb} {items} ({price}).'],
  next: ['Next came {place}: I {verb} {items} ({price}).', 'Then on to {place}, where I {verb} {items} ({price}).'],
  last: ['I finished at {place} and {verb} {items} ({price}).', 'Last stop: {place}, where I {verb} {items} ({price}).'],
  browse: ['I had a look round {place}.', 'I stopped at {place}.'],
};
/** The verb for what they did at a venue, by its category (anything else: "paid for"). */
export const ORDER_VERBS: Record<string, string> = { food: 'had', retail: 'picked up' };

/** How the weather reads in a sentence: "a rainy Tuesday", "in the rain". */
export const WEATHER_WORDS: Record<string, [string, string]> = {
  clear: ['sunny', 'sunshine'], cloudy: ['grey', 'gloom'], rain: ['rainy', 'rain'],
  storm: ['stormy', 'storm'], heat: ['sweltering', 'heat'], snow: ['snowy', 'snow'],
};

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
