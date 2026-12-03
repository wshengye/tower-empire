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
 * TEXT: {who} = the tenant (e.g. "the family"), {place} = the room (e.g. "the Café on 3F"),
 * {other} = the second place involved (e.g. the noisy bar next door), {dirt} = how clean the
 * subject is ("spotless" … "filthy"). A capital {Who} or {Place} starts a sentence.
 */

import type { RoomKind } from './rooms';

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
  | { show: string; fee: number; crowd?: number };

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
  | 'office'; // an office with tenants

export interface EventDef {
  id: string;
  /** Shown as a tag on the card. */
  kind: 'Tenant drama' | 'Staff drama' | 'Guest drama' | 'City news' | 'Offer';
  emoji: string;
  title: string;
  subject: Subject;
  /** Only once the tower has at least this much. */
  min?: { stars?: number; floors?: number; tenants?: number; venues?: number };
  /** How often it comes up compared with the others. */
  weight: number;
  /** A crime (a theft): a Security HQ makes it rarer (see data/security.ts). */
  crime?: boolean;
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
          { chance: 0.25, dirtBelow: 40, text: 'The story spread. Customers stayed away and the tower\'s name took a knock.', effects: [{ rep: -4 }, { customers: -0.3, on: 'subject', days: 3 }], delayHours: 8 },
          { chance: 0.3, dirtAtLeast: 40, text: 'It blew over, luckily.', effects: [], delayHours: 8 },
          { chance: 0.7, dirtAtLeast: 40, text: 'More customers came forward. The place was dirty, and everyone knows it now.', effects: [{ rep: -6 }, { customers: -0.35, on: 'subject', days: 4 }], delayHours: 8 },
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
];
