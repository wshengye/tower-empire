import type { PetKind } from '../data/pets';
import type { Crew, CrisisKind } from '../data/emergencies';
import type { RoomKind } from '../data/rooms';
import type { TransportKind } from '../data/transport';

export type RentTier = 0 | 1 | 2 | 3;

/** A floor is one continuous strip of tiles [x0, x1). */
export interface Strip {
  x0: number;
  x1: number;
  /** Twin towers: the open air between the two towers on this floor (tiles gap[0] … gap[1]-1). Floor 1 and up only (sim/floors.ts). */
  gap?: [number, number];
}

export type RoomStatus = 'vacant' | 'occupied' | 'leaving';

/** A business unit is either leased to a tenant (rent) or run by the player (revenue − expenses). */
export type BizMode = 'lease' | 'run';

/** One trading day of a business the player runs. */
export interface BizDay {
  revenue: number;
  /** Ingredients and stock for what was sold. */
  stock: number;
  wages: number;
  /** Utilities plus supplies (packaging, card fees). */
  utilities: number;
  /** Customers served, turned away for lack of staff, and served but bought nothing (too pricey). */
  served: number;
  lost: number;
  noSale: number;
  sold: Record<string, number>;
}

/** An employee of a business the player runs. */
export interface Staff {
  id: number;
  name: string;
  roomId: number;
  role: string;
  /** 1..5 */
  skill: number;
  /** Dollars per game hour. */
  wage: number;
  /** The wage they're content with: what they asked for when hired, or the going rate after training. Paid less, they may quit. */
  wants?: number;
  hiredDay: number;
  /** Away on a training course until this sim time. */
  trainingUntil?: number;
  /** The person who commutes in to do this job. */
  personId?: number;
}

export type ShiftId = 'night' | 'early' | 'late';

/** An in-house cleaner, based in a Janitor's Room. */
export interface Cleaner {
  id: number;
  name: string;
  /** Janitor's Room they're based in. */
  roomId: number;
  shift: ShiftId;
  wage: number;
  hiredDay: number;
  personId?: number;
}

/** Contract cleaners booked from an agency, paid by the hour. */
export interface CleaningContract { count: number; shift: ShiftId }

export interface Room {
  id: number;
  kind: RoomKind;
  level: number;
  x: number;
  w: number;
  tier: RentTier;
  /** A Sky Link: the number of the tower on the site it goes to (data/site.ts). */
  link?: number;
  status: RoomStatus;
  /** Satisfaction 0–100 (venues: business health). */
  sat: number;
  /** Consecutive days below the move-out threshold. */
  lowDays: number;
  /** Rolling score of how good its people's trips have been (0–100). */
  tripScore: number;
  /** Homes and offices: average lift wait and how much longer than fair trips take (sim seconds; absent = no trips yet). */
  waitAvg?: number;
  travelOver?: number;
  /** Shops and venues: how their customers' trips there went, on average (0–100; absent = no customers yet). */
  custMood?: number;
  /** Person ids of workers or residents. */
  occupants: number[];
  customersToday: number;
  salesToday: number;
  customersYesterday: number;
  salesYesterday: number;
  builtDay: number;
  /** Player has taken this room off the market: it won't lease until reopened. For a business you run: closed until reopened. */
  closed?: boolean;
  /** Business units: leased (default) or run by the player. */
  mode?: BizMode;
  /** Homes and offices: who rents it (a tenant type id from data/tenants.ts). */
  tenant?: string;
  /** Add-on upgrades installed (ids from data/upgrades.ts), and what they cost in total. */
  upgrades?: string[];
  upgradeCost?: number;
  /** Homes on a pet floor: the household's pet (data/pets.ts). */
  pet?: PetKind;
  /** The household had to rehome its pet (the floor lost its pet status): unhappy until this time. */
  rehomedT?: number;
  /** A shop's, café's or restaurant's brand: the tenant's, or your house brand if you run it (sim/brands.ts). */
  brand?: Brand;
  /** Food quality, worked out each hour (sim/guide.ts). */
  quality?: number;
  /** How worn it is, 0 (like new) … 100 (worn out). Missing = 0. See data/structure.ts AGEING. */
  wear?: number;
  /** Refurbished recently: its people are pleased until this time. */
  refurbT?: number;
  /** Businesses you run: your price for each menu item (missing = the fair price). */
  prices?: Record<string, number>;
  biz?: BizDay;
  bizY?: BizDay;
  // runtime (not saved)
  inside?: number;
  noAccess?: boolean;
  parked?: number;
  /** Businesses you run: customers that can be served right now (refills with staff on duty). */
  serveTokens?: number;
  /** 0 (spotless) … 100 (filthy). Lobbies keep theirs per floor in World.hallDirt. Hotel rooms: 100 after guests leave, 0 once made up. */
  dirt?: number;
  /** Hotel rooms: the current stay was booked at this share of the nightly rate (a group deal). */
  rateMul?: number;
  /** Hotel rooms: tonight's guests have checked in at the Front Desk (and paid). */
  checkedIn?: boolean;
}

/** The hotel's running scores (saved). */
export interface HotelState {
  /** Guests' rating of the hotel, 0–100 (shown as stars out of 5). */
  rating: number;
  /** Average wait at the Front Desk lately, in game minutes. */
  deskWait: number;
  /** Stays so far (for the advisor and the tutorial). */
  stays: number;
}

/** An event booked in a Conference Room or Ballroom (see data/functions.ts). */
export interface Booking {
  id: number;
  roomId: number;
  /** A FUNCTION_TYPES id. */
  type: string;
  /** e.g. "Okafor–Tanaka wedding". */
  name: string;
  /** The day (dayOf) it's held, and its hours (24h clock). */
  day: number;
  start: number;
  end: number;
  guests: number;
  /** What the organiser pays (fixed when booked). */
  fee: number;
  /** 'booked' → 'on' (guests on their way or there; paid) → 'done'. */
  status: 'booked' | 'on' | 'done';
  /** On the day: guests who got there, who never made it, and the sum of their trip scores. */
  here?: number;
  lost?: number;
  tripSum?: number;
  /** When it's over: how it went (0–100). */
  score?: number;
  /** Booked through an event card at a special price. */
  deal?: boolean;
}

export interface FunctionsState {
  /** Upcoming, running and recent events (the last few are kept for the history list). */
  bookings: Booking[];
  /** Organisers' rating of your function rooms, 0–100. */
  rating: number;
  /** Events held so far. */
  held: number;
  nextId: number;
}

export interface Transport {
  id: number;
  kind: TransportKind;
  /** Left tile of the bank. */
  x: number;
  /** Width in tiles (lifts: 2 × cars). */
  w: number;
  bottom: number;
  top: number;
  cars: number;
  /** Levels where the player switched the stop off. */
  disabledStops: number[];
  homeLevel: number;
  builtCost: number;
  /** Lifts: each car's wear, 0 (just serviced) to 1 (worn out). Missing = 0. See data/liftService.ts. */
  wear?: number[];
  /** Building depth (data/transport.ts DEPTH): the first row the bank stands in (0 = front, missing = 0). */
  z0?: number;
  /** How many rows deep its cars may stand (1–3; missing = 1, the layout before depth). It uses min(rows, cars). */
  rows?: number;
  /** Double-deck cars (data/transport.ts DOUBLE_DECK): each stop serves two floors. Missing = single deck. */
  decks?: 2;
}

/** Staff work in a business you run; cleaners clean (in-house or on contract; housekeepers are cleaners too); responders come to emergencies; guests stay in the hotel. */
export type PersonKind = 'worker' | 'resident' | 'visitor' | 'staff' | 'cleaner' | 'responder' | 'guest' | 'attendee';
export type ArrivalMode = 'walk' | 'car' | 'metro' | 'drone';

export type Leg =
  | { t: 'walk'; level: number; x: number }
  | { t: 'lift'; tr: number; from: number; to: number }
  | { t: 'stair'; tr: number; from: number; to: number };

export type Purpose = 'arrive' | 'home' | 'leave' | 'toVenue' | 'fromVenue' | 'moveIn' | 'clean' | 'checkIn' | 'checkOut';

export type Dest =
  | { kind: 'room'; roomId: number }
  | { kind: 'exit'; via: ArrivalMode; roomId?: number };

/** A person moving around the building right now. Never saved. */
export interface Agent {
  level: number;
  /** Position in metres. */
  x: number;
  lane: number;
  legs: Leg[];
  li: number;
  phase: 'walk' | 'wait' | 'ride' | 'stairs' | 'platform';
  facing: 1 | -1;
  purpose: Purpose;
  dest: Dest;
  startT: number;
  waitSince: number;
  waited: number;
  bank?: number;
  car?: number;
  /** Waiting for a lift: when they next look for a quicker way (BALANCE.RETHINK_S), and how often they've switched this trip. */
  rethinkT?: number;
  switches?: number;
  /** Stair/escalator animation. */
  sFromX?: number;
  sToX?: number;
  sT?: number;
  sDur?: number;
  sFrom?: number;
  sTo?: number;
  /** On an escalator (it runs in the front atrium, in front of the shopfronts), not stairs. */
  sEsc?: boolean;
}

export interface Person {
  id: number;
  kind: PersonKind;
  name: string;
  home?: number;
  work?: number;
  mode: ArrivalMode;
  /** Seed for clothes / skin colours. */
  look: number;
  stress: number;
  /** Residents: commutes out on weekdays. */
  commuter: boolean;
  where: 'outside' | 'room' | 'moving';
  roomId?: number;
  /** Car park where this person's car is parked. */
  parkedAt?: number;
  /** When their car went into the car park (they pay by the hour on the way out: sim/parking.ts). */
  parkT?: number;
  /** Parked in another tower's Car Park and came in through an Underground Concourse: that tower's id (sim/site.ts sharedVia). */
  parkShared?: number;
  /** Staff: their Staff id. In-house cleaners: their Cleaner id. */
  job?: number;
  /** Contract cleaners (not saved; they come and go with their shift). */
  contract?: boolean;
  /** A cleaner called out for one job ("Call a cleaner"): the job (a room id, or a lobby key). Not saved; they leave when it's done. */
  callout?: number;
  /** Housekeepers (cleaners who make up hotel rooms): set for in-house and contract ones alike. */
  house?: boolean;
  /** Hotel guests: the day (dayOf) they check out. Their room is `home`. */
  until?: number;
  /** Event guests ('attendee'): their booking. Their function room is `work`. Not saved. */
  fn?: number;
  /** Event guests: got to their event (runtime). */
  came?: boolean;
  // runtime
  ag?: Agent;
  /** Venue visit ends at this time. */
  stayUntil?: number;
  /** An action that fired while the person was busy. */
  pending?: string;
  /** Visitors: venues still to visit. */
  plan?: number;
  fails?: number;
  /** Cleaners: what they're cleaning now (a room id, or a lobby as −(level + 1000)). */
  task?: number;
  /** The mystery shopper (a visitor; not saved). */
  critic?: boolean;
  /** Out walking the dog (drawn with a dog beside them; not saved). */
  walking?: boolean;
  /** Responders: which crew they're with (not saved; they come and go with the emergency). */
  crew?: Crew;
  /** Security HQ guards out on patrol (responders that stay; not saved, sent out again on load). */
  patrol?: boolean;
}

// ───────────────────────── reviews ─────────────────────────
export type ReviewPart = 'access' | 'clean' | 'venues' | 'vibe';

/** Something the mystery shopper noticed. */
export interface ReviewNote {
  t: number;
  part: ReviewPart;
  /** 0–100 for this moment. */
  score: number;
  /** Thought bubble, e.g. "👎 Waited 3 min". */
  bubble: string;
  /** A sentence for the article. */
  line: string;
  focus?: { level: number; x: number };
  /** Which moment of the visit it was (data/reviews.ts ReviewMoment), so the article doesn't repeat itself. */
  moment?: string;
}

/** A printed review. */
export interface Article {
  id: number;
  day: number;
  paper: string;
  author: string;
  /** The critic's job ("food critic") and id. Older articles have neither. */
  beat?: string;
  critic?: string;
  headline: string;
  /** 1–5 in half stars. */
  stars: number;
  body: string[];
  liked: { text: string; focus?: { level: number; x: number } }[];
  disliked: { text: string; focus?: { level: number; x: number } }[];
  parts: Partial<Record<ReviewPart, number>>;
  /** A promotion review: the rank it was for, the score it needed, and whether it passed. */
  forRank?: number;
  bar?: number;
  passed?: boolean;
  repDelta: number;
  buzz: number;
}

// ───────────────────────── events ─────────────────────────
/** A temporary effect from an event: happier tenants, cheaper rent, more visitors, a closed venue… */
export interface Mod {
  kind: 'sat' | 'rent' | 'visitors' | 'customers' | 'closed' | 'bookings' | 'quality';
  value: number;
  until: number;
  label: string;
  /** One room, or a group: every home and office, every home, every office, one floor's tenants,
   *  the tenants on a floor and the floors either side of it ('near'), every shop and venue, or
   *  every hotel room ('hotel'; 'bookings' mods are always hotel-wide). */
  roomId?: number;
  scope?: 'tenants' | 'homes' | 'offices' | 'floor' | 'near' | 'venues' | 'hotel';
  level?: number;
  /** Lasts as long as this emergency does. */
  crisis?: number;
}

/** An event card waiting for the player's decision (saved, so a reload doesn't skip it). */
export interface PendingEvent {
  id: string;
  t: number;
  subject?: number;
  other?: number;
  /** Money multiplier fixed when the card appeared. */
  scale: number;
  text: string;
  choices: { label: string; hint: string; cost: number; /** Emergencies: which response in the data this is. */ ref?: number }[];
  focus?: { level: number; x: number };
  /** An emergency card: the live emergency it's about. */
  crisis?: number;
  /** A line under the options (e.g. a room that would help next time). */
  tip?: string;
  /** An emergency card brought back up ("Send help") while you wait it out: one option is to keep waiting. */
  again?: boolean;
  /** Filled in once a choice is made: what happened (or "we'll see"). */
  result?: { text: string; lines: string[]; later?: boolean };
}

/** An outcome that plays out later. */
export interface FollowUp { t: number; id: string; choice: number; outcome: number; subject?: number; other?: number; scale: number }

export interface IncidentState {
  nextT: number;
  pending?: PendingEvent;
  mods: Mod[];
  followUps: FollowUp[];
  /** Recent event ids (not repeated for a while). */
  recent: string[];
  /** When the next emergency may start, and the ones playing out now. */
  crisisT: number;
  crises: Crisis[];
}

/** An emergency playing out on the tower (saved). Times are sim seconds. */
export interface Crisis {
  id: number;
  kind: CrisisKind;
  start: number;
  /** The room it's in (fire, burst pipe, trouble). */
  roomId?: number;
  /** A jammed lift: its transport id and car, and how many people were inside. */
  bank?: number;
  car?: number;
  trapped?: number;
  /** The room the crew walks to, and where they're drawn at work (level, metres). */
  spot: number;
  work: { level: number; x: number };
  /** Money multiplier fixed when it started. */
  scale: number;
  /** Your choice (a response index) and how it'll go (an outcome index); unset while the card is up. */
  choice?: number;
  outcome?: number;
  /** The crew on the job, the room they came from (your own team), and how long they need once there (game minutes). */
  crew?: Crew;
  base?: number;
  workM?: number;
  /** Call-out crews walk in at spawnT; they're late after dueT; they got there at arrivedT and finish at fixT. */
  spawnT?: number;
  dueT?: number;
  arrivedT?: number;
  fixT?: number;
  /** Nobody sent: it ends (or gets worse) at this time. */
  selfT?: number;
  /** The first try didn't work and someone else was called in. */
  escalated?: boolean;
  /** Repair bill so far (unscaled dollars), and call-out fees paid. */
  damage: number;
  fees: number;
  /** The crew's people (not meaningful after a reload; respawned then). */
  pids: number[];
}

/** The mystery shopper's visit in progress (not saved: a reload sends a fresh shopper). */
export interface CriticVisit {
  pid: number;
  start: number;
  paper: string;
  author: string;
  /** Which critic (data/reviews.ts CRITICS). */
  critic?: string;
  notes: ReviewNote[];
  /** Every lift wait (sim s), what they spent, what they ate or bought, the highest floor they reached. */
  waits?: number[];
  spent?: number;
  bought?: string[];
  top?: number;
  /** The venue they last left (for "from X to Y"), and the fullest lift car on the current trip. */
  at?: number;
  ride?: { n: number; cap: number; level: number };
  /** What they had at each venue, in order (the article's middle paragraph), and wording already used. */
  stops?: { place: string; verb: string; items: string; price: string; verdict: string; line: string }[];
  used?: string[];
  /** Venues they got into, and every venue they tried (including ones that turned them away). */
  visited: number[];
  tried: number[];
  forRank?: number;
  bar?: number;
}

/** Saved review schedule and press history. */
export interface ReviewState {
  /** When the next shopper walks in (sim time). */
  nextT: number;
  /** Why they're coming: to decide a promotion, or a surprise visit. */
  reason: 'promotion' | 'surprise';
  /** The rank a passed review counts towards (promotion happens once the rest of the checklist is met). */
  passed?: number;
  /** Visitor boost from recent articles (0.1 = +10%); fades daily. */
  buzz: number;
  history: Article[];
  nextId: number;
}

/** The tutorial coach's steps and grand opening (sim/tutorial.ts). Absent on towers that never used it. */
export interface TutorialState {
  /** Goals ticked so far, in the order they were met. */
  done: import('../data/tutorial').GoalId[];
  /** Every goal ticked. */
  finished?: boolean;
  /** Skipped, or closed after finishing. */
  closed?: boolean;
  /** Goals that have earned their XP on this tower (kept when the list is shown again, so it pays once). */
  rewarded?: import('../data/tutorial').GoalId[];
  /** All steps done: when the grand opening is due (sim seconds). */
  opening?: number;
  /** The ribbon has been cut (or this tower doesn't get a grand opening). */
  opened?: boolean;
  /** First-day visitors still to come after the grand opening, and when the next one is due. */
  crowd?: number;
  crowdNext?: number;
}

export interface DayStats {
  day: number;
  income: number;
  expenses: number;
  population: number;
  avgSat: number;
  visitors: number;
  /** The most visitors in the tower at once that day (older days: not recorded). */
  visitorPeak?: number;
  avgWait: number;
  breakdown: Record<string, number>;
}

export interface Notice {
  id: number;
  t: number;
  level: 'info' | 'good' | 'warn' | 'bad';
  text: string;
  /** Optional focus target. */
  focus?: { level: number; x: number };
  roomId?: number;
  /** Tapping it follows this person. */
  follow?: number;
  /** Tapping it opens this article. */
  article?: number;
  /** false: the message log only, no pop-up (something else on screen already says it). */
  toast?: false;
  /** Which tower on the site it's about (site plan; absent = the first). */
  tower?: number;
}

/** The brand a tenant brings to a shop, café or restaurant (data/brands.ts), or your own when you run it. */
export interface Brand {
  name: string;
  /** Vendor level 1–4 (places you run have none: their quality comes from your staff). */
  level?: 1 | 2 | 3 | 4;
  /** Sign colours and lettering. */
  bg: string;
  fg: string;
  style: 'bold' | 'clean' | 'serif' | 'script';
  /** The chef or founder it's named after (level 4). */
  chef?: string;
  /** Its own flair: food quality ± a few points. */
  flair?: number;
  /** Brass Spoons from the food guide (0–3), and when an inspector last came. */
  spoons?: number;
  inspectedT?: number;
  /** How the player prepared for the inspector's visit (added to quality on the day, then cleared). */
  prep?: number;
  /** Named by the player (a place you run). */
  custom?: boolean;
}
