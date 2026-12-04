/**
 * EVENTS — decision cards that pop up now and then and make you choose.
 *
 * When one comes up the game pauses until you pick an option. Options give a hint, not the
 * exact result: most outcomes involve some luck (`chance`), and some only play out later
 * (`delayHours`), when a follow-up message tells you how it went.
 *
 * Events only use what your tower already has: each one names a `subject` it needs (a tenant
 * near something noisy, a business you run, a vacant home…) and won't appear without it.
 * Effects are kept mild on purpose: a bad call costs some money, reputation or happiness for a
 * few days, or at worst one tenant moving out. Nothing takes away a star.
 *
 * MONEY: amounts are written for a small tower earning about $3,000 a day and are scaled to
 * your tower's actual income when the card appears (at least ×0.4, at most ×30). Set
 * `exact: true` on a choice to charge exactly its cost instead.
 *
 * TEXT: {who} = the tenant (e.g. "the family"), {place} = the room (e.g. "Bean There, the Café on 3F"),
 * {other} = the second place involved (e.g. the noisy bar next door), {dirt} = how clean the
 * subject is ("spotless" … "filthy"), {chef} = a celebrated chef's name, {guide} = the food guide's name.
 * A capital {Who} or {Place} starts a sentence.
 */

import type { RoomKind } from './rooms';
import type { SeasonId, Weather } from './seasons';

export const EVENTS = {
  /** Days between events (random in between). */
  EVERY_DAYS: [3, 6] as [number, number],
  /** The first event comes no sooner than this many days into a new tower. */
  FIRST_DAYS: 3,
  /** Events only pop up between these hours. */
  HOURS: [9, 19] as [number, number],
  /** Don't repeat any of the last this-many events. */
  NO_REPEAT: 5,
  /** Money is scaled by (your income a day ÷ this). */
  MONEY_BASE: 3000,
  MONEY_SCALE: [0.4, 30] as [number, number],
};

export type Scope =
  | 'subject' // the room the event is about
  | 'other' // the second room (e.g. the noisy neighbour)
  | 'floor' // everyone on the subject's floor
  | 'tenants' // every home and office
  | 'homes'
  | 'offices';

export type Effect =
  /** Dollars (scaled; negative = a cost). */
  | { money: number }
  /** Reputation points (0–100 scale). */
  | { rep: number }
  /** Satisfaction points for a while. */
  | { sat: number; on: Scope; days: number }
  /** Rent change for a while (−0.15 = 15% off; 1 = double). */
  | { rent: number; on: Scope; days: number }
  /** More (or fewer) visitors for a while (0.3 = +30%). */
  | { visitors: number; days: number }
  /** More (or fewer) customers choose this venue for a while. */
  | { customers: number; on: 'subject' | 'other'; days: number }
  /** The subject venue shuts for this many game hours. */
  | { closed: number }
  /** Make a place dirty (0–100), or clean it. */
  | { dirt: number; on: 'subject' | 'lobby' }
  | { clean: 'subject' }
  /** The subject's tenants move out. */
  | { leave: true }
  /** One of the subject business's staff quits. */
  | { quit: true }
  /** The subject business's whole team gets this pay rise (0.1 = +10%). */
  | { raise: number }
  /** Install this upgrade (an id from upgrades.ts) on the subject, free. */
  | { upgrade: string }
  /** Lease the (vacant) subject straight away. */
  | { lease: true }
  /** The hotel's guest rating, in points (0–100 scale). */
  | { hotelRating: number }
  /** More (or fewer) hotel bookings for a while (0.4 = +40%). */
  | { bookings: number; days: number }
  /** Book the (free) subject hotel room for this many nights, starting tonight. */
  | { vip: number }
  /** Book up to `block` free hotel rooms for `nights` nights, at `rate` × the nightly rate. */
  | { block: number; nights: number; rate: number }
  /** The guests in the subject hotel room check out now. */
  | { checkout: true }
  /** Book the subject function room on the next `fnBook` free weekdays, at `fee` × the usual fee. */
  | { fnBook: number; fee: number }
  /** Book a show of this event type (data/functions.ts) in the subject venue on its next free day that suits it,
   *  at `fee` × the usual fee and `crowd` × the usual number of guests (a sell-out brings more). */
  | { show: string; fee: number; crowd?: number }
  /** Host the season's festival for this many days: decorations in the lobby and extra customers for its places (data/seasons.ts). */
  | { festival: number }
  /** The food guide's inspector gives a verdict on the subject now, with this much added to (or taken off) its quality (data/guide.ts). */
  | { inspect: number }
  /** The subject's food quality changes by this much for a while. */
  | { quality: number; days: number }
  /** The subject loses one Brass Spoon (if it has any). */
  | { spoons: -1 }
  /** Lease the (vacant) subject to the celebrated chef named on the card ({chef}): a level-4 tenant (data/brands.ts). */
  | { chef: true };

export interface Outcome {
  /** Relative chance (outcomes of a choice are weighed against each other). */
  chance: number;
  /** Only possible when the subject is this dirty (0–100). */
  dirtBelow?: number;
  dirtAtLeast?: number;
  text: string;
  effects: Effect[];
  /** Plays out this many game hours later, with a follow-up message. */
  delayHours?: number;
}

export interface Choice {
  label: string;
  hint: string;
  /** Only offered when the tower has one of these. */
  needs?: RoomKind;
  /** Paid when you choose it (scaled, unless `exact`). */
  cost?: number;
  exact?: boolean;
  outcomes: Outcome[];
}

export type Subject =
  | 'tower' // no particular room
  | 'lobby' // the ground-floor lobby
  | 'noisyNeighbour' // a home or office next to something noisy ({other} is the noise)
  | 'unhappyTenant' // a home or office whose tenants aren't happy
  | 'runTeam' // a business you run, with at least 2 staff
  | 'foodVenue' // a café, restaurant, bar… (dirtier ones come up more)
  | 'dining' // a restaurant, bar or food court that could host a party
  | 'vacantHome' // an empty home
  | 'startupOffice' // an office rented by a startup
  | 'freeSuite' // a free, made-up hotel room (Suites come up most), when there's a Front Desk
  | 'partyRoom' // a hotel room with guests checked in (Suites come up most)
  | 'hotelBlock' // at least 6 free hotel rooms, and a Front Desk
  | 'fnRoomFree' // a Conference Room or Ballroom with free weekdays coming up
  | 'arenaFree' // a Sky Arena with a free Friday or Saturday in the next 10 days
  | 'expoFree' // an Expo Hall with two free days in the next 10
  | 'shop' // a shop that's trading (not a café or restaurant)
  | 'basementRoom' // a let unit or venue on a basement floor
  | 'outdoorPlace' // a terrace, plaza or rooftop place that's open for business (data/seasons.ts OUTDOOR)
  | 'office' // an office with tenants
  | 'guideVenue' // the café, restaurant or bar the food guide's inspector picked (only through the guide: sim/guide.ts)
  | 'vacantFood' // an empty restaurant unit that's open for rent (bigger ones come up more)
  | 'familyHome' // a family home with school-age kids (data/kids.ts)
  | 'kidsPlace'; // a Playground, Kids' Club or Tower School that's open for business

export interface EventDef {
  id: string;
  /** Shown as a tag on the card. */
  kind: 'Tenant drama' | 'Staff drama' | 'Guest drama' | 'City news' | 'Offer' | 'Weather' | 'Season' | 'Festival' | 'Food guide';
  emoji: string;
  title: string;
  subject: Subject;
  /** Only once the tower has at least this much. */
  min?: { stars?: number; floors?: number; tenants?: number; venues?: number };
  /** How often it comes up compared with the others. */
  weight: number;
  /** A crime (a theft): a Security HQ makes it rarer (see data/security.ts). */
  crime?: boolean;
  /** Only in these seasons (data/seasons.ts). */
  seasons?: SeasonId[];
  /** Only on days with this weather, from ★2 (data/seasons.ts). */
  weather?: Weather[];
  /** The season's festival: never random, it's offered once a season from ★3 (data/seasons.ts). */
  festival?: SeasonId;
  text: string;
  choices: Choice[];
}

export const EVENT_DEFS: EventDef[] = [
  // ───────────── tenant & staff drama ─────────────
  {
    id: 'shoplifter', kind: 'Tenant drama', emoji: '🛍️', title: 'Shoplifter', subject: 'shop', weight: 2, crime: true,
    text: 'A shoplifter walked out of {place} with an armful of stock, and the shopkeeper wants to know what you\'re doing about security.',
    choices: [
      {
        label: 'Have your guards check the cameras', hint: 'Your Security HQ watches every floor. Free.', needs: 'securityHq',
        outcomes: [
          { chance: 3, text: 'Your guards spotted them on camera and stopped them at the door. The stock is back on the shelves.', effects: [{ sat: 6, on: 'subject', days: 4 }, { rep: 1 }] },
          { chance: 1, text: 'They slipped out before your guards reached the lobby, but the shopkeeper saw you try.', effects: [{ sat: 2, on: 'subject', days: 3 }] },
        ],
      },
      {
        label: 'Cover the lost stock', hint: 'Keeps the shopkeeper sweet.', cost: 250,
        outcomes: [{ chance: 1, text: 'You paid for the stolen goods. The shopkeeper is grateful.', effects: [{ sat: 4, on: 'subject', days: 4 }] }],
      },
      {
        label: 'Report it to the police', hint: 'Free, but they\'re busy.',
        outcomes: [
          { chance: 1, delayHours: 24, text: 'The police caught the shoplifter at another shop and brought some of the stock back.', effects: [{ sat: 3, on: 'subject', days: 3 }] },
          { chance: 2, text: 'The police took a statement, and that was that. The shopkeeper isn\'t impressed.', effects: [{ sat: -5, on: 'subject', days: 4 }] },
        ],
      },
    ],
  },
  {
    id: 'laptops', kind: 'Tenant drama', emoji: '💻', title: 'Laptops stolen', subject: 'office', min: { floors: 3 }, weight: 1.5, crime: true,
    text: 'Three laptops went missing from {place} overnight. {Who} are rattled and asking how someone just walked in.',
    choices: [
      {
        label: 'Have your guards go through the footage', hint: 'Your Security HQ records every floor. Free.', needs: 'securityHq',
        outcomes: [
          { chance: 3, text: 'Your guards traced it to a fake courier and passed the footage to the police, who got the laptops back.', effects: [{ sat: 6, on: 'subject', days: 5 }, { rep: 1 }] },
          { chance: 1, text: 'The footage shows a hooded figure but no face. {Who} appreciate the effort.', effects: [{ sat: 1, on: 'subject', days: 3 }] },
        ],
      },
      {
        label: 'Replace the laptops', hint: 'Dear, but it settles things.', cost: 900,
        outcomes: [{ chance: 1, text: 'New laptops arrived the same day and {who} are back at work.', effects: [{ sat: 3, on: 'subject', days: 4 }] }],
      },
      {
        label: 'Fit card readers on their floor', hint: 'Better locks from now on.', cost: 400,
        outcomes: [{ chance: 1, text: 'Card readers went in. Everyone on the floor feels safer, though the laptops are gone.', effects: [{ sat: 2, on: 'floor', days: 6 }] }],
      },
      {
        label: 'Leave it to their insurance', hint: 'Free.',
        outcomes: [{ chance: 1, text: '{Who} are claiming on their insurance, and grumbling about the building.', effects: [{ sat: -7, on: 'subject', days: 5 }] }],
      },
    ],
  },
  {
    id: 'noise', kind: 'Tenant drama', emoji: '🔊', title: 'Noise complaint', subject: 'noisyNeighbour', weight: 3,
    text: '{Who} renting {place} has had enough of the noise from {other} and wants something done.',
    choices: [
      { label: 'Pay for soundproofing', hint: 'Fixes it for good.', cost: 900, exact: true,
        outcomes: [{ chance: 1, text: 'Soundproofing went in. Peace at last.', effects: [{ upgrade: 'soundproofing' }, { sat: 6, on: 'subject', days: 5 }] }] },
      { label: 'Ask {other} to keep it down', hint: 'Free, but they may not take it well.',
        outcomes: [
          { chance: 0.65, text: '{Other} agreed to turn it down. Everyone is happier.', effects: [{ sat: 8, on: 'subject', days: 5 }] },
          { chance: 0.35, text: '{Other} didn\'t like being told off, and some regulars stayed away.', effects: [{ sat: 4, on: 'subject', days: 3 }, { customers: -0.25, on: 'other', days: 3 }] },
        ] },
      { label: 'Ignore it', hint: 'They\'re already annoyed…',
        outcomes: [{ chance: 1, text: 'They\'re still fuming about it.', effects: [{ sat: -12, on: 'subject', days: 5 }] }] },
    ],
  },
  {
    id: 'rentCut', kind: 'Tenant drama', emoji: '🏷️', title: 'Rent too high?', subject: 'unhappyTenant', weight: 3,
    text: '{Who} renting {place} says the rent is too high for what they get, and will leave unless it comes down.',
    choices: [
      { label: 'Cut their rent 15% for two weeks', hint: 'They\'ll stay, and cheer up.',
        outcomes: [{ chance: 1, text: 'They\'re staying, and seem a lot happier.', effects: [{ rent: -0.15, on: 'subject', days: 14 }, { sat: 12, on: 'subject', days: 14 }] }] },
      { label: 'Offer a free makeover instead', hint: 'Costs a bit up front; usually works.', cost: 700,
        outcomes: [
          { chance: 0.8, text: 'They loved the makeover and stayed.', effects: [{ sat: 15, on: 'subject', days: 14 }] },
          { chance: 0.2, text: 'They took the makeover… and handed in their notice anyway.', effects: [{ leave: true }], delayHours: 24 },
        ] },
      { label: 'Refuse', hint: 'Call their bluff.',
        outcomes: [
          { chance: 0.5, text: 'They were bluffing. Grumpy, but staying.', effects: [{ sat: -8, on: 'subject', days: 7 }], delayHours: 12 },
          { chance: 0.5, text: 'They meant it, and have moved out.', effects: [{ leave: true }], delayHours: 12 },
        ] },
    ],
  },
  {
    id: 'raise', kind: 'Staff drama', emoji: '💼', title: 'Staff want a raise', subject: 'runTeam', weight: 2,
    text: 'The team at {place} say they\'re stretched thin and want a 10% pay rise.',
    choices: [
      { label: 'Give them the raise', hint: 'Wages up 10% from now on.',
        outcomes: [{ chance: 1, text: 'The team is grateful, and it shows in the service.', effects: [{ raise: 0.1 }, { customers: 0.1, on: 'subject', days: 5 }] }] },
      { label: 'A one-off bonus instead', hint: 'Cheaper, but may not be enough.', cost: 300,
        outcomes: [
          { chance: 0.7, text: 'The bonus did the trick, for now.', effects: [] },
          { chance: 0.3, text: 'They took the bonus, but one of them quit anyway.', effects: [{ quit: true }], delayHours: 24 },
        ] },
      { label: 'Say no', hint: 'Risky: they might walk out.',
        outcomes: [
          { chance: 0.4, text: 'They grumbled, but got back to work.', effects: [{ customers: -0.1, on: 'subject', days: 3 }] },
          { chance: 0.35, text: 'One of them quit in protest.', effects: [{ quit: true }] },
          { chance: 0.25, text: 'The team walked out for the afternoon. The doors stayed shut.', effects: [{ closed: 5 }] },
        ] },
    ],
  },
  {
    id: 'foodScare', kind: 'Tenant drama', emoji: '🤢', title: 'Food scare', subject: 'foodVenue', weight: 2,
    text: 'A customer posted online that they got ill after eating at {place}. It\'s being shared around. (It\'s {dirt} in there right now.)',
    choices: [
      { label: 'Close today for a deep clean', hint: 'Lose some trade, protect your name.',
        outcomes: [{ chance: 1, text: 'The deep clean was done and shared online. People were reassured.', effects: [{ closed: 8 }, { clean: 'subject' }, { rep: 1 }] }] },
      { label: 'Post a statement and stay open', hint: 'Might blow over. Might not.',
        outcomes: [
          { chance: 0.75, dirtBelow: 40, text: 'It blew over within a day.', effects: [], delayHours: 8 },
          { chance: 0.25, dirtBelow: 40, text: 'The story spread. Customers stayed away and the tower\'s name took a knock.', effects: [{ rep: -4 }, { customers: -0.3, on: 'subject', days: 3 }, { quality: -5, days: 7 }], delayHours: 8 },
          { chance: 0.3, dirtAtLeast: 40, text: 'It blew over, luckily.', effects: [], delayHours: 8 },
          { chance: 0.7, dirtAtLeast: 40, text: 'More customers came forward. The place was dirty, everyone knows it now, and the food guide took note.', effects: [{ rep: -6 }, { customers: -0.35, on: 'subject', days: 4 }, { quality: -10, days: 14 }, { spoons: -1 }], delayHours: 8 },
        ] },
      { label: 'Offer the customer free meals', hint: 'Costs a little; good press, usually.', cost: 150,
        outcomes: [
          { chance: 0.8, text: 'The customer updated their post to praise how you handled it.', effects: [{ rep: 2 }] },
          { chance: 0.2, text: 'They took the meals and kept the post up anyway.', effects: [{ rep: -2 }] },
        ] },
    ],
  },
  {
    id: 'inspection', kind: 'Tenant drama', emoji: '📋', title: 'Health inspector at the door', subject: 'foodVenue', weight: 2,
    text: 'A health inspector wants a surprise look at {place}. It\'s {dirt} in there right now.',
    choices: [
      { label: 'Let them in', hint: 'Fine, if it\'s clean.',
        outcomes: [
          { chance: 1, dirtBelow: 30, text: 'Passed with top marks. The certificate is on the wall.', effects: [{ rep: 2 }, { customers: 0.1, on: 'subject', days: 5 }] },
          { chance: 1, dirtAtLeast: 30, text: 'They found problems: a fine, and closed while it\'s cleaned.', effects: [{ money: -400 }, { closed: 4 }, { clean: 'subject' }] },
        ] },
      { label: 'Ask them to come back tomorrow', hint: 'Buys time to clean, if they agree.',
        outcomes: [
          { chance: 0.6, text: 'They agreed. It was cleaned overnight and passed in the morning.', effects: [{ clean: 'subject' }] },
          { chance: 0.4, text: 'They didn\'t like that one bit: a fine for obstruction.', effects: [{ money: -300 }, { rep: -2 }] },
        ] },
    ],
  },

  // ───────────── city & economy ─────────────
  {
    id: 'downturn', kind: 'City news', emoji: '📉', title: 'Downturn coming', subject: 'tower', min: { tenants: 8 }, weight: 1.5,
    text: 'Economists say a downturn is coming. Your tenants are nervous about money.',
    choices: [
      { label: 'Give everyone 10% off for a week', hint: 'Less rent, much happier tenants.',
        outcomes: [{ chance: 1, text: 'Tenants appreciated it, and word got round that you\'re a fair landlord.', effects: [{ rent: -0.1, on: 'tenants', days: 7 }, { sat: 8, on: 'tenants', days: 7 }, { rep: 2 }] }] },
      { label: 'Hold the rents', hint: 'Keep the money; it might get tense.',
        outcomes: [
          { chance: 0.5, text: 'The downturn was mild. Nobody seemed to mind.', effects: [], delayHours: 24 },
          { chance: 0.5, text: 'The downturn bit, and tenants are feeling the squeeze.', effects: [{ sat: -8, on: 'tenants', days: 7 }], delayHours: 24 },
        ] },
    ],
  },
  {
    id: 'tourists', kind: 'City news', emoji: '🧳', title: 'Tourist boom', subject: 'tower', min: { venues: 2 }, weight: 1.5,
    text: 'A travel show just featured the city. Tourists are pouring in this week.',
    choices: [
      { label: 'Advertise to them', hint: 'Pay for more visitors.', cost: 500,
        outcomes: [{ chance: 1, text: 'The ads worked: the tower is buzzing with tourists.', effects: [{ visitors: 0.45, days: 3 }] }] },
      { label: 'Let them find you', hint: 'Free; some will come anyway.',
        outcomes: [{ chance: 1, text: 'A few extra tourists found their way in.', effects: [{ visitors: 0.15, days: 3 }] }] },
    ],
  },
  {
    id: 'festival', kind: 'City news', emoji: '🎪', title: 'Street festival', subject: 'lobby', min: { venues: 1 }, weight: 1.5,
    text: 'The city is closing your street for a food festival. Crowds are expected all day.',
    choices: [
      { label: 'Sponsor a stall', hint: 'Costs money; brings crowds and goodwill.', cost: 400,
        outcomes: [{ chance: 1, text: 'Your stall was a hit, and the crowds came inside.', effects: [{ visitors: 0.5, days: 1 }, { rep: 3 }] }] },
      { label: 'Just let it happen', hint: 'Free. Crowds bring mess.',
        outcomes: [{ chance: 1, text: 'Festival-goers wandered in, and left the lobby a mess.', effects: [{ visitors: 0.25, days: 1 }, { dirt: 50, on: 'lobby' }] }] },
    ],
  },
  {
    id: 'rules', kind: 'City news', emoji: '🏛️', title: 'New city rules', subject: 'tower', min: { floors: 6 }, weight: 1,
    text: 'The city has new accessibility rules (clearer signs, ramps, hearing loops) and towers like yours must comply.',
    choices: [
      { label: 'Do the work now', hint: 'Costs money, earns goodwill.', cost: 900,
        outcomes: [{ chance: 1, text: 'The work is done, and disability groups praised the tower.', effects: [{ rep: 3 }] }] },
      { label: 'Wait and see', hint: 'An inspector might not check… or might fine you.',
        outcomes: [
          { chance: 0.55, text: 'No inspector came. You saved the money, for now.', effects: [], delayHours: 48 },
          { chance: 0.45, text: 'An inspector came round and fined you for not complying.', effects: [{ money: -1600 }, { rep: -2 }], delayHours: 48 },
        ] },
      { label: 'Appeal', hint: 'A coin toss, with legal fees either way.', cost: 250,
        outcomes: [
          { chance: 0.5, text: 'Appeal won: your tower was already close enough.', effects: [], delayHours: 24 },
          { chance: 0.5, text: 'Appeal lost: you had to pay for the work anyway.', effects: [{ money: -900 }], delayHours: 24 },
        ] },
    ],
  },

  // ───────────── offers & gambles ─────────────
  {
    id: 'film', kind: 'Offer', emoji: '🎬', title: 'Film crew', subject: 'lobby', weight: 1.5,
    text: 'A film studio wants to shoot a scene in your lobby. They\'ll pay well.',
    choices: [
      { label: 'Say yes', hint: 'Good money; film crews can be messy.',
        outcomes: [
          { chance: 0.7, text: 'The shoot went smoothly and the cheque cleared.', effects: [{ money: 1200 }, { rep: 2 }] },
          { chance: 0.3, text: 'Good money, but they left a mess and blocked the doors for hours.', effects: [{ money: 1200 }, { dirt: 60, on: 'lobby' }, { sat: -5, on: 'tenants', days: 2 }] },
        ] },
      { label: 'Say no', hint: 'No risk, no reward.', outcomes: [{ chance: 1, text: 'They found another location.', effects: [] }] },
    ],
  },
  {
    id: 'celebrity', kind: 'Offer', emoji: '🌟', title: 'A famous tenant', subject: 'vacantHome', weight: 1,
    text: 'A famous singer wants to rent {place} for two weeks, at double the rent. Their entourage comes too.',
    choices: [
      { label: 'Welcome them', hint: 'Double rent. Fans might follow, and so might parties.',
        outcomes: [
          { chance: 0.6, text: 'They were charming. Fans flocked to the tower and the papers loved it.', effects: [{ lease: true }, { rent: 1, on: 'subject', days: 14 }, { visitors: 0.15, days: 5 }, { rep: 3 }] },
          { chance: 0.4, text: 'Double rent, but the late-night parties have the neighbours fuming.', effects: [{ lease: true }, { rent: 1, on: 'subject', days: 14 }, { sat: -8, on: 'floor', days: 5 }] },
        ] },
      { label: 'Politely decline', hint: 'Keep things quiet.', outcomes: [{ chance: 1, text: 'They booked a hotel instead.', effects: [] }] },
    ],
  },
  {
    id: 'billboard', kind: 'Offer', emoji: '🪧', title: 'Giant advert', subject: 'tower', min: { floors: 10 }, weight: 1,
    text: 'A drinks brand wants to wrap the side of your tower in a giant ad for a week.',
    choices: [
      { label: 'Accept', hint: 'Big money; residents may hate it.',
        outcomes: [{ chance: 1, text: 'The money\'s in. Residents are less than thrilled.', effects: [{ money: 2000 }, { sat: -5, on: 'homes', days: 7 }, { rep: -2 }] }] },
      { label: 'Ask for something tasteful', hint: 'Less money, if they agree.',
        outcomes: [
          { chance: 0.55, text: 'They went for a classy version. Nobody minded.', effects: [{ money: 900 }] },
          { chance: 0.45, text: 'They weren\'t interested and walked away.', effects: [] },
        ] },
      { label: 'Decline', hint: 'Keep the tower ad-free.', outcomes: [{ chance: 1, text: 'The tower stays ad-free.', effects: [] }] },
    ],
  },
  {
    id: 'startup', kind: 'Offer', emoji: '🚀', title: 'Invest in a startup?', subject: 'startupOffice', weight: 1,
    text: 'The startup renting {place} is raising money for its app, and offers you a stake.',
    choices: [
      { label: 'Invest a lot', hint: 'High risk, high reward.', cost: 1500,
        outcomes: [
          { chance: 0.35, text: 'The app took off! Your stake paid out handsomely.', effects: [{ money: 4000 }], delayHours: 72 },
          { chance: 0.65, text: 'The app flopped, and the money\'s gone.', effects: [], delayHours: 72 },
        ] },
      { label: 'Invest a little', hint: 'A small flutter.', cost: 400,
        outcomes: [
          { chance: 0.35, text: 'The app took off! A nice return on your stake.', effects: [{ money: 1100 }], delayHours: 72 },
          { chance: 0.65, text: 'The app flopped. You only lost a little.', effects: [], delayHours: 72 },
        ] },
      { label: 'Wish them luck', hint: 'Keep your money.', outcomes: [{ chance: 1, text: 'They thanked you anyway.', effects: [] }] },
    ],
  },
  {
    id: 'gala', kind: 'Offer', emoji: '🥂', title: 'Charity gala', subject: 'dining', weight: 1,
    text: 'A charity wants to hold its gala at {place}, and would need the place to itself for a few hours.',
    choices: [
      { label: 'Host it for free', hint: 'Closed to the public for a while; great publicity.',
        outcomes: [
          { chance: 0.8, text: 'The gala raised a fortune for charity, and the tower got glowing coverage.', effects: [{ closed: 4 }, { rep: 5 }, { visitors: 0.1, days: 3 }] },
          { chance: 0.2, text: 'A famous guest turned up! Photos of the tower were everywhere.', effects: [{ closed: 4 }, { rep: 8 }, { visitors: 0.25, days: 4 }] },
        ] },
      { label: 'Host it, but charge them', hint: 'Money instead of goodwill.',
        outcomes: [{ chance: 1, text: 'They paid the hire fee. A quiet, profitable evening.', effects: [{ closed: 4 }, { money: 600 }] }] },
      { label: 'Decline', hint: 'Business as usual.', outcomes: [{ chance: 1, text: 'They found another venue.', effects: [] }] },
    ],
  },

  // ───────────── the hotel & function rooms ─────────────
  {
    id: 'starGuest', kind: 'Offer', emoji: '🌟', title: 'A celebrity wants to stay', subject: 'freeSuite', weight: 2,
    text: 'A famous film star\'s agent wants {place} for two nights, starting tonight. The star asks for total privacy, but photographers follow them everywhere.',
    choices: [
      { label: 'Accept, and keep it quiet', hint: 'Good money. Word may still get out.',
        outcomes: [
          { chance: 0.7, text: 'The star had a lovely, quiet stay and left a glowing review.', effects: [{ vip: 2 }, { money: 1200 }, { hotelRating: 6 }, { rep: 2 }] },
          { chance: 0.3, text: 'Photographers camped in the lobby all weekend. Other guests weren\'t impressed.', effects: [{ vip: 2 }, { money: 1200 }, { dirt: 40, on: 'lobby' }, { hotelRating: -3 }] },
        ] },
      { label: 'Accept, and tip off the press', hint: 'Huge publicity. The star may not thank you.',
        outcomes: [
          { chance: 0.6, text: 'The photos were everywhere. Everyone wants to stay where the star stayed.', effects: [{ vip: 2 }, { money: 1200 }, { visitors: 0.3, days: 4 }, { bookings: 0.4, days: 5 }, { rep: 4 }] },
          { chance: 0.4, text: 'The star was furious about the photographers, cancelled, and told everyone why.', effects: [{ hotelRating: -8 }, { rep: -2 }] },
        ] },
      { label: 'Politely decline', hint: 'No fuss.', outcomes: [{ chance: 1, text: 'They booked a hotel across town.', effects: [] }] },
    ],
  },
  {
    id: 'suiteParty', kind: 'Guest drama', emoji: '🎉', title: 'Party in a hotel room', subject: 'partyRoom', weight: 2,
    text: 'The guests in {place} are throwing a loud party, and the guests next door have called the Front Desk to complain.',
    choices: [
      { label: 'Send the duty manager up', hint: 'Free. They may or may not listen.',
        outcomes: [
          { chance: 0.6, text: 'The party quietened down after a polite word.', effects: [{ hotelRating: -1 }] },
          { chance: 0.4, text: 'They ignored the warning and partied until 3am. Nobody on that floor slept.', effects: [{ hotelRating: -5 }, { sat: -10, on: 'floor', days: 2 }] },
        ] },
      { label: 'Ask them to leave', hint: 'Ends it now. They won\'t go quietly.',
        outcomes: [
          { chance: 0.7, text: 'Out they went. The neighbours were grateful.', effects: [{ checkout: true }, { hotelRating: 2 }] },
          { chance: 0.3, text: 'Out they went, writing angry reviews all the way down in the lift.', effects: [{ checkout: true }, { hotelRating: -3 }] },
        ] },
      { label: 'Charge them a noise fine', hint: 'Money for the trouble. The neighbours still suffer.',
        outcomes: [
          { chance: 0.8, text: 'They paid up, grumbling, and carried on a little more quietly.', effects: [{ money: 300 }, { hotelRating: -3 }] },
          { chance: 0.2, text: 'They refused to pay and kept the music loud.', effects: [{ hotelRating: -5 }] },
        ] },
    ],
  },
  {
    id: 'conferenceDeal', kind: 'Offer', emoji: '🤝', title: 'Conference discount', subject: 'fnRoomFree', weight: 2,
    text: 'A company wants {place} for three days of training and talks over the next week or so, but only if you knock 25% off the usual fee.',
    choices: [
      { label: 'Accept the 25% discount', hint: 'Three sure bookings, at a little less.',
        outcomes: [{ chance: 1, text: 'Signed! Three days booked in {place}.', effects: [{ fnBook: 3, fee: 0.75 }] }] },
      { label: 'Offer 10% off instead', hint: 'They might take it, or walk.',
        outcomes: [
          { chance: 0.55, text: 'They agreed to 10% off. Three days booked.', effects: [{ fnBook: 3, fee: 0.9 }] },
          { chance: 0.45, text: 'They took their event elsewhere.', effects: [] },
        ] },
      { label: 'Full price or nothing', hint: 'Unlikely, but it pays.',
        outcomes: [
          { chance: 0.25, text: 'They paid full price!', effects: [{ fnBook: 3, fee: 1 }] },
          { chance: 0.75, text: 'They went to a rival venue.', effects: [] },
        ] },
    ],
  },
  {
    id: 'groupBooking', kind: 'Offer', emoji: '🧳', title: 'Tour group booking', subject: 'hotelBlock', weight: 2,
    text: 'A tour company wants a block of 8 hotel rooms for three nights, starting tonight, at 30% off your nightly rates.',
    choices: [
      { label: 'Accept', hint: 'Fills rooms for three nights, at a discount.',
        outcomes: [{ chance: 1, text: 'The tour group is on its way.', effects: [{ block: 8, nights: 3, rate: 0.7 }] }] },
      { label: 'Counter at 15% off', hint: 'They might agree.',
        outcomes: [
          { chance: 0.6, text: 'They agreed to 15% off. The group is on its way.', effects: [{ block: 8, nights: 3, rate: 0.85 }] },
          { chance: 0.4, text: 'They found another hotel.', effects: [] },
        ] },
      { label: 'Decline', hint: 'Keep the rooms for full-price guests.', outcomes: [{ chance: 1, text: 'They booked elsewhere.', effects: [] }] },
    ],
  },

  // ───────────── Milestone 4: promoters offer shows at the Sky Arena and the Expo Hall ─────────────
  {
    id: 'tourDate', kind: 'Offer', emoji: '🎤', title: 'A tour date', subject: 'arenaFree', weight: 3,
    text: 'A promoter has a touring act with a gap in their schedule and wants {place} for one night. They\'ll pay a flat fee, or give you a cut of the ticket sales if you\'ll share the risk.',
    choices: [
      { label: 'Take the flat fee', hint: 'A sure thing, at the usual rate.',
        outcomes: [{ chance: 1, text: 'Booked. The fans will be here on the night.', effects: [{ show: 'concert', fee: 1 }] }] },
      { label: 'Take a cut of the tickets', hint: 'Could sell out. Could be half empty.',
        outcomes: [
          { chance: 0.55, text: 'It sold out in an hour! A packed house and a big payday.', effects: [{ show: 'concert', fee: 1.7, crowd: 1.2 }, { rep: 3 }] },
          { chance: 0.45, text: 'Tickets sold slowly: a smaller crowd, and a smaller cheque.', effects: [{ show: 'concert', fee: 0.6, crowd: 0.6 }] },
        ] },
      { label: 'No thanks', hint: 'Keep the night free.', outcomes: [{ chance: 1, text: 'They found another venue.', effects: [] }] },
    ],
  },
  {
    id: 'titleFight', kind: 'Offer', emoji: '🥊', title: 'Title fight', subject: 'arenaFree', weight: 2,
    text: 'A boxing promoter wants to stage a title fight in {place}. It\'ll be loud and rowdy, but the TV money is good.',
    choices: [
      { label: 'Host the fight', hint: 'Good money. Fight crowds can get rowdy.',
        outcomes: [
          { chance: 0.75, text: 'A thriller! The highlights ran on every channel.', effects: [{ show: 'fightNight', fee: 1.3 }, { visitors: 0.2, days: 3 }] },
          { chance: 0.25, text: 'A dull fight and a rowdy crowd. The papers weren\'t kind.', effects: [{ show: 'fightNight', fee: 1.3 }, { rep: -2 }] },
        ] },
      { label: 'Ask them for a security bond', hint: 'Safer for you. They might walk.',
        outcomes: [
          { chance: 0.6, text: 'They paid the bond and signed.', effects: [{ show: 'fightNight', fee: 1.1 }, { money: 3000 }] },
          { chance: 0.4, text: 'They took the fight elsewhere.', effects: [] },
        ] },
      { label: 'Decline', hint: 'Not your crowd.', outcomes: [{ chance: 1, text: 'They booked a stadium across town.', effects: [] }] },
    ],
  },
  {
    id: 'charityGala', kind: 'Offer', emoji: '😂', title: 'A charity comedy night', subject: 'arenaFree', weight: 1,
    text: 'A children\'s charity asks to use {place} for a comedy gala, at cost. Good for your name, not for your wallet.',
    choices: [
      { label: 'Host it at cost', hint: 'Little money, a lot of goodwill.',
        outcomes: [{ chance: 1, text: 'Booked. The city loves you for it.', effects: [{ show: 'comedy', fee: 0.3 }, { rep: 5 }] }] },
      { label: 'Ask for half the usual fee', hint: 'Fairer for you. They may not manage it.',
        outcomes: [
          { chance: 0.6, text: 'They found the money. Booked.', effects: [{ show: 'comedy', fee: 0.5 }, { rep: 2 }] },
          { chance: 0.4, text: 'They couldn\'t afford it and used a school hall instead.', effects: [] },
        ] },
      { label: 'Decline', hint: 'Keep the night for paying shows.', outcomes: [{ chance: 1, text: 'They understood.', effects: [] }] },
    ],
  },
  {
    id: 'expoPitch', kind: 'Offer', emoji: '🎮', title: 'A weekend expo', subject: 'expoFree', weight: 3,
    text: 'The organisers of a fan expo want {place} for two days, and ask you to put $6,000 toward the marketing. More marketing, more fans.',
    choices: [
      { label: 'Put in the $6,000', hint: 'A bigger crowd, and the city hears about your tower.', cost: 6000, exact: true,
        outcomes: [{ chance: 1, text: 'Two days booked, and the posters are everywhere.', effects: [{ show: 'fanExpo', fee: 1.3, crowd: 1.1 }, { show: 'fanExpo', fee: 1.3, crowd: 1.1 }, { visitors: 0.25, days: 4 }] }] },
      { label: 'Book it without the marketing', hint: 'They may still come, with a smaller crowd.',
        outcomes: [
          { chance: 0.6, text: 'They agreed. Two days booked.', effects: [{ show: 'fanExpo', fee: 1 }, { show: 'fanExpo', fee: 0.9, crowd: 0.8 }] },
          { chance: 0.4, text: 'They took the expo to a venue that would help.', effects: [] },
        ] },
      { label: 'Decline', hint: 'Keep the hall for trade fairs.', outcomes: [{ chance: 1, text: 'They went elsewhere.', effects: [] }] },
    ],
  },
  {
    id: 'tradeShowBlock', kind: 'Offer', emoji: '🏷️', title: 'Trade show deal', subject: 'expoFree', weight: 2,
    text: 'An industry association wants {place} for a two-day trade show, at 20% off, and promises their exhibitors will fill your hotel.',
    choices: [
      { label: 'Accept the 20% discount', hint: 'Two sure days, plus hotel guests.',
        outcomes: [{ chance: 1, text: 'Signed! Two days booked.', effects: [{ show: 'tradeFair', fee: 0.8 }, { show: 'tradeFair', fee: 0.8 }, { bookings: 0.3, days: 3 }] }] },
      { label: 'Full price', hint: 'They might pay. They might not.',
        outcomes: [
          { chance: 0.4, text: 'They paid full price.', effects: [{ show: 'tradeFair', fee: 1 }, { show: 'tradeFair', fee: 1 }] },
          { chance: 0.6, text: 'They chose a convention centre instead.', effects: [] },
        ] },
      { label: 'Decline', hint: 'Keep the dates open.', outcomes: [{ chance: 1, text: 'No hard feelings.', effects: [] }] },
    ],
  },

  // ───────────── weather (from ★2, only on days with that weather: data/seasons.ts) ─────────────
  {
    id: 'basementFlood', kind: 'Weather', emoji: '🌧️', title: 'Water in the basement', subject: 'basementRoom', weather: ['rain', 'storm'], weight: 3,
    text: 'Rain has been pouring off the street all day, and now water is seeping into {place}. Everyone down there is lifting things off the floor.',
    choices: [
      { label: 'Send your maintenance crew with pumps', hint: 'Free, and they\'re already in the building.', needs: 'maintenance',
        outcomes: [
          { chance: 3, text: 'Your crew pumped it out and sealed the gap under the door. Hardly anyone noticed.', effects: [{ sat: 3, on: 'subject', days: 3 }] },
          { chance: 1, text: 'Your crew pumped it out, but the carpet is ruined.', effects: [{ dirt: 50, on: 'subject' }, { sat: -2, on: 'subject', days: 3 }] },
        ] },
      { label: 'Call in a drainage firm', hint: 'They\'ll pump it out and put down sandbags.', cost: 450,
        outcomes: [{ chance: 1, text: 'Pumped dry and sandbagged before it got worse.', effects: [{ sat: 3, on: 'subject', days: 3 }] }] },
      { label: 'Hand out mops and hope it stops', hint: 'Free. It might stop raining soon.',
        outcomes: [
          { chance: 1, text: 'The rain eased off and the water drained away by itself.', effects: [{ dirt: 40, on: 'subject' }] },
          { chance: 2, text: 'It kept coming. {Place} is a soggy mess, and everyone there is fed up.', effects: [{ dirt: 80, on: 'subject' }, { sat: -8, on: 'subject', days: 5 }] },
        ] },
    ],
  },
  {
    id: 'heatwave', kind: 'Weather', emoji: '🥵', title: 'Heatwave', subject: 'tower', weather: ['heat'], min: { tenants: 6 }, weight: 3,
    text: 'It\'s the hottest day of the year. Tenants are sweltering, and the phone hasn\'t stopped ringing about the air conditioning.',
    choices: [
      { label: 'Run the air conditioning flat out', hint: 'Everyone stays cool. A big power bill.', cost: 500,
        outcomes: [{ chance: 1, text: 'The whole tower stayed cool, and tenants noticed.', effects: [{ sat: 5, on: 'tenants', days: 3 }] }] },
      { label: 'Hand out ice lollies in the lobby', hint: 'Cheap, cheerful, and good for your name.', cost: 120,
        outcomes: [{ chance: 1, text: 'Free ice lollies went down a treat, and a local paper ran a photo.', effects: [{ sat: 2, on: 'homes', days: 2 }, { rep: 2 }] }] },
      { label: 'Ask everyone to open a window', hint: 'Free.',
        outcomes: [{ chance: 1, text: 'People got through it, grumbling.', effects: [{ sat: -5, on: 'tenants', days: 3 }] }] },
    ],
  },
  {
    id: 'stormWarning', kind: 'Weather', emoji: '⛈️', title: 'Storm warning', subject: 'tower', weather: ['storm'], min: { floors: 5 }, weight: 3,
    text: 'A storm is rolling in this afternoon with gale-force winds. Anything loose up on the roof could end up on the street.',
    choices: [
      { label: 'Send your crew to tie everything down', hint: 'Free, if they get it all.', needs: 'maintenance',
        outcomes: [
          { chance: 3, text: 'Your crew had everything lashed down before the first gust.', effects: [{ rep: 1 }] },
          { chance: 1, text: 'They missed a sign, which blew off and dented a car. You paid for the dent.', effects: [{ money: -300 }] },
        ] },
      { label: 'Pay a rigging firm to secure the roof', hint: 'Safe hands.', cost: 400,
        outcomes: [{ chance: 1, text: 'Everything stayed put, and the storm passed without a scratch.', effects: [{ rep: 1 }] }] },
      { label: 'Hope for the best', hint: 'Free. It might not be that bad.',
        outcomes: [
          { chance: 2, text: 'The storm blew through and nothing came loose.', effects: [] },
          { chance: 1, text: 'A planter came down onto the pavement. Nobody was hurt, but it made the news.', effects: [{ money: -700 }, { rep: -3 }] },
        ] },
    ],
  },
  {
    id: 'snowPavement', kind: 'Weather', emoji: '❄️', title: 'Snow on the pavement', subject: 'lobby', weather: ['snow'], weight: 3,
    text: 'Snow fell overnight and the pavement outside the lobby is turning to ice. People are tiptoeing in.',
    choices: [
      { label: 'Get your cleaners to clear it', hint: 'Free. Slush gets walked in, though.', needs: 'janitor',
        outcomes: [{ chance: 1, text: 'Your cleaners cleared and salted the pavement. The lobby floor is a bit slushy.', effects: [{ dirt: 30, on: 'lobby' }] }] },
      { label: 'Hire a gritting crew', hint: 'Quick and thorough.', cost: 200,
        outcomes: [{ chance: 1, text: 'The gritters cleared the pavement in an hour. Not a single slip.', effects: [{ rep: 1 }] }] },
      { label: 'Leave it', hint: 'Free. People can watch their step.',
        outcomes: [
          { chance: 2, text: 'People were careful, and nobody fell.', effects: [] },
          { chance: 1, text: 'A visitor slipped outside the doors and sprained a wrist. You paid them something for their trouble.', effects: [{ money: -450 }, { rep: -2 }] },
        ] },
    ],
  },
  {
    id: 'caughtInRain', kind: 'Weather', emoji: '☔', title: 'Caught in the rain', subject: 'outdoorPlace', weather: ['rain'], weight: 3,
    text: 'A downpour caught everyone at {place} by surprise. Soaked customers are dripping through the lobby, and nobody is staying out there.',
    choices: [
      { label: 'Hand out umbrellas', hint: 'A kind gesture people remember.', cost: 250,
        outcomes: [{ chance: 1, text: 'Staff handed out umbrellas with the tower\'s name on them. People are still talking about it.', effects: [{ rep: 2 }] }] },
      { label: 'Fit a big canopy', hint: 'People will sit out under it in a drizzle.', cost: 2500,
        outcomes: [{ chance: 1, text: 'A canopy now shelters part of {place}, and customers linger even when the sky is grey.', effects: [{ customers: 0.25, on: 'subject', days: 30 }] }] },
      { label: 'Let them run for it', hint: 'Free. It\'s only water.',
        outcomes: [
          { chance: 2, text: 'Everyone dashed inside, laughing. No harm done.', effects: [] },
          { chance: 1, text: 'Wet footprints everywhere, and a few grumbles about the lack of shelter.', effects: [{ dirt: 30, on: 'lobby' }, { rep: -1 }] },
        ] },
    ],
  },
  // ───────────── seasonal (only in their season) ─────────────
  {
    id: 'sunriseYoga', kind: 'Offer', emoji: '🧘', title: 'Sunrise yoga', subject: 'outdoorPlace', seasons: ['spring', 'summer'], weight: 1.5,
    text: 'A yoga teacher wants to run sunrise classes at {place} for the next week or so, and will pay for the space.',
    choices: [
      { label: 'Say yes', hint: 'A little money, and new faces.',
        outcomes: [{ chance: 1, text: 'The classes are a hit: people stay on for coffee and come back later in the day.', effects: [{ money: 300 }, { customers: 0.2, on: 'subject', days: 10 }] }] },
      { label: 'Say no', hint: 'Keep it quiet in the mornings.',
        outcomes: [{ chance: 1, text: 'The teacher found a park down the road instead.', effects: [] }] },
    ],
  },
  {
    id: 'lobbyTree', kind: 'Season', emoji: '🎄', title: 'A tree for the lobby?', subject: 'lobby', seasons: ['winter'], min: { tenants: 6 }, weight: 2,
    text: 'Residents are asking whether the tower will put up a tree in the lobby this winter.',
    choices: [
      { label: 'A grand tree with lights', hint: 'Everyone will love it.', cost: 350,
        outcomes: [{ chance: 1, text: 'A towering tree went up in the lobby. People stop to take photos.', effects: [{ sat: 4, on: 'tenants', days: 7 }, { visitors: 0.05, days: 7 }] }] },
      { label: 'A small one by the lifts', hint: 'A nice touch.', cost: 80,
        outcomes: [{ chance: 1, text: 'A modest tree by the lifts. Residents seem pleased.', effects: [{ sat: 2, on: 'homes', days: 5 }] }] },
      { label: 'No tree this year', hint: 'Free.',
        outcomes: [{ chance: 1, text: 'No tree. A few residents muttered about it.', effects: [{ sat: -1, on: 'homes', days: 3 }] }] },
    ],
  },
  {
    id: 'springClean', kind: 'Season', emoji: '🧽', title: 'Spring clean', subject: 'lobby', seasons: ['spring'], min: { floors: 4 }, weight: 1.5,
    text: 'After a grimy winter the windows are streaked and the lobby looks tired. A window-cleaning firm offers a full spring clean, abseiling down the whole tower.',
    choices: [
      { label: 'Book the full spring clean', hint: 'Sparkling windows top to bottom.', cost: 450,
        outcomes: [{ chance: 1, text: 'The tower gleams. Passers-by stopped to watch the abseilers.', effects: [{ clean: 'subject' }, { rep: 2 }, { sat: 2, on: 'tenants', days: 5 }] }] },
      { label: 'Just the lobby', hint: 'A cheaper freshen-up.', cost: 120,
        outcomes: [{ chance: 1, text: 'The lobby is spotless again.', effects: [{ clean: 'subject' }] }] },
      { label: 'Not this year', hint: 'Free.', outcomes: [{ chance: 1, text: 'The windows can wait.', effects: [] }] },
    ],
  },
  {
    id: 'tourBus', kind: 'Season', emoji: '🚌', title: 'Tour buses', subject: 'lobby', seasons: ['summer'], min: { venues: 2 }, weight: 1.5,
    text: 'A sightseeing company wants to make your tower a stop on its summer route. The buses would drop crowds at your door every hour.',
    choices: [
      { label: 'Welcome them', hint: 'More visitors. Busier, grubbier lobby.',
        outcomes: [{ chance: 1, text: 'The tour buses started stopping the next morning. The lobby is busy, and a bit grubbier.', effects: [{ visitors: 0.15, days: 7 }, { dirt: 25, on: 'lobby' }] }] },
      { label: 'Ask for a fee per bus', hint: 'They might pay. They might go elsewhere.',
        outcomes: [
          { chance: 1, text: 'They agreed to pay to stop here.', effects: [{ money: 400 }, { visitors: 0.12, days: 7 }] },
          { chance: 1, text: 'They chose the tower down the road instead.', effects: [] },
        ] },
      { label: 'No thanks', hint: 'Keep the lobby calm.', outcomes: [{ chance: 1, text: 'The buses go elsewhere.', effects: [] }] },
    ],
  },
  {
    id: 'backToWork', kind: 'Season', emoji: '🍂', title: 'Back to work', subject: 'office', seasons: ['autumn'], weight: 1.5,
    text: 'Everyone\'s back from the summer and {who} in {place} are hiring. They ask whether there\'ll be more space for them in the tower.',
    choices: [
      { label: 'Promise them first pick of new space', hint: 'Free. They\'ll feel valued.',
        outcomes: [{ chance: 1, text: '{Who} were delighted to be asked.', effects: [{ sat: 5, on: 'subject', days: 7 }] }] },
      { label: 'Put their rent up: offices are in demand', hint: 'More money. They may grumble.',
        outcomes: [
          { chance: 3, text: 'They grumbled, but paid.', effects: [{ rent: 0.1, on: 'subject', days: 14 }, { sat: -4, on: 'subject', days: 7 }] },
          { chance: 2, text: 'They paid, and took it badly.', effects: [{ rent: 0.1, on: 'subject', days: 14 }, { sat: -10, on: 'subject', days: 7 }] },
        ] },
      { label: 'Wish them well', hint: 'Free.', outcomes: [{ chance: 1, text: 'They\'ll manage.', effects: [] }] },
    ],
  },
  // ───────────── kids (Milestone 10: data/kids.ts) ─────────────
  {
    id: 'walkingBus', kind: 'Season', emoji: '🎒', title: 'Back to school', subject: 'familyHome', seasons: ['autumn'], weight: 1.5,
    text: 'The holidays are over and the school run is back. {Who} in {place} ask whether the tower could organise a walking bus: a couple of grown-ups who walk the kids to school together every morning.',
    choices: [
      { label: 'Pay for a walking bus', hint: 'Families will love it.', cost: 250,
        outcomes: [{ chance: 1, text: 'Every morning a line of kids in hi-vis vests sets off from the lobby. Parents are delighted.', effects: [{ sat: 5, on: 'homes', days: 10 }] }] },
      { label: 'Put up a sign-up sheet in the lobby', hint: 'Free. The parents can sort it out.',
        outcomes: [
          { chance: 2, text: 'A few parents took turns and it worked out nicely.', effects: [{ sat: 2, on: 'homes', days: 7 }] },
          { chance: 1, text: 'Nobody signed up. The sheet is still there.', effects: [] },
        ] },
      { label: 'Not the tower\'s job', hint: 'Free.', outcomes: [{ chance: 1, text: '{Who} were disappointed.', effects: [{ sat: -4, on: 'subject', days: 5 }] }] },
    ],
  },
  {
    id: 'birthdayParty', kind: 'Offer', emoji: '🎈', title: 'A birthday party', subject: 'kidsPlace', weight: 1.2,
    text: 'A family from down the street wants to throw their daughter\'s birthday party at {place} this weekend: twenty kids, a bouncy castle and a very large cake.',
    choices: [
      { label: 'Say yes, and charge a fee', hint: 'Some money. It\'ll be loud, and messy.',
        outcomes: [
          { chance: 3, text: 'Twenty sugar-fuelled kids had the time of their lives. The place needs a good clean.', effects: [{ money: 250 }, { dirt: 35, on: 'subject' }, { rep: 1 }] },
          { chance: 1, text: 'The bouncy castle went flat halfway through, but the cake saved the day.', effects: [{ money: 150 }, { dirt: 25, on: 'subject' }] },
        ] },
      { label: 'Host it for free, for the goodwill', hint: 'Word gets around.',
        outcomes: [{ chance: 1, text: 'The parents told everyone about it. More families are coming by.', effects: [{ customers: 0.2, on: 'subject', days: 7 }, { rep: 2 }, { dirt: 35, on: 'subject' }] }] },
      { label: 'No parties', hint: 'Keep it calm.', outcomes: [{ chance: 1, text: 'They booked a bowling alley instead.', effects: [] }] },
    ],
  },
  {
    id: 'chalkMural', kind: 'Tenant drama', emoji: '🖍️', title: 'Chalk everywhere', subject: 'familyHome', seasons: ['summer'], weight: 1.3,
    text: 'Bored in the summer holidays, the kids from {place} have covered the lobby floor in chalk drawings: rockets, dinosaurs, and a rather good portrait of the lift.',
    choices: [
      { label: 'Leave it: it\'s charming', hint: 'Free. Not everyone will agree.',
        outcomes: [
          { chance: 2, text: 'Residents stop to admire the drawings. A visitor posted a photo that got shared around.', effects: [{ sat: 2, on: 'homes', days: 5 }, { visitors: 0.03, days: 3 }] },
          { chance: 1, text: 'It smudged into a grey mess within a day, and got tracked everywhere.', effects: [{ dirt: 25, on: 'lobby' }] },
        ] },
      { label: 'Give them a chalkboard wall to draw on', hint: 'A small cost. Everyone wins.', cost: 150,
        outcomes: [{ chance: 1, text: 'The new chalk wall by the lifts is never empty. The floor stays clean.', effects: [{ sat: 3, on: 'homes', days: 10 }, { sat: 3, on: 'subject', days: 10 }] }] },
      { label: 'Have it scrubbed off', hint: 'Free. The kids won\'t be pleased.',
        outcomes: [{ chance: 1, text: 'The lobby is spotless again. {Who} in {place} are a bit put out.', effects: [{ sat: -3, on: 'subject', days: 4 }] }] },
    ],
  },
  // ───────────── festivals (one a season from ★3, offered about a week in: data/seasons.ts) ─────────────
  {
    id: 'festSpring', kind: 'Festival', emoji: '🌸', title: 'Blossom Festival', subject: 'lobby', festival: 'spring', weight: 1,
    text: 'The city\'s Blossom Festival starts this week. The organisers would love your tower to join in: flower stalls in the lobby, petals everywhere, and your florists, cafés and gardens on the festival map.',
    choices: [
      { label: 'Go all out', hint: 'Stalls, music and the festival map. Crowds for four days.', cost: 1500,
        outcomes: [
          { chance: 3, text: 'Your tower was one of the highlights of the festival. The lobby was packed with flower stalls for four days.', effects: [{ festival: 4 }, { visitors: 0.45, days: 4 }, { rep: 3 }] },
          { chance: 1, text: 'Showers on the opening day kept the crowds down, but the rest of the week was lovely.', effects: [{ festival: 4 }, { visitors: 0.25, days: 4 }, { rep: 1 }] },
        ] },
      { label: 'A few stalls in the lobby', hint: 'A smaller show for three days.', cost: 400,
        outcomes: [{ chance: 1, text: 'A few flower stalls brightened up the lobby for three days.', effects: [{ festival: 3 }, { visitors: 0.15, days: 3 }, { rep: 1 }] }] },
      { label: 'Sit this one out', hint: 'Free.', outcomes: [{ chance: 1, text: 'The festival went on across the city without you.', effects: [] }] },
    ],
  },
  {
    id: 'festSummer', kind: 'Festival', emoji: '🌙', title: 'Summer Nights', subject: 'lobby', festival: 'summer', weight: 1,
    text: 'Summer Nights, the city\'s late-night festival, is looking for venues. Join in and your tower lights up after dark: music, street food in the lobby, and your bars and viewpoints on the festival trail.',
    choices: [
      { label: 'Go all out', hint: 'Lights, music and the festival trail. Crowds for four days.', cost: 1500,
        outcomes: [
          { chance: 3, text: 'Four warm nights of music and crowds. Your tower was the talk of the festival.', effects: [{ festival: 4 }, { visitors: 0.45, days: 4 }, { rep: 3 }] },
          { chance: 1, text: 'A thunderstorm washed out the first night, but the crowds came back.', effects: [{ festival: 4 }, { visitors: 0.25, days: 4 }, { rep: 1 }] },
        ] },
      { label: 'Just some lights and a food truck', hint: 'A smaller show for three days.', cost: 400,
        outcomes: [{ chance: 1, text: 'Strings of lights and a food truck by the door drew a steady evening crowd.', effects: [{ festival: 3 }, { visitors: 0.15, days: 3 }, { rep: 1 }] }] },
      { label: 'Sit this one out', hint: 'Free.', outcomes: [{ chance: 1, text: 'The festival went on across the city without you.', effects: [] }] },
    ],
  },
  {
    id: 'festAutumn', kind: 'Festival', emoji: '🍂', title: 'Harvest Market', subject: 'lobby', festival: 'autumn', weight: 1,
    text: 'The Harvest Market wants to set up in your lobby: local bakers, growers and food trucks for a long weekend. Your cafés and restaurants would be on the market map.',
    choices: [
      { label: 'Host the whole market', hint: 'Stalls everywhere. Crowds for four days.', cost: 1500,
        outcomes: [
          { chance: 3, text: 'The market filled the lobby with stalls and the smell of fresh bread for four days.', effects: [{ festival: 4 }, { visitors: 0.45, days: 4 }, { rep: 3 }] },
          { chance: 1, text: 'Wind and rain kept the first day quiet, but the weekend was packed.', effects: [{ festival: 4 }, { visitors: 0.25, days: 4 }, { rep: 1 }] },
        ] },
      { label: 'A few stalls by the door', hint: 'A smaller market for three days.', cost: 400,
        outcomes: [{ chance: 1, text: 'A handful of stalls by the door did a brisk trade.', effects: [{ festival: 3 }, { visitors: 0.15, days: 3 }, { rep: 1 }] }] },
      { label: 'Sit this one out', hint: 'Free.', outcomes: [{ chance: 1, text: 'The market set up in a car park across town.', effects: [] }] },
    ],
  },
  {
    id: 'festWinter', kind: 'Festival', emoji: '✨', title: 'Winter Lights', subject: 'lobby', festival: 'winter', weight: 1,
    text: 'Winter Lights is coming: the city strings lights from tower to tower and the shops stay open late. Join in and your lobby becomes a winter market, with your shops on the trail.',
    choices: [
      { label: 'Go all out', hint: 'Lights, a winter market and late shopping. Crowds for four days, and hotel guests.', cost: 1500,
        outcomes: [
          { chance: 3, text: 'Your tower glowed all week, and the winter market was packed every night.', effects: [{ festival: 4 }, { visitors: 0.45, days: 4 }, { bookings: 0.2, days: 4 }, { rep: 3 }] },
          { chance: 1, text: 'A blizzard kept people home on the first night, but the rest of the week sparkled.', effects: [{ festival: 4 }, { visitors: 0.25, days: 4 }, { rep: 1 }] },
        ] },
      { label: 'Lights on the front of the tower', hint: 'A smaller show for three days.', cost: 400,
        outcomes: [{ chance: 1, text: 'The lights on the front drew shoppers in from the street.', effects: [{ festival: 3 }, { visitors: 0.15, days: 3 }, { rep: 1 }] }] },
      { label: 'Sit this one out', hint: 'Free.', outcomes: [{ chance: 1, text: 'The lights went up across the city without you.', effects: [] }] },
    ],
  },

  // ───────────── the food guide (data/guide.ts) ─────────────
  // Never random: sim/guide.ts sends it when an inspection is due, about every week or so from ★2.
  {
    id: 'guideVisit', kind: 'Food guide', emoji: '🥄', title: 'The inspector is coming', subject: 'guideVenue', weight: 0,
    text: 'Word is that an anonymous inspector from {guide} has booked a table at {place} this week. Nobody knows who they are, or which night. The kitchen is {dirt}.',
    choices: [
      { label: 'Let the food speak for itself', hint: 'Free. Judged on the day, as it is.',
        outcomes: [{ chance: 1, delayHours: 30, text: 'The inspector came and went without a word. The verdict is in.', effects: [{ inspect: 0 }] }] },
      { label: 'Deep clean and fresh flowers', hint: 'Spotless rooms help. It won\'t fix the cooking.', cost: 300,
        outcomes: [{ chance: 1, delayHours: 30, text: 'The place sparkled when the inspector came. The verdict is in.', effects: [{ clean: 'subject' }, { inspect: 3 }] }] },
      { label: 'Spot the inspector and send over dessert', hint: 'Some inspectors like a fuss. Some really don\'t.',
        outcomes: [
          { chance: 1, delayHours: 30, text: 'The kitchen spotted the inspector, who seemed charmed by the extra attention. The verdict is in.', effects: [{ inspect: 5 }] },
          { chance: 1, delayHours: 30, text: 'The inspector realised they\'d been spotted, and the guide marked the place down for fussing. The verdict is in.', effects: [{ inspect: -8 }] },
        ] },
    ],
  },
  {
    id: 'starChef', kind: 'Offer', emoji: '👩‍🍳', title: 'A celebrated chef', subject: 'vacantFood', min: { stars: 3 }, weight: 1.2,
    text: '{chef}, a celebrated chef with a following across the city, is looking for a home for their next restaurant and likes the look of {place}. They\'d pay top rent, but a kitchen like theirs expects crowds, a classy tower and spotless floors.',
    choices: [
      { label: 'Offer a launch discount', hint: '30% off the rent for a month. They\'ll say yes.',
        outcomes: [{ chance: 1, text: '{chef} signed on the spot. The opening night is already booked out.', effects: [{ chef: true }, { rent: -0.3, on: 'subject', days: 30 }, { rep: 2 }] }] },
      { label: 'Ask the full rent', hint: 'Free, but they have other offers.',
        outcomes: [
          { chance: 11, text: '{chef} agreed to the full rent. The opening is the talk of the city.', effects: [{ chef: true }, { rep: 2 }] },
          { chance: 9, text: '{chef} opened across town instead.', effects: [] },
        ] },
      { label: 'Not the right fit', hint: 'Keep the unit for someone else.', outcomes: [{ chance: 1, text: '{chef} wished you well and looked elsewhere.', effects: [] }] },
    ],
  },
];
