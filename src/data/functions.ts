/**
 * FUNCTIONS — the Conference Room and the Ballroom, which groups book for meetings, conferences,
 * weddings and parties.
 *
 * How bookings work: every morning, each function room may take bookings for the coming week, one
 * event per room per day. The chance a day gets booked depends on the day of the week (weddings
 * on Saturdays, training days on weekdays…), how much organisers like the room (its "appeal":
 * getting there, height, places to eat and drink nearby, your hotel, past events), your price
 * level and the tower's reputation.
 *
 * On the day, the guests arrive together in the hour before the start (a real test for your
 * lifts), stay until the end, and leave together. On all-day events some go out to your
 * restaurants for lunch; after evening events some stop at a bar. Some stay over in your hotel,
 * so a busy events calendar fills hotel rooms too.
 *
 * MONEY: the organiser pays `fee` per guest (at the Standard price level) when the event starts;
 * catering costs CATERING_SHARE of that. Rooms are in rooms.ts (conferenceRoom, ballroom, and the
 * Milestone 4 destinations expoHall and skyArena).
 *
 * The Expo Hall works differently on the day: visitors drift in over the first hours (`arrive`) and
 * each stays a while (`stay`) instead of everyone arriving and leaving together. Sky Arena fans do
 * arrive together, hundreds of them, in the hour before the show.
 */
import type { Amenity } from './tenants';

export type FunctionRoomKind = 'conferenceRoom' | 'ballroom' | 'expoHall' | 'skyArena';

export interface FunctionType {
  id: string;
  name: string;
  emoji: string;
  room: FunctionRoomKind;
  /** How likely a booking is on each day of the week (Mon … Sun), at par appeal and the Standard price. */
  days: [number, number, number, number, number, number, number];
  /** Start and end (24h clock). */
  start: number;
  end: number;
  /** How many guests come. */
  guests: [number, number];
  /** What the organiser pays per guest at the Standard price level. */
  fee: number;
  /** All-day events: the share of guests who go out to one of your restaurants for lunch. */
  lunchOut?: number;
  /** Evening events: guests dance as well as sit at their tables. */
  dancing?: boolean;
  /** Share of guests who stop at a bar on the way out. */
  drinksAfter?: number;
  /** Share of guests who stay the night in your hotel (if it has rooms free). */
  overnight: number;
  /** How the event is named: a company's, a couple's or a person's. */
  host: 'company' | 'couple' | 'person' | 'charity';
  /** Doors open this many hours before the start, and guests arrive from then until just after it (default ARRIVE_EARLY). */
  doors?: number;
  /** Guests drift in over this many hours after the start (from–to), instead of arriving together just before it. */
  arrive?: [number, number];
  /** Each guest stays this many hours (from–to) and then leaves, instead of everyone leaving at the end. */
  stay?: [number, number];
}

export const FUNCTION_TYPES: FunctionType[] = [
  // ───────────── Conference Room ─────────────
  { id: 'meeting', name: 'Board meeting', emoji: '📊', room: 'conferenceRoom', days: [0.22, 0.22, 0.22, 0.22, 0.18, 0, 0],
    start: 10, end: 13, guests: [6, 12], fee: 45, overnight: 0.1, host: 'company' },
  { id: 'training', name: 'Training day', emoji: '🧑‍🏫', room: 'conferenceRoom', days: [0.2, 0.22, 0.22, 0.2, 0.12, 0, 0],
    start: 9, end: 17, guests: [10, 20], fee: 70, lunchOut: 0.5, overnight: 0.15, host: 'company' },
  { id: 'launch', name: 'Product launch', emoji: '🚀', room: 'conferenceRoom', days: [0.05, 0.08, 0.1, 0.12, 0.1, 0, 0],
    start: 14, end: 18, guests: [12, 20], fee: 60, drinksAfter: 0.35, overnight: 0.1, host: 'company' },
  { id: 'workshop', name: 'Weekend workshop', emoji: '🎨', room: 'conferenceRoom', days: [0, 0, 0, 0, 0, 0.3, 0.2],
    start: 10, end: 16, guests: [8, 16], fee: 55, lunchOut: 0.6, overnight: 0.05, host: 'person' },

  // ───────────── Ballroom ─────────────
  { id: 'conference', name: 'Conference', emoji: '🎤', room: 'ballroom', days: [0.1, 0.14, 0.16, 0.14, 0.06, 0, 0],
    start: 9, end: 17, guests: [40, 80], fee: 75, lunchOut: 0.45, drinksAfter: 0.25, overnight: 0.3, host: 'company' },
  { id: 'awards', name: 'Awards dinner', emoji: '🏆', room: 'ballroom', days: [0, 0.04, 0.06, 0.1, 0.06, 0, 0],
    start: 18.5, end: 23, guests: [50, 80], fee: 100, dancing: true, drinksAfter: 0.2, overnight: 0.15, host: 'company' },
  { id: 'wedding', name: 'Wedding', emoji: '💒', room: 'ballroom', days: [0, 0, 0, 0, 0.18, 0.5, 0.22],
    start: 15, end: 23.5, guests: [50, 80], fee: 130, dancing: true, drinksAfter: 0.15, overnight: 0.25, host: 'couple' },
  { id: 'gala', name: 'Charity gala', emoji: '🥂', room: 'ballroom', days: [0, 0, 0, 0.08, 0.1, 0.08, 0],
    start: 19, end: 23.5, guests: [50, 80], fee: 110, dancing: true, drinksAfter: 0.2, overnight: 0.1, host: 'charity' },
  { id: 'party', name: 'Birthday party', emoji: '🎂', room: 'ballroom', days: [0, 0, 0, 0, 0.12, 0.14, 0.04],
    start: 19.5, end: 23.5, guests: [30, 60], fee: 70, dancing: true, drinksAfter: 0.3, overnight: 0.05, host: 'person' },

  // ───────────── Expo Hall (visitors drift in and out all day) ─────────────
  { id: 'tradeFair', name: 'Trade fair', emoji: '🏷️', room: 'expoHall', days: [0.14, 0.18, 0.2, 0.2, 0.14, 0, 0],
    start: 10, end: 17, guests: [140, 240], fee: 32, lunchOut: 0.4, overnight: 0.2, host: 'company', arrive: [0, 4.5], stay: [1.5, 4] },
  { id: 'careersFair', name: 'Careers fair', emoji: '💼', room: 'expoHall', days: [0.08, 0.12, 0.12, 0.1, 0.05, 0, 0],
    start: 10, end: 16, guests: [120, 200], fee: 16, lunchOut: 0.3, overnight: 0.03, host: 'company', arrive: [0, 4], stay: [1, 2.5] },
  { id: 'fanExpo', name: 'Fan expo', emoji: '🎮', room: 'expoHall', days: [0, 0, 0, 0, 0.06, 0.38, 0.3],
    start: 10, end: 18, guests: [180, 240], fee: 24, lunchOut: 0.6, drinksAfter: 0.15, overnight: 0.1, host: 'charity', arrive: [0, 5], stay: [2, 5] },
  { id: 'artFair', name: 'Art & design fair', emoji: '🖼️', room: 'expoHall', days: [0, 0, 0, 0.05, 0.1, 0.26, 0.24],
    start: 11, end: 19, guests: [120, 200], fee: 28, lunchOut: 0.35, drinksAfter: 0.3, overnight: 0.1, host: 'charity', arrive: [0, 5.5], stay: [1.5, 3.5] },

  // ───────────── Sky Arena (everyone arrives just before the show) ─────────────
  { id: 'concert', name: 'Concert', emoji: '🎤', room: 'skyArena', days: [0, 0, 0.04, 0.08, 0.28, 0.42, 0.12],
    start: 20, end: 22.5, guests: [320, 450], fee: 48, dancing: true, drinksAfter: 0.3, overnight: 0.12, host: 'person', doors: 1.75 },
  { id: 'fightNight', name: 'Fight night', emoji: '🥊', room: 'skyArena', days: [0, 0, 0, 0, 0.14, 0.3, 0],
    start: 19.5, end: 22.5, guests: [300, 450], fee: 42, drinksAfter: 0.35, overnight: 0.08, host: 'charity', doors: 1.75 },
  { id: 'esports', name: 'Esports final', emoji: '🕹️', room: 'skyArena', days: [0, 0, 0, 0.04, 0.08, 0.28, 0.3],
    start: 14, end: 19, guests: [260, 420], fee: 32, lunchOut: 0.2, drinksAfter: 0.15, overnight: 0.1, host: 'company', doors: 1.5 },
  { id: 'comedy', name: 'Comedy gala', emoji: '😂', room: 'skyArena', days: [0, 0.04, 0.08, 0.14, 0.18, 0.16, 0.04],
    start: 20, end: 22.5, guests: [220, 380], fee: 36, drinksAfter: 0.4, overnight: 0.06, host: 'charity', doors: 1.5 },
];

export interface FnRate {
  name: string;
  /** Fees × this. */
  price: number;
  /** Bookings × this. */
  demand: number;
  /** Organisers' appeal of the room. */
  appeal: number;
}

export const FUNCTIONS = {
  /** The four price levels (same order as rent levels: Low, Standard, High, Premium). */
  RATES: [
    { name: 'Low', price: 0.8, demand: 1.25, appeal: 5 },
    { name: 'Standard', price: 1, demand: 1, appeal: 0 },
    { name: 'High', price: 1.25, demand: 0.8, appeal: -4 },
    { name: 'Premium', price: 1.55, demand: 0.6, appeal: -8 },
  ] as FnRate[],

  // ───────────── bookings ─────────────
  /** Bookings are taken for up to this many days ahead (from tomorrow), once a day at BOOK_HOUR. */
  LEAD_DAYS: 7,
  BOOK_HOUR: 10,
  /** Appeal at which bookings come as often as each type's `days` says; better rooms book more, worse ones far less. */
  APPEAL_PAR: 65,
  /** Most likely any one day can be booked. */
  MAX_CHANCE: 0.9,

  // ───────────── on the day ─────────────
  /** Guests arrive between this many hours before the start and this many after it. */
  ARRIVE_EARLY: 0.75,
  ARRIVE_LATE: 0.2,
  /** Lunch break for all-day events (24h clock). */
  LUNCH: 12.5,
  /** Catering, as a share of the fee. */
  CATERING_SHARE: 0.35,
  /** What guests want nearby (0–1): places to eat and drink. */
  WANTS: {
    conferenceRoom: { food: 1, coffee: 0.7, nightlife: 0.2 },
    ballroom: { food: 0.8, nightlife: 0.8, coffee: 0.3 },
    expoHall: { food: 1, coffee: 0.8 },
    skyArena: { nightlife: 1, food: 0.7 },
  } as Record<FunctionRoomKind, Partial<Record<Amenity, number>>>,

  // ───────────── reviews ─────────────
  /** Organisers' rating of your function rooms (0–100). A new tower starts here. */
  START_RATING: 60,
  /** Each event moves the rating this share of the way to how it went. */
  RATING_WEIGHT: 0.2,
  /** Appeal per rating point above or below the start. */
  RATING_APPEAL: 0.25,
  /** How an event is judged: the room's appeal, how easily guests got there, and the share who never made it. */
  JUDGE_APPEAL: 0.5,
  JUDGE_TRIPS: 0.5,
  NO_SHOW_PENALTY: 60,

  /** The hotel: an event today adds bookings for tonight, up to this much (0.6 = +60%). */
  HOTEL_BOOST_MAX: 0.6,
};

/** Fictional organisers. */
export const COMPANIES = [
  'Northwind', 'Bluepeak', 'Harbourline', 'Copperleaf', 'Silverbirch', 'Lumen Labs', 'Orbitra', 'Kestrel & Co', 'Greystone',
  'Tidewater', 'Brightforge', 'Vantage Point', 'Meridian', 'Fernhill', 'Quillstone', 'Redwood Logistics', 'Aster Health',
  'Pinecrest Bank', 'Solace Insurance', 'Halcyon Media',
];
export const TOPICS: Record<string, string[]> = {
  meeting: ['board meeting', 'quarterly review', 'strategy day'],
  training: ['sales training', 'leadership course', 'first-aid course', 'onboarding day'],
  launch: ['product launch', 'press briefing', 'investor pitch'],
  workshop: ['pottery workshop', 'writing class', 'photography workshop', 'coding bootcamp'],
  conference: ['summit', 'expo', 'developer conference', 'industry forum'],
  awards: ['awards night', 'annual dinner', 'staff awards'],
  gala: ['children\'s hospital gala', 'wildlife fund gala', 'arts gala', 'food bank ball'],
  party: ['40th birthday', '50th birthday', '30th birthday', 'retirement party'],
  tradeFair: ['trade fair', 'industry expo', 'product showcase', 'buyers\' fair'],
  careersFair: ['careers fair', 'graduate jobs fair', 'hiring day'],
  fanExpo: ['Comics & Games Expo', 'Anime & Cosplay Weekend', 'Retro Gaming Fair', 'Board Game Convention'],
  artFair: ['City Art Fair', 'Design Week Market', 'Makers\' Fair', 'Photography Show'],
  concert: ['world tour', 'farewell tour', 'album launch', 'reunion show', 'unplugged night'],
  fightNight: ['City Fight Night', 'Championship Bout', 'Charity Boxing Night'],
  esports: ['league final', 'championship final', 'invitational'],
  comedy: ['Comedy Gala', 'Laugh Riot Live', 'Stand-up Showcase'],
};
