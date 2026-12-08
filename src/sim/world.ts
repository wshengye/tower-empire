import { BALANCE, LAND, MAX_FLOORS_BY_STAR, OLD_MONEY_SCALE, RENT_TIERS } from '../data/balance';
import { ROOMS, isFunctionRoom, isHall, isHotelRoom, isOperated, isPlant, isTenantRoom, isTowerLink, needsSky, skyClearance, type RoomKind } from '../data/rooms';
import { CLEARANCE } from '../data/clearance';
import { DEPTH, DOUBLE_DECK, TRANSPORT, canDoubleDeck, sharesDepth, transportWidth, type TransportKind } from '../data/transport';
import * as depth from './depth';
import { MinHeap } from './heap';
import type { Amenity } from '../data/tenants';
import { Rng } from './rng';
import { at, dayOf, DAY, HOUR } from './time';
import type { Cleaner, CleaningContract, CriticVisit, DayStats, FunctionsState, HotelState, IncidentState, Notice, Person, RentTier, ReviewState, Room, Staff, Strip, Transport, TutorialState } from './types';
import { RouteGraph } from './routing';
import { LiftBank, MaglevLoop, maglevMaxCars } from './lifts';
import * as people from './people';
import type { Loan } from './loans';
import * as economy from './economy';
import * as business from './business';
import * as cleaning from './cleaning';
import * as units from './units';
import * as reviews from './reviews';
import * as incidents from './incidents';
import * as emergencies from './emergencies';
import * as hotels from './hotel';
import * as functions from './functions';
import * as tutorial from './tutorial';
import * as progress from './progress';
import type { Unlock } from '../data/levels';
import * as utilities from './utilities';
import * as waste from './waste';
import * as security from './security';
import * as liftService from './liftService';
import * as seasons from './seasons';
import * as visitors from './visitors';
import * as lobby from './lobby';
import * as pets from './pets';
import * as parking from './parking';
import * as guide from './guide';
import * as brands from './brands';
import type { SeasonState } from './seasons';
import type { ServiceJob } from './liftService';
import { UTILITIES } from '../data/utilities';
import { STRUCTURE } from '../data/structure';
import * as city from './city';
import * as racing from './racing';
import { TWIN } from '../data/twin';
import { inGap, joinFloor, newTiles, sameStrip, segsOf, stripOf, tilesOf, type Seg } from './floors';
import { TUTORIAL } from '../data/tutorial';
import * as siteplan from './site';
import type { Placement } from './site';
import type { UpgradeDef } from '../data/upgrades';

export interface Check {
  ok: boolean;
  reason?: string;
  cost: number;
  /** Part of `cost` that pays for floor the game builds for you (missing floors underneath, gaps). */
  floorCost?: number;
  /** That floor, for the build preview. */
  floors?: FloorPlan;
  /** A word for the build preview (e.g. a lift that goes in behind another). */
  note?: string;
}

/** Where a lift bank fits (checkTransport): its first row, the rows its cars use, and its width in tiles. */
export interface TransportFit { z0: number; rows: number; w: number }

/** Floor the game will build for you: each level's new extent, how many tiles that adds, and the price. */
export interface FloorPlan {
  add: Map<number, Strip>;
  tiles: number;
  cost: number;
  /** Floor held up over an outdoor room's open air (data/clearance.ts): tiles of each kind, and the room it's over. */
  span?: { heavy: number; bridge: number; over: RoomKind };
}

/** How floor over open air is held up: resting on buildings on both sides, or by a truss and columns from one side. */
export type SpanKind = 'bridge' | 'heavy';
/** No floor to build (a Sky Bridge brings its own deck). */
const NO_FLOORS = (): FloorPlan => ({ add: new Map(), tiles: 0, cost: 0 });

export interface SimEvent { pid: number; act: string }

/**
 * One level's tiles: tile → room (or transport) id, 0 = empty. It covers every plot of land that
 * could ever be bought, so x runs from −LAND.MAX_LEFT (plots bought on the left) to the far right.
 */
export class Row {
  private a = new Int32Array(LAND_SPAN);
  get(x: number): number { const i = x + LAND_ORIGIN; return i >= 0 && i < this.a.length ? this.a[i] : 0; }
  set(x: number, v: number) { const i = x + LAND_ORIGIN; if (i >= 0 && i < this.a.length) this.a[i] = v; }
  fill(v: number) { this.a.fill(v); }
  /** Every id on the level (in no particular order, with zeros). */
  ids(): Int32Array { return this.a; }
}
const OUTSIDE = 'Outside your land: buy the plot next door (Build → Land)';
/** Tiles of land left of the starting lot that could be bought (x below 0). */
const LAND_ORIGIN = LAND.PLOT_TILES * LAND.MAX_PLOTS;
const LAND_SPAN = LAND_ORIGIN + BALANCE.LOT_TILES + LAND.PLOT_TILES * LAND.MAX_PLOTS;

export interface Ledger {
  income: Record<string, number>;
  expenses: Record<string, number>;
  visitors: number;
  /** The most visitors in the tower at once today (checked hourly). */
  visitorPeak?: number;
  visitorScore: number;
  visitorN: number;
  waitSum: number;
  waitN: number;
}

type Listener = (type: string, payload?: unknown) => void;

export const emptyLedger = (): Ledger => ({ income: {}, expenses: {}, visitors: 0, visitorPeak: 0, visitorScore: 0, visitorN: 0, waitSum: 0, waitN: 0 });

/** 2: real-world prices (old saves are scaled down), businesses you run, staff. */
export const SAVE_VERSION = 2;

export interface SaveData {
  v: number;
  /** The site's other towers (site plan, sim/site.ts), on the first tower's save. */
  annex?: { id: number; place: Placement; data: SaveData }[];
  name: string;
  t: number;
  funds: number;
  stars: number;
  reputation: number;
  rng: number;
  nextId: number;
  bankruptDays: number;
  /** [level, x0, x1] or, for a floor split between twin towers, [level, x0, x1, gap start, gap end]. */
  strips: number[][];
  rooms: Room[];
  transports: Transport[];
  persons: Person[];
  staff?: Staff[];
  cleaners?: Cleaner[];
  contract?: CleaningContract;
  hallDirt?: [number, number][];
  stats: DayStats[];
  ledger: Ledger;
  savedAt: number;
  /** Mystery shopper schedule and past articles (added with reviews; older saves start fresh). */
  reviews?: ReviewState;
  /** Event cards: the next one, one waiting for a decision, and effects still running. */
  incidents?: IncidentState;
  /** The bank loan being repaid, if any. */
  loan?: Loan | null;
  /** The hotel's rating and Front Desk wait (added with the hotel; older saves start fresh). */
  hotel?: HotelState;
  /** Contract housekeepers booked by the hour. */
  hkContract?: CleaningContract;
  /** Conference Room and Ballroom bookings (added with function rooms; older saves start fresh). */
  functions?: FunctionsState;
  tutorial?: TutorialState;
  /** When shortages start to bite (towers from before utilities get a few days' grace). Absent on old saves. */
  utilGrace?: number;
  /** When swaying starts to count (towers from before structure get a few days' grace). Absent on old saves. */
  structGrace?: number;
  /** Planning permits granted (data/city.ts). Absent on old saves: they get what their height needs. */
  permits?: number;
  /** Rubbish waiting for the truck (absent on saves from before rubbish existed). */
  waste?: waste.WasteSave;
  /** XP, level and the kinds of room built so far (absent on saves from before levels: see progress.migrate). */
  progress?: { xp: number; level: number; legacyStars: number; built: string[] };
  /** Everything open and every system on (tests and the dev sandbox). */
  sandbox?: boolean;
  /** Seasonal goals, festival and snow (absent on saves from before seasons: they start fresh). */
  season?: SeasonState;
  /** Land owned, [x0, x1) (absent on saves from before land could be bought: the 80-tile lot). */
  lot?: [number, number];
  /** The lobby's look and features (absent: standard, none). */
  lobby?: lobby.LobbyState;
  /** The Pet-Friendly Certificate and pet floors (absent: none yet). */
  pets?: pets.PetState;
  /** The parking fee (absent = the fair fee, and on saves from before parking fees). */
  parking?: Partial<parking.ParkingState>;
  /** The food guide (absent on saves from before it). */
  guide?: Partial<guide.GuideState>;
  /** Your racehorses and the league (sim/racing.ts); the first tower's only. */
  racing?: Partial<racing.RacingState>;
}

export class World {
  /** New towers start in the sandbox when this is set (the test setup sets it). */
  static sandboxDefault = false;
  /** New towers have seasons on unless this is cleared (the test setup clears it, so seasons don't shift other tests). */
  static seasonsDefault = true;
  /**
   * Site plan (sim/site.ts, data/site.ts): on the site's other towers, the first tower. They share its
   * money, stars, XP and level, season, loan and messages (the accessors below); null on the first.
   */
  host: World | null = null;
  /** On the first tower: the site's other towers. */
  annex: World[] = [];
  /** Where this tower stands on the site (the first stands at 0, 0, unturned). */
  place: Placement = { x: 0, z: 0, rot: 0 };
  /** This tower's number on its site (0 = the first). */
  towerId = 0;
  /** On the first tower: the other towers' profit and visitors at midnight, added to its own for the day's XP. */
  siteDay = { profit: 0, visitors: 0 };
  private _funds: number = BALANCE.START_FUNDS;
  private _stars = 1;
  private _xp = 0;
  private _level = 1;
  private _legacyStars = 0;
  private _builtKinds = new Set<Unlock>();
  private _lastXp: { amount: number; why: string; t: number } | null = null;
  private _sandbox = false;
  private _bankruptDays = 0;
  private _gameOver = false;
  private _notices: Notice[] = [];
  private _racing: racing.RacingState = racing.freshState();
  private _season: SeasonState = { seed: 0, index: 0, goals: [], count: {}, festivalOffered: -1, festivalUntil: 0, snow: 0 };
  private _seasonsOn = World.seasonsDefault;
  private _loan: Loan | null = null;
  get funds(): number { return this.host ? this.host.funds : this._funds; }
  set funds(v: number) { if (this.host) this.host.funds = v; else this._funds = v; }
  get stars(): number { return this.host ? this.host.stars : this._stars; }
  set stars(v: number) { if (this.host) this.host.stars = v; else this._stars = v; }
  /** XP earned so far, the level it (and the star) allows, and for towers from before levels the star whose old unlocks they keep. See sim/progress.ts. */
  get xp(): number { return this.host ? this.host.xp : this._xp; }
  set xp(v: number) { if (this.host) this.host.xp = v; else this._xp = v; }
  get level(): number { return this.host ? this.host.level : this._level; }
  set level(v: number) { if (this.host) this.host.level = v; else this._level = v; }
  get legacyStars(): number { return this.host ? this.host.legacyStars : this._legacyStars; }
  set legacyStars(v: number) { if (this.host) this.host.legacyStars = v; else this._legacyStars = v; }
  /** Kinds of room and transport built at least once (the first of each earns XP). */
  get builtKinds(): Set<Unlock> { return this.host ? this.host.builtKinds : this._builtKinds; }
  set builtKinds(v: Set<Unlock>) { if (this.host) this.host.builtKinds = v; else this._builtKinds = v; }
  /** The last XP earned, for the level bar's "+20 XP" (not saved). */
  get lastXp() { return this.host ? this.host.lastXp : this._lastXp; }
  set lastXp(v: { amount: number; why: string; t: number } | null) { if (this.host) this.host.lastXp = v; else this._lastXp = v; }
  /** Everything open and every system on, whatever the level and star (tests and the dev sandbox). */
  get sandbox(): boolean { return this.host ? this.host.sandbox : this._sandbox; }
  set sandbox(v: boolean) { if (this.host) this.host.sandbox = v; else this._sandbox = v; }
  get bankruptDays(): number { return this.host ? this.host.bankruptDays : this._bankruptDays; }
  set bankruptDays(v: number) { if (this.host) this.host.bankruptDays = v; else this._bankruptDays = v; }
  get gameOver(): boolean { return this.host ? this.host.gameOver : this._gameOver; }
  set gameOver(v: boolean) { if (this.host) this.host.gameOver = v; else this._gameOver = v; }
  /** Messages, newest first (one list for the whole site). */
  get notices(): Notice[] { return this.host ? this.host.notices : this._notices; }
  set notices(v: Notice[]) { if (this.host) this.host.notices = v; else this._notices = v; }
  /** Seasons: goals, festival, snow on the ground (see sim/seasons.ts). */
  get season(): SeasonState { return this.host ? this.host.season : this._season; }
  set season(v: SeasonState) { if (this.host) this.host.season = v; else this._season = v; }
  /** Seasons change demand and weather (tests switch this off so nothing else shifts). */
  /** The site's racing stable (kept on the first tower). */
  get racing(): racing.RacingState { return this.host ? this.host.racing : this._racing; }
  set racing(v: racing.RacingState) { if (this.host) this.host.racing = v; else this._racing = v; }
  get seasonsOn(): boolean { return this.host ? this.host.seasonsOn : this._seasonsOn; }
  set seasonsOn(v: boolean) { if (this.host) this.host.seasonsOn = v; else this._seasonsOn = v; }
  /** The bank loan being repaid, if any (see sim/loans.ts). */
  get loan(): Loan | null { return this.host ? this.host.loan : this._loan; }
  set loan(v: Loan | null) { if (this.host) this.host.loan = v; else this._loan = v; }
  /** The first tower on this tower's site (itself, for the first). */
  get site(): World { return this.host ?? this; }
  /** Every tower on this tower's site, the first first. */
  get towers(): World[] { const h = this.host ?? this; return [h, ...h.annex]; }
  /** The tower whose event or emergency card is up, waiting for you (one at a time across the site), if any. */
  get cardTower(): World | undefined { return this.towers.find((t) => !!t.incidents.pending); }
  /** A tower on this site by its number. */
  tower(id: number): World | undefined { return this.towers.find((t) => t.towerId === id); }

  name = 'New Tower';
  t = at(0, 7);
  /** The land you own: tiles [x0, x1). Starts as the 80-tile lot; plots bought next door widen it (x0 can go below 0). */
  lot: { x0: number; x1: number } = { x0: 0, x1: BALANCE.LOT_TILES };
  reputation: number = BALANCE.START_REPUTATION;
  rng = new Rng();
  nextId = 1;

  strips = new Map<number, Strip>();
  rooms = new Map<number, Room>();
  transports = new Map<number, Transport>();
  persons = new Map<number, Person>();
  /** Employees of the businesses you run. */
  staff = new Map<number, Staff>();
  /** In-house cleaners (based in Janitor's Rooms). */
  cleaners = new Map<number, Cleaner>();
  /** Contract cleaners booked by the hour. */
  contract: CleaningContract = { count: 0, shift: 'night' };
  /** Contract housekeepers (they make up hotel rooms) booked by the hour. */
  hkContract: CleaningContract = { count: 0, shift: 'early' };
  /** The hotel's rating from past guests and the Front Desk wait (see sim/hotel.ts). */
  hotel: HotelState = hotels.freshState();
  /** Events booked in the Conference Room and Ballroom, and organisers' rating (see sim/functions.ts). */
  functions: FunctionsState = functions.freshState();
  /** The tutorial coach, if this tower uses it (sim/tutorial.ts). */
  tutorial?: TutorialState;
  /** When to check the coach's steps next (not saved). */
  private tutorialT = 0;
  /** Who supplies power, water and data to each floor (worked out after every build; not saved). */
  util: utilities.UtilState = utilities.blank();
  /** Shortages don't bite before this time (an old tower's grace period after utilities arrived). */
  utilGrace = 0;
  /** Swaying floors don't bother anyone before this time (an old tower's grace after structure arrived). */
  structGrace = 0;
  /** Planning permits granted: each raises how tall the tower may go (sim/city.ts). */
  permits = 0;
  /** Rubbish waiting for the morning truck, and the truck itself (see sim/waste.ts). */
  waste: waste.WasteState = waste.freshState(this);
  /** Lobby and sky-lobby dirt, per floor. */
  hallDirt = new Map<number, number>();
  stats: DayStats[] = [];
  ledger: Ledger = emptyLedger();
  /** Mystery shoppers: when the next one comes, the press buzz, and past articles. */
  reviews: ReviewState = { nextT: Infinity, reason: 'surprise', buzz: 0, history: [], nextId: 1 };
  /** Event cards and their lingering effects. */
  incidents: IncidentState = { nextT: Infinity, mods: [], followUps: [], recent: [], crisisT: Infinity, crises: [] };
  /** Emergency responders in the building (not saved). */
  crewPids = new Set<number>();
  /** Security HQ guards on patrol (not saved), and when to check on them next. */
  patrolPids = new Set<number>();
  patrolT = 0;
  /** Maintenance crews servicing lift cars (not saved), and when to check on them next. */
  liftJobs: ServiceJob[] = [];
  serviceT = 0;

  // ── derived / runtime ──
  /** Room occupancy per level: tile → room id (0 = empty). */
  grid = new Map<number, Row>();
  /** Transport occupancy per level: tile → transport id (0 = empty). */
  tgrid = new Map<number, Row>();
  /** Escalators, in the front atrium: they don't block rooms, so they have their own map (foot and landing). */
  agrid = new Map<number, Row>();
  banks = new Map<number, LiftBank>();
  graph = new RouteGraph();
  /** Routes for staff, cleaners and crews: the public graph plus Service Lifts. */
  staffGraph = new RouteGraph();
  /** People currently moving (have an agent). */
  active = new Set<number>();
  events = new MinHeap<SimEvent>();
  /** Construction version — bumps whenever the layout changes (renderer rebuilds). */
  version = 0;
  /** Bumps when room states change (lights on/off etc). */
  stateVersion = 0;
  visitorCarry = 0;
  nextTrainT = 0;
  /** Metro stations: train animation state + people waiting to arrive. */
  trains = new Map<number, { phase: 'none' | 'in' | 'dwell' | 'out'; t: number; queue: number[] }>();
  /** Drone Ports: the air taxi's state, visitors waiting to fly in, and the earliest the next taxi can come (not saved). */
  pads = new Map<number, { phase: 'none' | 'in' | 'dwell' | 'out'; t: number; queue: number[]; next: number }>();
  /** The tower has a Cargo Hub (data/cargo.ts). Worked out after each build. */
  cargoHub = false;
  /** Amenities per floor: route time (sim seconds) to the nearest of each kind. */
  amenity = new Map<number, Partial<Record<Amenity, number>>>();
  lastUndo: { kind: 'room' | 'rooms' | 'transport' | 'move'; ids: number[]; cost: number; t: number; from?: { level: number; x: number }; strips?: Map<number, Strip>; floorCost?: number } | null = null;
  /** Cleaners at work now, and which place each is cleaning (runtime). */
  cleanerPids = new Set<number>();
  cleanClaims = new Map<number, number>();
  /** Build-menu switch: do newly built rooms go on the market straight away? (Set by the game from player prefs.) */
  openOnBuild = true;
  /** The mystery shopper's visit in progress (runtime). */
  critic: CriticVisit | null = null;
  /** The lobby's look and add-on features (sim/lobby.ts). */
  lobby: lobby.LobbyState = lobby.fresh();
  /** The Pet-Friendly Certificate, pet floors, mess and complaints (sim/pets.ts). */
  pets: pets.PetState = pets.fresh();
  /** The hourly parking fee and how it went today and yesterday (sim/parking.ts). */
  parking: parking.ParkingState = parking.fresh();
  /** The Brass Spoon Guide: when the next inspector is due, and past verdicts (sim/guide.ts). */
  guide: guide.GuideState = guide.fresh();
  /** Guests in line at each Front Desk (runtime). */
  deskLines = new Map<number, hotels.DeskLine>();
  private listeners: Listener[] = [];
  private noticeId = 1;
  private lastHour = -1;

  // ───────────────────────── events ─────────────────────────
  on(fn: Listener) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  emit(type: string, payload?: unknown) { for (const l of this.listeners) l(type, payload); }

  notify(level: Notice['level'], text: string, extra: Partial<Notice> = {}) {
    if (this.host) { this.host.notify(level, text, { ...extra, tower: this.towerId }); return; }
    const from = this.annex.length ? this.tower(extra.tower ?? 0) : undefined;
    const named = from && !text.startsWith(from.name);
    const n: Notice = { id: this.noticeId++, t: this.t, level, text: named ? `${from.name}: ${text}` : text, ...extra };
    this.notices.unshift(n);
    if (this.notices.length > 60) this.notices.length = 60;
    this.emit('notice', n);
  }

  // ───────────────────────── queries ─────────────────────────
  get population(): number {
    let n = 0;
    for (const r of this.rooms.values()) if (isTenantRoom(r.kind) || isHotelRoom(r.kind)) n += r.occupants.length;
    return n;
  }
  get floorsAbove(): number {
    let top = -1;
    for (const l of this.strips.keys()) if (l > top) top = l;
    return top + 1;
  }
  get maxLevel(): number { return MAX_FLOORS_BY_STAR[this.stars] - 1; }

  roomAt(level: number, x: number): Room | undefined {
    const id = this.grid.get(level)?.get(x) ?? 0;
    return id ? this.rooms.get(id) : undefined;
  }
  /** The lift or flight of stairs on this tile (the front one, if lifts stand one behind another). Not escalators: see escalatorAt. */
  transportAt(level: number, x: number): Transport | undefined {
    const id = this.tgrid.get(level)?.get(x) ?? 0;
    return id ? this.transports.get(id) : undefined;
  }
  /** Every lift or flight of stairs on this tile, front row first. */
  transportsAt(level: number, x: number): Transport[] {
    const out: Transport[] = [];
    for (const tr of this.transports.values()) {
      if (tr.kind === 'escalator' || x < tr.x || x >= tr.x + tr.w) continue;
      const lift = TRANSPORT[tr.kind].isLift;
      if (lift ? level >= tr.bottom && level <= tr.top : level === tr.bottom || level === tr.top) out.push(tr);
    }
    return out.sort((a, b) => depth.firstRow(a) - depth.firstRow(b));
  }
  /**
   * The escalator in the front atrium at this tile (its foot on `level`, or its landing). Given a
   * height `y` (metres), only if it's near the moving stairs there, so a tap above or below them
   * reaches the shop behind.
   */
  escalatorAt(level: number, x: number, y?: number): Transport | undefined {
    const tx = Math.floor(x);
    const id = this.agrid.get(level)?.get(tx) ?? 0;
    const tr = id ? this.transports.get(id) : undefined;
    if (!tr || y === undefined) return tr;
    // the stairs rise from 0.5 m to 5.5 m across the 6 m model, by one floor
    const F = BALANCE.FLOOR_M, mx = (x - tr.x) * BALANCE.TILE_M;
    const line = tr.bottom * F + Math.max(0, Math.min(F, (mx - 0.5) * F / 5));
    return y >= line - 0.6 && y <= line + 1.6 ? tr : undefined;
  }
  hasSlab(level: number, x: number): boolean {
    const s = this.strips.get(level);
    if (!s || x < s.x0 || x >= s.x1) return false;
    return !inGap(s, x) || this.roomAt(level, x)?.kind === 'skyBridge'; // open air between twin towers, unless bridged
  }
  /** Twin towers are open (★5 and the Sky Bridge's level): floor built far enough away starts a second tower. */
  twinOpen(): boolean { return this.stars >= 5 && !progress.lockReason(this, 'skyBridge'); }
  /** Is the open air between the twin towers on this floor bridged all the way across? */
  bridged(level: number): boolean {
    const s = this.strips.get(level);
    if (!s?.gap) return false;
    for (let x = s.gap[0]; x < s.gap[1]; x++) if (this.roomAt(level, x)?.kind !== 'skyBridge') return false;
    return true;
  }
  /** Which of the twin towers a tile is in on a split floor (0 = the left one, 1 = the right); 0 on floors in one piece. */
  sideOf(level: number, x: number): 0 | 1 {
    const s = this.strips.get(level);
    return s?.gap && x >= (s.gap[0] + s.gap[1]) / 2 ? 1 : 0;
  }
  /** The key `amenity` is stored under: per floor, and per tower on a split floor. */
  amenityKey(level: number, x: number): number { return this.sideOf(level, x) ? level + 0.5 : level; }
  /** Levels where express lifts stop: ground, sky lobbies, transit basements. */
  isHubLevel(level: number): boolean {
    if (level === 0) return true;
    const g = this.grid.get(level);
    if (!g) return false;
    for (const id of g.ids()) {
      const r = id ? this.rooms.get(id) : undefined;
      if (r && (r.kind === 'skyLobby' || r.kind === 'metro' || r.kind === 'carPark')) return true;
    }
    return false;
  }
  roomCenterX(r: Room): number { return (r.x + r.w / 2) * BALANCE.TILE_M; }

  private gridFor(level: number, map: Map<number, Row>) {
    let g = map.get(level);
    if (!g) { g = new Row(); map.set(level, g); }
    return g;
  }
  // ───────────────────────── land ─────────────────────────
  /** Plots bought so far on this side. */
  plotsBought(side: 'left' | 'right'): number {
    return Math.round((side === 'left' ? -this.lot.x0 : this.lot.x1 - BALANCE.LOT_TILES) / LAND.PLOT_TILES);
  }
  /** What the next plot costs (either side: the price climbs with every plot you own), or null if that side is all bought. */
  plotCost(side: 'left' | 'right'): number | null {
    if (this.plotsBought(side) >= LAND.MAX_PLOTS) return null;
    const owned = this.plotsBought('left') + this.plotsBought('right');
    return Math.round(LAND.FIRST_PLOT_COST * LAND.PLOT_COST_GROWTH ** owned / 1000) * 1000;
  }
  /** Buy the plot next door on one side: the lot gets LAND.PLOT_TILES wider. */
  buyPlot(side: 'left' | 'right'): Check {
    const cost = this.plotCost(side);
    if (cost === null) return { ok: false, reason: `No more land for sale on the ${side}`, cost: 0 };
    if (cost > this.funds) return { ok: false, reason: 'Not enough funds', cost };
    const blocked = this.plotBlocked(side);
    if (blocked) return { ok: false, reason: blocked, cost };
    this.spend(cost, 'Land');
    if (side === 'left') this.lot.x0 -= LAND.PLOT_TILES; else this.lot.x1 += LAND.PLOT_TILES;
    this.version++;
    this.stateVersion++;
    this.notify('good', `You bought the plot to the ${side}: your land is now ${(this.lot.x1 - this.lot.x0) * BALANCE.TILE_M} m wide.`);
    this.emit('construct');
    return { ok: true, cost };
  }
  /** Would the plot next door on this side run into another tower's land (or off the site)? Why, or null. */
  plotBlocked(side: 'left' | 'right'): string | null {
    if (this.towers.length < 2) return null;
    const lot = side === 'left' ? { x0: this.lot.x0 - LAND.PLOT_TILES, x1: this.lot.x1 } : { x0: this.lot.x0, x1: this.lot.x1 + LAND.PLOT_TILES };
    return siteplan.landBlocked(this.site, this.place, lot, this);
  }
  /** Is [x0, x1) on land you own? */
  onLot(x0: number, x1: number): boolean { return x0 >= this.lot.x0 && x1 <= this.lot.x1; }

  // ───────────────────────── construction checks ─────────────────────────
  /**
   * `roofDeck`: rooftop rooms (terraces, pool, cinema…) and the lifts and stairs that reach them may
   * also use the roof of the top floor allowed, one level above the floor limit, so a tower built
   * right up to its limit still has somewhere to put them.
   */
  private levelAllowed(level: number, roofDeck = false): string | null {
    if (level > this.maxLevel + (roofDeck ? 1 : 0)) return `Max ${this.maxLevel + 1} floors at ★${this.stars}${roofDeck ? ' (plus rooftop rooms on the roof)' : ' (rooftop rooms can still go on the roof)'}`;
    if (level < -BALANCE.MAX_BASEMENT) return `Deepest basement is B${BALANCE.MAX_BASEMENT}`;
    const pf = city.permitFloors(this);
    if (level > pf - 1 + (roofDeck ? 1 : 0)) return `Above ${pf} floors needs planning permission (Rank → Planning)`;
    return null;
  }

  /** An outdoor room at (level, x): is there floor too close above it (data/clearance.ts)? Why, or null. */
  private skyOver(kind: RoomKind, level: number, x: number): string | null {
    const need = skyClearance(kind), w = ROOMS[kind].tiles;
    for (let i = x; i < x + w; i++) {
      for (const l of this.strips.keys()) {
        if (l <= level || l - level > need || !this.hasSlab(l, i)) continue;
        if (Number.isFinite(need)) return `Needs open sky: the ${need} floors above it must be empty`;
        return level === 0 ? 'Needs open sky: build it beside the tower, where nothing is above' : 'Needs open sky: nothing can be built above it';
      }
    }
    return null;
  }

  /**
   * The floor to build so every level in `need` has floor across its range [x0, x1): it fills any gap to
   * the floor already there, then builds whatever holds it up: floors underneath down to the ground,
   * or basement levels above up to B1. Nothing is refused; the price just goes up.
   */
  /**
   * `twinStart`: the Floor tool, the one way to start a twin tower: floor laid at least TWIN.GAP_MIN tiles
   * from a floor's existing floor (floor 1 up, once twin towers are open) leaves open air in between.
   * Otherwise open air is only kept where it continues the open air between twin towers lower down.
   */
  planFloors(need: Map<number, [number, number]>, twinStart = false): FloorPlan {
    const plan: FloorPlan = { add: new Map(), tiles: 0, cost: 0 };
    const want = new Map<number, Seg[]>();
    const ask = (l: number, a: number, b: number) => {
      if (b <= a) return;
      let cur = want.get(l);
      if (!cur) { cur = []; want.set(l, cur); }
      cur.push([a, b]);
    };
    for (const [l, [a, b]] of need) ask(l, Math.max(this.lot.x0, a), Math.min(this.lot.x1, b));
    const top = Math.max(0, ...want.keys()), bottom = Math.min(-1, ...want.keys());
    const twin = this.twinOpen();
    const wanted = (l: number, x: number) => !!want.get(l)?.some(([a, b]) => x >= a && x < b);
    // floor high enough over an outdoor room is held up over its open air instead of standing on floors below
    const over = (l: number, x: number): RoomKind | null => {
      if (l < 1) return null;
      for (let m = l - 1; m >= 0; m--) {
        const r = this.roomAt(m, x);
        if (r && needsSky(r.kind)) return l - 1 - m >= skyClearance(r.kind) ? r.kind : null;
        if (this.hasSlab(m, x) || wanted(m, x)) return null;
      }
      return null;
    };
    // open air between twin towers already there, by floor: a twin tower carries on up over it
    const gaps: [number, Seg][] = [];
    if (twin) for (const [l, s] of this.strips) if (s.gap) gaps.push([l, s.gap]);
    const visit = (l: number) => {
      const rs = want.get(l);
      if (!rs?.length) return;
      const before = segsOf(this.strips.get(l));
      let after: Seg[];
      if (!twin || l < 1) after = joinFloor([...before, ...rs]);
      else if (twinStart) after = joinFloor([...before, ...rs], TWIN.GAP_MIN);
      else {
        const near = gaps.filter(([gl]) => gl <= l).map(([, g]) => g);
        after = near.length ? joinFloor([...before, ...rs], TWIN.GAP_MIN, near) : joinFloor([...before, ...rs]);
      }
      const added = newTiles(before, after);
      if (!added.length) return;
      plan.add.set(l, stripOf(after));
      // what holds the new tiles up: the floor below (upper floors) or the level above (deeper basements),
      // or, over an outdoor room's open air, a structure of its own (priced per tile)
      const support = l > 0 ? l - 1 : l < -1 ? l + 1 : null;
      const held: [number, number, RoomKind][] = [];
      for (const [a, b] of added) {
        plan.tiles += b - a;
        let x = a;
        while (x < b) {
          const room = over(l, x);
          let e = x + 1;
          while (e < b && (over(l, e) === null) === (room === null)) e++;
          if (room) held.push([x, e, room]);
          else {
            plan.cost += (e - x) * (l < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST);
            if (support !== null) ask(support, x, e);
          }
          x = e;
        }
      }
      // priced once the floor this build adds beside it is known: towers on both sides carry it as a bridge
      for (const [x, e, room] of held) {
        const side = (i: number) => this.hasSlab(l - 1, i) || wanted(l - 1, i);
        const kind: SpanKind = side(x - 1) && side(e) ? 'bridge' : 'heavy';
        plan.span ??= { heavy: 0, bridge: 0, over: room };
        plan.span[kind] += e - x;
        plan.cost += (e - x) * (kind === 'bridge' ? CLEARANCE.BRIDGE_TILE : CLEARANCE.HEAVY_TILE);
      }
    };
    for (let l = top; l >= 0; l--) visit(l);
    for (let l = bottom; l <= -1; l++) visit(l);
    return plan;
  }

  /** Floor that would roof in an outdoor room (too close above it, data/clearance.ts): why it can't be built, or null. */
  skyBlock(plan: FloorPlan): string | null {
    const added = new Map<number, Seg[]>();
    for (const [l, r] of plan.add) added.set(l, newTiles(segsOf(this.strips.get(l)), segsOf(r)));
    for (const [l, segs] of added) {
      for (const [a, b] of segs) {
        for (let x = a; x < b; x++) {
          const k = this.roofedRoom(l, x);
          if (!k) continue;
          // floor built only to hold up a tile above it (past the outdoor room's edge, say): say that's what's in the way
          const holds = !!added.get(l + 1)?.some(([c, d]) => x >= c && x < d);
          if (!holds) return this.roofsIn(l, x);
          const need = skyClearance(k);
          return `Floors under it would roof in the ${ROOMS[k].name}${Number.isFinite(need) ? ` (it needs ${need} clear floors)` : ''}`;
        }
      }
    }
    return null;
  }

  /** The outdoor room that floor at (l, x) would be too close above, with only open air between, or null. */
  private roofedRoom(l: number, x: number): RoomKind | null {
    for (let m = l - 1; m >= 0; m--) {
      const r = this.roomAt(m, x);
      if (r && needsSky(r.kind)) return l - 1 - m >= skyClearance(r.kind) ? null : r.kind;
      if (this.hasSlab(m, x)) return null;
    }
    return null;
  }

  /** Would floor at (l, x) be too close above an outdoor room? Why, or null. */
  roofsIn(l: number, x: number): string | null {
    const k = this.roofedRoom(l, x);
    if (!k) return null;
    const need = skyClearance(k);
    return Number.isFinite(need) ? `The ${ROOMS[k].name} below needs open sky: ${need} empty floors above it` : `The ${ROOMS[k].name} below needs open sky`;
  }

  /** Is there floor anywhere above (level, x)? (Higher than the floor right above means floor held up over open air.) */
  floorOver(level: number, x: number): boolean {
    for (const l of this.strips.keys()) if (l > level && this.hasSlab(l, x)) return true;
    return false;
  }

  /**
   * Floor over open air on level l, tiles [a, b): resting on buildings on both sides (floor on the level
   * below just outside each end), or held from one side by a truss and columns.
   */
  spanKind(l: number, a: number, b: number): SpanKind {
    return this.hasSlab(l - 1, a - 1) && this.hasSlab(l - 1, b) ? 'bridge' : 'heavy';
  }

  /** The stretches of floor on level l held up over open air (not standing on the floor below), with how. */
  spans(l: number): { a: number; b: number; kind: SpanKind }[] {
    const out: { a: number; b: number; kind: SpanKind }[] = [];
    if (l < 1) return out;
    for (const [s0, s1] of segsOf(this.strips.get(l))) {
      let x = s0;
      while (x < s1) {
        const open = (i: number) => this.hasSlab(l, i) && !this.hasSlab(l - 1, i) && this.roomAt(l, i)?.kind !== 'skyBridge';
        if (!open(x)) { x++; continue; }
        let e = x + 1;
        while (e < s1 && open(e)) e++;
        out.push({ a: x, b: e, kind: this.spanKind(l, x, e) });
        x = e;
      }
    }
    return out;
  }

  private applyFloors(plan: FloorPlan) {
    for (const [l, r] of plan.add) this.setSlab(l, r);
  }

  private snapStrips(): Map<number, Strip> {
    return new Map([...this.strips].map(([l, s]) => [l, { ...s, gap: s.gap ? [s.gap[0], s.gap[1]] : undefined }]));
  }

  /**
   * Undo: put the floors back as they were before the last build, refunding the floor it added.
   * Only if nothing now stands on those tiles; otherwise the floor stays (and isn't refunded).
   */
  private restoreStrips(prev: Map<number, Strip>): number {
    const changes: [number, Strip | undefined, Strip][] = [];
    for (const [l, s] of this.strips) {
      const p = prev.get(l);
      if (!sameStrip(p, s)) changes.push([l, p, s]);
    }
    let refund = 0;
    for (const [l, p, s] of changes) {
      if (p && newTiles(segsOf(s), segsOf(p)).length) return 0; // had floor it doesn't have now
      const g = this.grid.get(l), tg = this.tgrid.get(l), ag = this.agrid.get(l);
      for (const [a, b] of newTiles(segsOf(p), segsOf(s))) {
        for (let x = a; x < b; x++) if (g?.get(x) || tg?.get(x) || ag?.get(x)) return 0;
        // floor held up over open air (data/clearance.ts) is refunded at the price it was built for
        const held = new Set<number>();
        for (const sp of this.spans(l)) for (let x = Math.max(a, sp.a); x < Math.min(b, sp.b); x++) { held.add(x); refund += sp.kind === 'bridge' ? CLEARANCE.BRIDGE_TILE : CLEARANCE.HEAVY_TILE; }
        for (let x = a; x < b; x++) if (!held.has(x)) refund += l < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST;
      }
    }
    for (const [l, p] of changes) {
      if (p) this.strips.set(l, { ...p });
      else { this.strips.delete(l); this.grid.delete(l); this.tgrid.delete(l); this.agrid.delete(l); }
    }
    this.funds += refund;
    return refund;
  }

  /** `ignoreId` lets a room being moved overlap its own old spot; `baseCost` replaces the build price (moving). */
  checkRoom(kind: RoomKind, level: number, x: number, opt: { ignoreId?: number; baseCost?: number } = {}): Check {
    const def = ROOMS[kind];
    const locked = progress.lockReason(this, kind);
    if (locked) return { ok: false, reason: locked, cost: 0 };
    const la = this.levelAllowed(level, def.floorRule === 'roof' || (def.floorRule === 'open' && level >= 1));
    if (la) return { ok: false, reason: la, cost: 0 };
    switch (def.floorRule) {
      case 'ground': if (level !== 0) return { ok: false, reason: 'Ground floor only', cost: 0 }; break;
      case 'skyLobby': if (level < 15 || level % 15 !== 0) return { ok: false, reason: 'Floors 15, 30, 45 … only', cost: 0 }; break;
      case 'upper': if (level < 1) return { ok: false, reason: 'Floor 1 and above', cost: 0 }; break;
      case 'basement': if (level >= 0) return { ok: false, reason: 'Basement only', cost: 0 }; break;
      case 'commercial': if (level === 0 && this.stars < 2) return { ok: false, reason: 'Ground floor shops unlock at ★2', cost: 0 }; break;
      case 'lobbyLevel': if (level !== 0 && (level < 15 || level % 15 !== 0)) return { ok: false, reason: 'Ground floor or a sky lobby floor (15, 30, 45 …)', cost: 0 }; break;
      case 'street': if (level > 0) return { ok: false, reason: 'Ground floor or a basement (the rubbish truck has to reach it)', cost: 0 }; break;
      case 'bridge': {
        const st = this.strips.get(level);
        for (let i = x; i < x + def.tiles; i++) {
          if (level < 1 || !inGap(st, i)) return { ok: false, reason: 'Sky Bridges go across the open air between twin towers', cost: 0 };
          const why = this.roofsIn(level, i);
          if (why) return { ok: false, reason: why, cost: 0 };
        }
        break;
      }
      case 'roof':
        if (level < 1) return { ok: false, reason: 'Floor 1 and above', cost: 0 };
        { const why = this.skyOver(kind, level, x); if (why) return { ok: false, reason: why, cost: 0 }; }
        break;
      case 'plaza':
        if (level !== 0) return { ok: false, reason: 'Street level only: the ground floor beside the tower', cost: 0 };
        { const why = this.skyOver(kind, level, x); if (why) return { ok: false, reason: why, cost: 0 }; }
        break;
      case 'open':
        if (level < 0) return { ok: false, reason: 'The street plaza or a roof: it needs open sky', cost: 0 };
        { const why = this.skyOver(kind, level, x); if (why) return { ok: false, reason: why, cost: 0 }; }
        break;
    }
    if (isTowerLink(kind) && this.towers.length < 2) return { ok: false, reason: 'Needs another tower on your site (Site → Add a tower)', cost: 0 };
    if (level === 0 && def.floorRule !== 'ground' && def.floorRule !== 'commercial' && def.floorRule !== 'lobbyLevel' && def.floorRule !== 'street' && def.floorRule !== 'plaza' && def.floorRule !== 'open') return { ok: false, reason: 'Ground floor is for lobbies', cost: 0 };
    const w = def.tiles;
    if (!this.onLot(x, x + w)) return { ok: false, reason: OUTSIDE, cost: 0 };
    const g = this.grid.get(level), tg = this.tgrid.get(level);
    for (let i = x; i < x + w; i++) {
      const id = g?.get(i);
      if (id && id !== opt.ignoreId) return { ok: false, reason: 'Space is taken', cost: 0 };
      if (tg?.get(i) && !isHall(kind)) return { ok: false, reason: 'Blocked by stairs or a lift', cost: 0 };
    }
    const fp = def.floorRule === 'bridge' ? NO_FLOORS() : this.planFloors(new Map([[level, [x, x + w]]]));
    const sky = this.skyBlock(fp);
    if (sky) return { ok: false, reason: sky, cost: 0 };
    const cost = (opt.baseCost ?? def.cost) + fp.cost;
    if (cost > this.funds) return { ok: false, reason: 'Not enough funds', cost, floorCost: fp.cost, floors: fp };
    return { ok: true, cost, floorCost: fp.cost, floors: fp };
  }

  /** Why this room can't be moved right now, or null if it can. */
  moveBlocker(r: Room): string | null {
    if (isHall(r.kind)) return 'Lobbies change size from their ends instead';
    const operated = isOperated(r.kind);
    if (r.occupants.length || (!operated && r.status !== 'vacant')) return 'Only empty rooms can be moved';
    if ((r.kind === 'janitor' || r.kind === 'linenRoom') && [...this.cleanerPids].some((pid) => this.persons.get(pid)?.roomId === r.id)) return `Wait until the ${r.kind === 'janitor' ? 'cleaners' : 'housekeepers'} have left`;
    if ((r.inside ?? 0) > 0 || (r.parked ?? 0) > 0) return 'Wait until everyone has left';
    if (r.kind === 'metro' && (this.trains.get(r.id)?.queue.length ?? 0) > 0) return 'Wait until the platform is empty';
    if (r.kind === 'dronePort' && ((this.pads.get(r.id)?.queue.length ?? 0) > 0 || this.pads.get(r.id)?.phase !== 'none')) return 'Wait until the air taxi has gone';
    return null;
  }
  moveCost(r: Room): number { return Math.round(ROOMS[r.kind].cost * BALANCE.MOVE_COST_SHARE); }
  checkMove(id: number, level: number, x: number): Check {
    const r = this.rooms.get(id);
    if (!r) return { ok: false, reason: 'That room is gone', cost: 0 };
    const b = this.moveBlocker(r);
    if (b) return { ok: false, reason: b, cost: 0 };
    if (level === r.level && x === r.x) return { ok: false, reason: 'Already here', cost: 0 };
    return this.checkRoom(r.kind, level, x, { ignoreId: id, baseCost: this.moveCost(r) });
  }

  /** Can this room be opened or closed for rent? Only rooms that take tenants. */
  canToggleOpen(r: Room): boolean { return !isOperated(r.kind); }

  /**
   * Resize a floor by dragging one end to tile `edge` (left: new x0, right: new x1).
   * Growing adds floor (or more lobby, if that end is lobby); shrinking trims empty end tiles for a refund.
   */
  checkResize(level: number, side: 'left' | 'right', edge: number): Check & { x0: number; x1: number; added: number; removed: number; hall?: RoomKind } {
    const s = this.strips.get(level);
    const none = { x0: 0, x1: 0, added: 0, removed: 0 };
    if (!s) return { ok: false, reason: 'No floor here', cost: 0, ...none };
    edge = Math.max(this.lot.x0, Math.min(this.lot.x1, Math.round(edge)));
    const x0 = side === 'left' ? edge : s.x0, x1 = side === 'right' ? edge : s.x1;
    const res = { x0, x1, added: 0, removed: 0 };
    if (x1 - x0 < 1) return { ok: false, reason: 'A floor needs at least one tile', cost: 0, ...res };
    if (x0 === s.x0 && x1 === s.x1) return { ok: false, reason: 'Drag the handle to resize', cost: 0, ...res };
    if (s.gap && (x0 >= s.gap[0] || x1 <= s.gap[1])) return { ok: false, reason: 'That would take away one of the twin towers on this floor', cost: 0, ...res };
    const tileCost = level < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST;
    // which hall (lobby) kind continues from the end being dragged, if any
    const endRoom = this.roomAt(level, side === 'left' ? s.x0 : s.x1 - 1);
    const hall = endRoom && isHall(endRoom.kind) ? endRoom.kind : undefined;
    let cost = 0, floors: FloorPlan | undefined;
    // growing
    const addFrom = side === 'left' ? x0 : s.x1, addTo = side === 'left' ? s.x0 : x1;
    if (addTo > addFrom) {
      const la = this.levelAllowed(level);
      if (la) return { ok: false, reason: la, cost: 0, ...res };
      const fp = floors = this.planFloors(new Map([[level, [addFrom, addTo]]]));
      const sky = this.skyBlock(fp);
      if (sky) return { ok: false, reason: sky, cost: 0, ...res };
      res.added = addTo - addFrom;
      cost += fp.cost + (hall ? ROOMS[hall].cost * res.added : 0);
      if (cost > this.funds) return { ok: false, reason: 'Not enough funds', cost, ...res, hall };
    }
    // shrinking
    const remFrom = side === 'left' ? s.x0 : x1, remTo = side === 'left' ? x0 : s.x1;
    if (remTo > remFrom) {
      const tg = this.tgrid.get(level), ag = this.agrid.get(level);
      for (let x = remFrom; x < remTo; x++) {
        const r = this.roomAt(level, x);
        if (r && !isHall(r.kind)) return { ok: false, reason: `${ROOMS[r.kind].name} is in the way`, cost: 0, ...res };
        if (tg?.get(x) || ag?.get(x)) return { ok: false, reason: 'Stairs, an escalator or a lift stand there', cost: 0, ...res };
        if (level >= 0 && this.hasSlab(level + 1, x)) return { ok: false, reason: 'The floor above rests on it', cost: 0, ...res };
        if (level >= 0 && this.floorOver(level, x)) return { ok: false, reason: 'The supports of a floor above stand on it', cost: 0, ...res };
        if (level < 0 && this.hasSlab(level - 1, x)) return { ok: false, reason: 'The basement below needs it', cost: 0, ...res };
        cost -= tileCost * BALANCE.DEMOLISH_REFUND;
        if (r) cost -= ROOMS[r.kind].cost * BALANCE.DEMOLISH_REFUND;
      }
      res.removed = remTo - remFrom;
    }
    return { ok: true, cost: Math.round(cost), ...res, hall, floors };
  }

  /** For paint tools: which tiles in [x0,x1] would be painted, and the cost. */
  checkPaint(kind: RoomKind, level: number, xa: number, xb: number): Check & { tiles: number[] } {
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    const first = this.checkRoom(kind, level, x0);
    const def = ROOMS[kind];
    const tiles: number[] = [];
    let cost = 0;
    let reason: string | undefined;
    // start from the side nearest the floor already there, so running out of money stops at the far end;
    // any gap and the floors underneath are built for you
    const s = this.strips.get(level);
    const order: number[] = [];
    for (let x = x0; x <= x1; x++) order.push(x);
    if (s && x1 < s.x0) order.reverse();
    let floorCost = 0, lo = Infinity, hi = -Infinity, floors: FloorPlan | undefined;
    for (const x of order) {
      if (!this.onLot(x, x + 1)) continue;
      if (this.roomAt(level, x)) continue;
      const base = this.checkRoom(kind, level, x);
      if (!base.ok && base.reason !== 'Not enough funds') { reason = base.reason; continue; }
      const fp = def.floorRule === 'bridge' ? NO_FLOORS() : this.planFloors(new Map([[level, [Math.min(lo, x), Math.max(hi, x) + 1]]]));
      const sky = this.skyBlock(fp);
      if (sky) { reason = sky; continue; }
      if (cost + def.cost + fp.cost - floorCost > this.funds) { reason = 'Not enough funds'; break; }
      cost += def.cost + fp.cost - floorCost;
      floorCost = fp.cost; floors = fp;
      lo = Math.min(lo, x); hi = Math.max(hi, x);
      tiles.push(x);
    }
    if (!tiles.length) return { ok: false, reason: reason ?? first.reason ?? 'Nothing to build', cost: 0, tiles };
    return { ok: true, cost, tiles, reason, floorCost, floors };
  }

  checkFloor(level: number, xa: number, xb: number): Check {
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb) + 1;
    const la = this.levelAllowed(level);
    if (la) return { ok: false, reason: la, cost: 0 };
    if (!this.onLot(x0, x1)) return { ok: false, reason: OUTSIDE, cost: 0 };
    const fp = this.planFloors(new Map([[level, [x0, x1]]]), true);
    if (!fp.add.has(level)) return { ok: false, reason: 'Floor already built', cost: 0 };
    const sky = this.skyBlock(fp);
    if (sky) return { ok: false, reason: sky, cost: 0 };
    // the part beyond this level's own new tiles is what holds it up
    const s = this.strips.get(level), own = fp.add.get(level)!;
    const ownCost = tilesOf(newTiles(segsOf(s), segsOf(own))) * (level < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST);
    if (fp.cost > this.funds) return { ok: false, reason: 'Not enough funds', cost: fp.cost, floorCost: fp.cost - ownCost };
    return { ok: true, cost: fp.cost, floorCost: fp.cost - ownCost, floors: fp };
  }

  transportCost(kind: TransportKind, bottom: number, top: number, cars: number): number {
    const d = TRANSPORT[kind];
    return d.cost + d.costPerFloor * (top - bottom + 1) * (d.isLift ? 1 : 0) + d.costPerCar * (cars - 1);
  }

  /** Cars a new lift starts with: one, or for a maglev a few cabins so the loop is useful from the start. */
  defaultCars(kind: TransportKind, bottom: number, top: number): number {
    return TRANSPORT[kind].sharedShafts ? Math.min(4, maglevMaxCars(top - bottom)) : 1;
  }

  /**
   * Can this transport go here, and for how much? A lift bank tries the front row of the shaft first,
   * then the rows behind (so a lift dropped on another goes in behind it); `keep` holds an existing
   * bank to its rows (changing cars, span or depth).
   */
  checkTransport(kind: TransportKind, x: number, bottom: number, top: number, cars?: number, ignoreId = 0, keep?: { z0: number; rows: number }): Check & Partial<TransportFit> {
    const def = TRANSPORT[kind];
    const locked = progress.lockReason(this, kind);
    if (locked) return { ok: false, reason: locked, cost: 0 };
    if (!def.isLift) top = bottom + 1;
    cars ??= this.defaultCars(kind, bottom, top);
    if (top <= bottom) return { ok: false, reason: 'Drag to span at least 2 floors', cost: 0 };
    if (top - bottom > def.maxSpan) return { ok: false, reason: `Max span ${def.maxSpan} floors — use a sky lobby`, cost: 0 };
    if (def.sharedShafts && cars > maglevMaxCars(top - bottom)) return { ok: false, reason: `A maglev this short fits ${maglevMaxCars(top - bottom)} cabins at most`, cost: 0 };
    const la = this.levelAllowed(top, true) ?? this.levelAllowed(bottom);
    if (la) return { ok: false, reason: la, cost: 0 };
    const cands: { z0: number; rows: number }[] = [];
    if (!sharesDepth(def)) cands.push({ z0: 0, rows: DEPTH.ROWS });
    else if (keep) cands.push({ z0: keep.z0, rows: Math.max(1, Math.min(keep.rows, cars, DEPTH.ROWS - keep.z0)) });
    else for (let z0 = 0; z0 < DEPTH.ROWS; z0++) for (let n = Math.min(cars, DEPTH.ROWS - z0); n >= 1; n--) cands.push({ z0, rows: n });
    let fit: TransportFit | null = null, why = '';
    for (const c of cands) {
      const fw = transportWidth(def, cars, c.rows);
      const reason = this.transportBlock(kind, x, fw, bottom, top, c.z0, c.rows, ignoreId);
      if (!reason) { fit = { z0: c.z0, rows: c.rows, w: fw }; break; }
      why ||= reason;
    }
    if (!fit) return { ok: false, reason: why, cost: 0 };
    const w = fit.w;
    let note: string | undefined;
    if (fit.z0 > 0 && !keep) {
      const front = this.transportsAt(bottom, x).find((e) => e.id !== ignoreId && TRANSPORT[e.kind].isLift && depth.firstRow(e) < fit.z0)
        ?? [...this.transports.values()].find((e) => e.id !== ignoreId && TRANSPORT[e.kind].isLift && depth.firstRow(e) < fit.z0 && x < e.x + e.w && e.x < x + w && bottom <= e.top && e.bottom <= top);
      note = `goes in behind the ${front ? TRANSPORT[front.kind].name : 'lift in front'} (${depth.rowName(fit.z0)} row)`;
    }
    if (def.isLift) {
      let stops = 0;
      for (let l = bottom; l <= top; l++) if (!def.expressOnly || this.isHubLevel(l)) stops++;
      if (stops < 2) return { ok: false, reason: 'Express lifts need 2+ lobby / sky-lobby / transit floors in range', cost: 0 };
    }
    const need = new Map<number, [number, number]>();
    for (let l = bottom; l <= top; l++) need.set(l, [x, x + w]);
    const floors = this.planFloors(need), floorCost = floors.cost;
    const sky = this.skyBlock(floors);
    if (sky) return { ok: false, reason: sky, cost: 0 };
    const cost = this.transportCost(kind, bottom, top, cars) + floorCost;
    if (cost > this.funds && !ignoreId) return { ok: false, reason: 'Not enough funds', cost, floorCost };
    return { ok: true, cost, floorCost, floors, ...fit, ...(note ? { note } : {}) };
  }

  /**
   * Why a transport can't stand on tiles [x, x + w) from `bottom` to `top` (another transport or a
   * room in the way), or null. Lifts only clash with lifts whose rows (`z0`, `rows`) overlap theirs;
   * escalators run in the front atrium, so rooms don't block them (but lifts and stairs do).
   */
  private transportBlock(kind: TransportKind, x: number, w: number, bottom: number, top: number, z0: number, rows: number, ignoreId: number): string | null {
    const def = TRANSPORT[kind];
    if (!this.onLot(x, x + w)) return OUTSIDE;
    const esc = kind === 'escalator';
    for (const e of this.transports.values()) {
      if (e.id === ignoreId || x >= e.x + e.w || e.x >= x + w) continue;
      const ed = TRANSPORT[e.kind];
      for (let l = bottom; l <= top; l++) {
        if (!(ed.isLift ? l >= e.bottom && l <= e.top : l === e.bottom || l === e.top)) continue;
        if (!def.isLift && !ed.isLift) {
          // stairs and escalators stack: a flight may start on the landing of the one below (or end where one starts)
          if (!((l === top && e.bottom === l) || (l === bottom && e.top === l && e.bottom !== l))) return 'Overlaps another transport';
        } else if (def.isLift && ed.isLift) {
          const mine = sharesDepth(def) ? [z0, rows] : [0, DEPTH.ROWS];
          if (depth.rowsOverlap(mine[0], mine[1], depth.firstRow(e), depth.rowsUsed(e))) return sharesDepth(def) && sharesDepth(ed) && depth.firstRow(e) + depth.rowsUsed(e) >= DEPTH.ROWS && depth.firstRow(e) === 0
            ? `The ${ed.name} there already fills the shaft, front to back`
            : `Overlaps the ${ed.name}`;
        } else return esc || e.kind === 'escalator' ? 'An escalator can\'t run in front of a lift' : 'Overlaps another transport';
      }
    }
    if (!esc) {
      for (let l = bottom; l <= top; l++) for (let i = x; i < x + w; i++) {
        const r = this.roomAt(l, i);
        if (r && !isHall(r.kind)) return `Blocked by ${ROOMS[r.kind].name} on ${levelName(l)}`;
      }
    }
    return null;
  }

  // ───────────────────────── construction actions ─────────────────────────
  /** Set a level's floor (changing the strip in place, so anything holding it sees the change). */
  private setSlab(level: number, to: Strip) {
    const s = this.strips.get(level);
    if (!s) this.strips.set(level, { x0: to.x0, x1: to.x1, ...(to.gap ? { gap: [to.gap[0], to.gap[1]] as [number, number] } : {}) });
    else {
      s.x0 = to.x0; s.x1 = to.x1;
      if (to.gap) s.gap = [to.gap[0], to.gap[1]]; else delete s.gap;
    }
    this.gridFor(level, this.grid); this.gridFor(level, this.tgrid); this.gridFor(level, this.agrid);
  }

  private spend(amount: number, category: string) {
    this.charge(amount, category);
  }
  /** Pay for something now, and book it in today's expenses. */
  charge(amount: number, category: string) {
    this.funds -= amount;
    this.ledger.expenses[category] = (this.ledger.expenses[category] ?? 0) + amount;
  }

  private createRoom(kind: RoomKind, level: number, x: number): Room {
    const def = ROOMS[kind];
    const fp = def.floorRule === 'bridge' ? NO_FLOORS() : this.planFloors(new Map([[level, [x, x + def.tiles]]]));
    this.applyFloors(fp);
    this.spend(def.cost + fp.cost, 'Construction');
    const operated = isOperated(kind);
    const room: Room = {
      id: this.nextId++, kind, level, x, w: def.tiles, tier: 1,
      status: operated ? 'occupied' : 'vacant', sat: 70, lowDays: 0, tripScore: 80, occupants: [],
      customersToday: 0, salesToday: 0, customersYesterday: 0, salesYesterday: 0, builtDay: dayOf(this.t),
      inside: 0, parked: 0,
    };
    if (!operated && !this.openOnBuild) room.closed = true;
    this.rooms.set(room.id, room);
    const g = this.gridFor(level, this.grid);
    for (let i = x; i < x + def.tiles; i++) g.set(i, room.id);
    if (kind === 'metro') this.trains.set(room.id, { phase: 'none', t: 0, queue: [] });
    if (kind === 'dronePort') this.pads.set(room.id, { phase: 'none', t: 0, queue: [], next: 0 });
    return room;
  }

  placeRoom(kind: RoomKind, level: number, x: number): Check {
    const c = this.checkRoom(kind, level, x);
    if (!c.ok) return c;
    const strips = this.snapStrips();
    const r = this.createRoom(kind, level, x);
    if (isTowerLink(kind)) r.link = this.nearestTower()?.towerId;
    this.lastUndo = { kind: 'room', ids: [r.id], cost: c.cost, t: Date.now(), strips };
    this.afterConstruction();
    progress.built(this, kind);
    return c;
  }

  /** The closest other tower on the site (a new Sky Link or Underground Concourse goes there). */
  nearestTower(): World | undefined {
    const me = siteplan.centre(this.place, this.lot);
    let best: World | undefined, bd = Infinity;
    for (const t of this.towers) {
      if (t === this) continue;
      const c = siteplan.centre(t.place, t.lot), d = Math.hypot(c.x - me.x, c.z - me.z);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  /** Point a Sky Link or Underground Concourse at another tower on the site. */
  setLink(roomId: number, tower: number): boolean {
    const r = this.rooms.get(roomId);
    if (!r || !isTowerLink(r.kind) || tower === this.towerId || !this.tower(tower)) return false;
    r.link = tower;
    this.stateVersion++;
    economy.refreshAmenities(this);
    this.emit('construct');
    return true;
  }

  paintRooms(kind: RoomKind, level: number, xa: number, xb: number): Check {
    const c = this.checkPaint(kind, level, xa, xb);
    if (!c.ok) return c;
    const ids: number[] = [];
    const strips = this.snapStrips();
    for (const x of c.tiles) ids.push(this.createRoom(kind, level, x).id);
    this.lastUndo = { kind: 'rooms', ids, cost: c.cost, t: Date.now(), strips };
    this.afterConstruction();
    progress.built(this, kind);
    return c;
  }

  buildFloor(level: number, xa: number, xb: number): Check {
    const c = this.checkFloor(level, xa, xb);
    if (!c.ok) return c;
    this.applyFloors(this.planFloors(new Map([[level, [Math.min(xa, xb), Math.max(xa, xb) + 1]]]), true));
    this.spend(c.cost, 'Construction');
    this.lastUndo = null;
    this.afterConstruction();
    return c;
  }

  placeTransport(kind: TransportKind, x: number, bottom: number, top: number, cars?: number): Check {
    const def = TRANSPORT[kind];
    if (!def.isLift) top = bottom + 1;
    cars ??= this.defaultCars(kind, bottom, top);
    const c = this.checkTransport(kind, x, bottom, top, cars);
    if (!c.ok) return c;
    const strips = this.snapStrips();
    const tr: Transport = {
      id: this.nextId++, kind, x, w: c.w ?? transportWidth(def, cars), bottom, top, cars,
      disabledStops: [], homeLevel: Math.max(bottom, Math.min(top, 0)), builtCost: c.cost - (c.floorCost ?? 0),
    };
    if (sharesDepth(def)) {
      const z0 = c.z0 ?? 0;
      // room to grow: the bank may stand as deep as the rows behind it are free (more cars stack there first)
      let rows = c.rows ?? 1;
      while (z0 + rows < DEPTH.ROWS && !this.transportBlock(kind, x, tr.w, bottom, top, z0, rows + 1, 0)) rows++;
      tr.rows = rows;
      if (z0) tr.z0 = z0;
      // a lift in front no longer grows backwards into this one's rows
      for (const e of this.transports.values()) {
        if (!sharesDepth(TRANSPORT[e.kind]) || depth.firstRow(e) >= z0 || x >= e.x + e.w || e.x >= x + tr.w || top < e.bottom || e.top < bottom) continue;
        e.rows = Math.max(depth.rowsUsed(e), Math.min(depth.depthSetting(e), z0 - depth.firstRow(e)));
      }
    }
    this.buildSpan(tr);
    this.transports.set(tr.id, tr);
    this.rebuildTransportGrid();
    this.spend(c.cost, 'Construction');
    this.lastUndo = { kind: 'transport', ids: [tr.id], cost: c.cost, t: Date.now(), strips };
    this.afterConstruction();
    progress.built(this, kind);
    return c;
  }

  /** Build any floor a lift shaft or flight of stairs still needs. */
  private buildSpan(tr: Transport) {
    const need = new Map<number, [number, number]>();
    for (let l = tr.bottom; l <= tr.top; l++) need.set(l, [tr.x, tr.x + tr.w]);
    this.applyFloors(this.planFloors(need));
  }

  /**
   * Redraw the transport map. A lift fills every level it spans. Stairs and escalators fill their
   * bottom level (where the flight is) and keep the landing above free of rooms; another flight
   * may start on that landing, so stairwells stack floor after floor.
   */
  rebuildTransportGrid() {
    for (const g of this.tgrid.values()) g.fill(0);
    for (const g of this.agrid.values()) g.fill(0);
    const landings: Transport[] = [];
    // back rows first, so where lifts stand one behind another the map (and a tap) finds the front one
    const list = [...this.transports.values()].sort((a, b) => depth.firstRow(b) - depth.firstRow(a));
    for (const tr of list) {
      const lift = TRANSPORT[tr.kind].isLift;
      const map = tr.kind === 'escalator' ? this.agrid : this.tgrid;
      for (let l = tr.bottom; l <= (lift ? tr.top : tr.bottom); l++) {
        const g = this.gridFor(l, map);
        for (let i = tr.x; i < tr.x + tr.w; i++) g.set(i, tr.id);
      }
      if (!lift) landings.push(tr);
    }
    for (const tr of landings) {
      const g = this.gridFor(tr.top, tr.kind === 'escalator' ? this.agrid : this.tgrid);
      for (let i = tr.x; i < tr.x + tr.w; i++) if (!g.get(i)) g.set(i, tr.id);
    }
  }

  /** Change the number of cars in a lift bank (widens / narrows the shaft). */
  setCars(trId: number, cars: number): Check {
    const tr = this.transports.get(trId);
    if (!tr) return { ok: false, reason: 'Gone', cost: 0 };
    const def = TRANSPORT[tr.kind];
    if (!def.isLift) return { ok: false, reason: 'Not a lift', cost: 0 };
    cars = Math.max(1, Math.min(def.maxCars, cars));
    if (cars === tr.cars) return { ok: true, cost: 0 };
    const keep = { z0: depth.firstRow(tr), rows: depth.depthSetting(tr) };
    if (cars > tr.cars) {
      const c = this.checkTransport(tr.kind, tr.x, tr.bottom, tr.top, cars, tr.id, keep);
      if (!c.ok) return c;
      const add = (def.costPerCar + (tr.decks === 2 ? DOUBLE_DECK.COST_PER_CAR : 0)) * (cars - tr.cars), floors = c.floorCost ?? 0;
      if (add + floors > this.funds) return { ok: false, reason: 'Not enough funds', cost: add + floors };
      this.spend(add + floors, 'Construction');
      tr.builtCost += add;
      tr.cars = cars; tr.w = transportWidth(def, cars, keep.rows);
      this.buildSpan(tr);
      this.rebuildTransportGrid();
      this.afterConstruction();
      return { ok: true, cost: add };
    }
    const per = def.costPerCar + (tr.decks === 2 ? DOUBLE_DECK.COST_PER_CAR : 0);
    const refund = per * (tr.cars - cars) * BALANCE.DEMOLISH_REFUND;
    this.funds += refund;
    tr.builtCost -= per * (tr.cars - cars);
    tr.cars = cars; tr.w = transportWidth(def, cars, keep.rows);
    this.rebuildTransportGrid();
    this.afterConstruction();
    return { ok: true, cost: -refund };
  }

  /** Change which floors a lift spans. Pays (or refunds half of) the per-floor cost difference. */
  setSpan(trId: number, bottom: number, top: number): Check {
    const tr = this.transports.get(trId);
    if (!tr) return { ok: false, reason: 'Gone', cost: 0 };
    const def = TRANSPORT[tr.kind];
    if (!def.isLift) return { ok: false, reason: 'Only lifts can change span', cost: 0 };
    if (top - bottom < 1) return { ok: false, reason: 'A lift needs at least 2 floors', cost: 0 };
    const c = this.checkTransport(tr.kind, tr.x, bottom, top, tr.cars, tr.id, { z0: depth.firstRow(tr), rows: depth.depthSetting(tr) });
    if (!c.ok) return c;
    const delta = def.costPerFloor * ((top - bottom) - (tr.top - tr.bottom));
    const floors = c.floorCost ?? 0;
    if (Math.max(0, delta) + floors > this.funds) return { ok: false, reason: 'Not enough funds', cost: Math.max(0, delta) + floors };
    if (delta > 0) this.spend(delta, 'Construction'); else this.funds += -delta * BALANCE.DEMOLISH_REFUND;
    if (floors) this.spend(floors, 'Construction');
    tr.builtCost += delta;
    tr.bottom = bottom; tr.top = top;
    this.buildSpan(tr);
    this.rebuildTransportGrid();
    tr.disabledStops = tr.disabledStops.filter((l) => l >= bottom && l <= top);
    if (tr.homeLevel < bottom || tr.homeLevel > top) tr.homeLevel = Math.max(bottom, Math.min(top, 0));
    this.afterConstruction();
    return { ok: true, cost: delta + floors, ...(floors ? { floorCost: floors } : {}) };
  }

  /**
   * Double-deck cars (data/transport.ts DOUBLE_DECK, from ★4): every car gets a second deck, so each
   * stop serves two floors. Converting costs COST_PER_CAR a car; going back to single cars refunds half.
   */
  setDecks(trId: number, decks: 1 | 2): Check {
    const tr = this.transports.get(trId);
    if (!tr) return { ok: false, reason: 'Gone', cost: 0 };
    if (!canDoubleDeck(tr.kind)) return { ok: false, reason: 'Only Lifts and Express Lifts can have double-deck cars', cost: 0 };
    if (decks === (tr.decks ?? 1)) return { ok: true, cost: 0 };
    const cost = DOUBLE_DECK.COST_PER_CAR * tr.cars;
    if (decks === 2) {
      if (!progress.has(this, 'doubleDeck')) return { ok: false, reason: `Double-deck cars open at ★${DOUBLE_DECK.STAR}`, cost: 0 };
      if (cost > this.funds) return { ok: false, reason: 'Not enough funds', cost };
      this.spend(cost, 'Construction');
      tr.builtCost += cost;
      tr.decks = 2;
    } else {
      this.funds += cost * BALANCE.DEMOLISH_REFUND;
      tr.builtCost -= cost;
      delete tr.decks;
    }
    this.afterConstruction();
    return { ok: true, cost: decks === 2 ? cost : -cost * BALANCE.DEMOLISH_REFUND };
  }

  /**
   * How deep a lift bank's cars stand, 1–3 rows (deeper is narrower: 6 cars 3 deep take 2 shafts).
   * Free, as the cars are only rearranged; any floor a wider bank needs is paid for.
   */
  setRows(trId: number, rows: number): Check {
    const tr = this.transports.get(trId);
    if (!tr) return { ok: false, reason: 'Gone', cost: 0 };
    const def = TRANSPORT[tr.kind];
    if (!sharesDepth(def)) return { ok: false, reason: 'Only lifts stand their cars one behind another', cost: 0 };
    const z0 = depth.firstRow(tr);
    rows = Math.max(1, Math.min(DEPTH.ROWS - z0, rows));
    if (rows === depth.depthSetting(tr)) return { ok: true, cost: 0 };
    const c = this.checkTransport(tr.kind, tr.x, tr.bottom, tr.top, tr.cars, tr.id, { z0, rows });
    if (!c.ok) return c;
    const floors = c.floorCost ?? 0;
    if (floors > this.funds) return { ok: false, reason: 'Not enough funds', cost: floors };
    if (floors) this.spend(floors, 'Construction');
    tr.rows = rows;
    tr.w = c.w ?? transportWidth(def, tr.cars, rows);
    this.buildSpan(tr);
    this.rebuildTransportGrid();
    this.afterConstruction();
    return { ok: true, cost: floors };
  }

  toggleStop(trId: number, level: number) {
    const tr = this.transports.get(trId);
    if (!tr) return;
    const i = tr.disabledStops.indexOf(level);
    if (i >= 0) tr.disabledStops.splice(i, 1); else tr.disabledStops.push(level);
    this.afterConstruction();
  }

  setHomeLevel(trId: number, level: number) {
    const tr = this.transports.get(trId);
    if (tr) { tr.homeLevel = level; this.banks.get(trId)?.setHome(level); }
  }

  setTier(roomId: number, tier: RentTier) {
    const r = this.rooms.get(roomId);
    if (r) { r.tier = tier; this.stateVersion++; this.emit('changed'); }
  }

  /** Put a room on the market or take it off (a leased room can't be closed). A business you run: open or shut it. */
  setRoomOpen(id: number, open: boolean): boolean {
    const r = this.rooms.get(id);
    if (!r || !this.canToggleOpen(r)) return false;
    if (!open && r.status !== 'vacant' && !business.isRun(r)) return false;
    if (open) delete r.closed; else r.closed = true;
    if (business.isRun(r)) { if (open) business.callStaffIn(this, r); else business.sendStaffHome(this, r); }
    this.stateVersion++;
    this.emit('changed');
    return true;
  }

  /** Move an empty room somewhere else. */
  moveRoom(id: number, level: number, x: number): Check {
    const c = this.checkMove(id, level, x);
    if (!c.ok) return c;
    const r = this.rooms.get(id)!;
    const from = { level: r.level, x: r.x };
    const strips = this.snapStrips();
    this.relocate(r, level, x);
    this.spend(c.cost, 'Construction');
    this.lastUndo = { kind: 'move', ids: [id], cost: c.cost, t: Date.now(), from, strips, floorCost: c.floorCost };
    this.afterConstruction();
    return c;
  }

  private relocate(r: Room, level: number, x: number) {
    const old = this.grid.get(r.level);
    if (old) for (let i = r.x; i < r.x + r.w; i++) if (old.get(i) === r.id) old.set(i, 0);
    this.applyFloors(this.planFloors(new Map([[level, [x, x + r.w]]])));
    const g = this.gridFor(level, this.grid);
    for (let i = x; i < x + r.w; i++) g.set(i, r.id);
    r.level = level; r.x = x;
  }

  /** Apply a floor resize (see checkResize). */
  resizeStrip(level: number, side: 'left' | 'right', edge: number): Check {
    const c = this.checkResize(level, side, edge);
    if (!c.ok) return c;
    const s = this.strips.get(level)!;
    const g = this.grid.get(level)!;
    // trim: remove lobby tiles on the trimmed part, then the floor itself
    const remFrom = side === 'left' ? s.x0 : c.x1, remTo = side === 'left' ? c.x0 : s.x1;
    for (let x = remFrom; x < remTo; x++) {
      const id = g.get(x);
      if (id) { this.rooms.delete(id); g.set(x, 0); }
    }
    const addFrom = side === 'left' ? c.x0 : s.x1, addTo = side === 'left' ? s.x0 : c.x1;
    if (addTo > addFrom) {
      const fp = this.planFloors(new Map([[level, [addFrom, addTo]]]));
      this.applyFloors(fp);
      this.spend(fp.cost, 'Construction');
    }
    s.x0 = c.x0; s.x1 = c.x1;
    if (addTo > addFrom) {
      if (c.hall) for (let x = addFrom; x < addTo; x++) this.createRoom(c.hall, level, x);
    }
    if (c.cost < 0) this.funds -= c.cost; // refund for trimmed tiles
    this.lastUndo = null;
    this.afterConstruction();
    return c;
  }

  demolishRoom(id: number, refund: number = BALANCE.DEMOLISH_REFUND): boolean {
    const r = this.rooms.get(id);
    if (!r) return false;
    const def = ROOMS[r.kind];
    if (isHall(r.kind)) {
      const g = this.tgrid.get(r.level);
      if (g?.get(r.x)) {
        const tr = this.transports.get(g.get(r.x));
        if (tr && r.level === 0 && tr.bottom === 0) { /* allowed: lifts can stand on bare floor */ }
      }
    }
    if (r.kind === 'frontDesk') hotels.deskGone(this, r);
    if (isFunctionRoom(r.kind)) functions.roomGone(this, r);
    people.evictRoom(this, r);
    for (const s of business.staffOf(this, id)) business.fire(this, s.id);
    for (const c of cleaning.cleanersOf(this, id)) cleaning.fireCleaner(this, c.id);
    const g = this.grid.get(r.level)!;
    for (let i = r.x; i < r.x + r.w; i++) g.set(i, 0);
    this.rooms.delete(id);
    this.trains.delete(id);
    this.pads.delete(id);
    this.funds += (def.cost + (r.upgradeCost ?? 0)) * refund;
    this.afterConstruction();
    return true;
  }

  demolishTransport(id: number, refund: number = BALANCE.DEMOLISH_REFUND): boolean {
    const tr = this.transports.get(id);
    if (!tr) return false;
    this.transports.delete(id);
    this.rebuildTransportGrid();
    this.funds += tr.builtCost * refund;
    this.afterConstruction();
    return true;
  }

  demolishAt(level: number, x: number): boolean {
    const tr = this.transportAt(level, x);
    if (tr) return this.demolishTransport(tr.id);
    const r = this.roomAt(level, x);
    if (r) return this.demolishRoom(r.id);
    return false;
  }

  undo(): boolean {
    const u = this.lastUndo;
    if (!u) return false;
    this.lastUndo = null;
    if (u.kind === 'move') {
      const r = this.rooms.get(u.ids[0]);
      if (!r || !u.from) return false;
      const g = this.grid.get(u.from.level);
      for (let i = u.from.x; i < u.from.x + r.w; i++) { const id = g?.get(i); if (id && id !== r.id) return false; }
      this.relocate(r, u.from.level, u.from.x);
      this.funds += u.cost - (u.floorCost ?? 0);
      if (u.strips) this.restoreStrips(u.strips);
      this.afterConstruction();
      return true;
    }
    if (u.kind === 'transport') this.demolishTransport(u.ids[0], 1);
    else for (const id of u.ids) this.demolishRoom(id, 1);
    if (u.strips && this.restoreStrips(u.strips)) this.afterConstruction();
    return true;
  }

  /** Rebuild everything derived from the layout. */
  /** After an upgrade goes in: refresh what it changes straight away (plant output, reach, crossings). */
  afterUpgrade(u: UpgradeDef) {
    if (u.output) { utilities.refresh(this); this.cargoHub = [...this.rooms.values()].some((r) => r.kind === 'cargoHub'); }
    if (u.reach) for (const t of this.towers) economy.refreshAmenities(t);
  }

  /** After a refurbish (sim/structure.ts): a plant room supplies its full share again. */
  afterRefurbish(r: Room) {
    if (isPlant(r.kind)) utilities.refresh(this);
    this.stateVersion++;
  }

  /** The event booked in a function room on a day, if any. */
  functionOnDay(roomId: number, day: number) { return functions.onDay(this, roomId, day); }

  afterConstruction() {
    this.version++;
    this.stateVersion++;
    // lift banks
    const keep = new Set<number>();
    for (const tr of this.transports.values()) {
      if (!TRANSPORT[tr.kind].isLift) continue;
      keep.add(tr.id);
      let b = this.banks.get(tr.id);
      if (!b) { b = TRANSPORT[tr.kind].sharedShafts ? new MaglevLoop(tr) : new LiftBank(tr); this.banks.set(tr.id, b); }
      b.sync(this);
    }
    for (const [id, b] of this.banks) if (!keep.has(id)) { b.dispose(this); this.banks.delete(id); }
    this.cargoHub = [...this.rooms.values()].some((r) => r.kind === 'cargoHub');
    this.graph.build(this);
    this.staffGraph.build(this, true);
    utilities.refresh(this);
    economy.refreshAccess(this);
    people.revalidateAgents(this);
    tutorial.update(this);
    // the site's other towers reach this one (across the lawn, or by a Sky Link or concourse): what's here counts for them (sim/units.ts)
    for (const t of this.towers) if (t !== this) economy.refreshAmenities(t);
    this.emit('construct');
  }

  /** Does this tower have a Sky Link or Underground Concourse to that one? */
  linksTo(other: World): boolean {
    for (const r of this.rooms.values()) if (isTowerLink(r.kind) && r.link === other.towerId) return true;
    return false;
  }

  /**
   * Add a tower to this site at `place` (site plan, data/site.ts): it buys the land, shares this
   * site's money, stars, level and season, and runs on the site's clock. Returns it, or why not.
   */
  addTower(place: Placement, name?: string): World | string {
    const site = this.site;
    const next = siteplan.nextTower(site);
    if (next.reason) return next.reason;
    const t = World.create(name || `Tower ${next.n}`);
    const blocked = siteplan.landBlocked(site, place, t.lot);
    if (blocked) return blocked;
    site.spend(next.cost, 'Land');
    site.attach(t, place, Math.max(0, ...site.towers.map((o) => o.towerId)) + 1);
    site.notify('good', `${t.name}: the land is yours. Paint its lobby to get started.`, { tower: t.towerId });
    site.emit('construct');
    return t;
  }

  /** Join a tower to this (first) tower's site: it takes on the site's clock and shared state. */
  private attach(t: World, place: Placement, id: number) {
    t.host = this;
    t.towerId = id;
    t.place = { ...place };
    t.t = this.t;
    t.lastHour = Math.floor(t.t / HOUR);
    t.nextTrainT = t.t;
    t.utilGrace = Math.max(t.utilGrace, this.utilGrace);
    t.structGrace = Math.max(t.structGrace, this.structGrace);
    if (!t.rooms.size) { t.reviews = reviews.freshState(t); t.incidents = incidents.freshState(t); t.waste = waste.freshState(t); }
    this.annex.push(t);
  }

  // ───────────────────────── simulation ─────────────────────────
  /** Advance the simulation by dt sim seconds (call with speed already applied). */
  advance(dt: number) {
    if (this.host) { this.host.advance(dt); return; }
    if (this.gameOver) return;
    let remaining = Math.min(dt, 2);
    while (remaining > 1e-6) {
      const step = Math.min(remaining, 0.1);
      // the site's towers run on one clock: the others step first, so this tower's midnight counts their day
      for (const a of this.annex) a.step(step);
      this.step(step);
      remaining -= step;
    }
  }

  private step(dt: number) {
    const prevDay = dayOf(this.t);
    this.t += dt;
    const day = dayOf(this.t);
    if (day !== prevDay) {
      economy.endOfDay(this, prevDay);
      seasons.newDay(this, day);
      people.planDay(this, day, this.t);
    }
    const hour = Math.floor(this.t / HOUR);
    if (hour !== this.lastHour) {
      if (this.lastHour >= 0) {
        economy.hourly(this); hotels.hourly(this); functions.hourly(this); reviews.hourly(this); emergencies.hourly(this); visitors.hourly(this); pets.hourly(this); guide.hourly(this);
        // event cards and the season's festival come to the site's first tower
        if (!this.host) { incidents.hourly(this); seasons.hourly(this); racing.hourly(this); }
      }
      this.lastHour = hour;
    }
    while (this.events.peekKey() <= this.t) {
      const ev = this.events.pop()!;
      people.handleEvent(this, ev);
    }
    people.spawnVisitors(this, dt);
    people.updateMetro(this, dt);
    people.updateDrones(this, dt);
    business.update(this, dt);
    cleaning.update(this, dt);
    waste.update(this, dt);
    security.update(this);
    liftService.update(this);
    hotels.update(this);
    emergencies.update(this, dt);
    for (const b of this.banks.values()) b.update(dt, this);
    people.updateAgents(this, dt);
    reviews.update(this);
    if (this.tutorial && !this.tutorial.closed && !this.tutorial.finished && this.t >= this.tutorialT) {
      this.tutorialT = this.t + TUTORIAL.CHECK_EVERY_S;
      tutorial.update(this);
    }
    // the grand opening's first-day visitors, one after another
    if (tutorial.crowdDue(this)) {
      const before = this.ledger.visitors;
      people.spawnVisitorNow(this);
      tutorial.crowdSent(this, this.ledger.visitors > before);
    }
  }

  income(category: string, amount: number) {
    this.ledger.income[category] = (this.ledger.income[category] ?? 0) + amount;
  }

  // ───────────────────────── saving ─────────────────────────
  toSave(): SaveData {
    const strips: number[][] = [];
    for (const [l, s] of this.strips) strips.push(s.gap ? [l, s.x0, s.x1, s.gap[0], s.gap[1]] : [l, s.x0, s.x1]);
    const rooms = [...this.rooms.values()].map((r) => {
      const { inside, noAccess, parked, serveTokens, ...rest } = r;
      void inside; void noAccess; void parked; void serveTokens;
      return { ...rest, occupants: [...r.occupants] };
    });
    const persons: Person[] = [];
    for (const p of this.persons.values()) {
      if (p.kind === 'visitor' || p.kind === 'attendee' || p.contract || p.callout !== undefined || p.kind === 'responder') continue;
      const { ag, stayUntil, pending, plan, fails, task, walking, ...rest } = p;
      void ag; void stayUntil; void pending; void plan; void fails; void task; void walking;
      persons.push(rest as Person);
    }
    return {
      v: SAVE_VERSION, name: this.name, t: this.t, funds: this.funds, stars: this.stars, reputation: this.reputation,
      rng: this.rng.state, nextId: this.nextId, bankruptDays: this.bankruptDays,
      strips, rooms: rooms as Room[], transports: this.transports.size ? [...this.transports.values()].map((t) => ({ ...t, disabledStops: [...t.disabledStops], ...(t.wear ? { wear: t.wear.map((v) => Math.round(v * 1e4) / 1e4) } : {}) })) : [],
      persons, staff: [...this.staff.values()].map((x) => ({ ...x })), cleaners: [...this.cleaners.values()].map((x) => ({ ...x })),
      contract: { ...this.contract }, hallDirt: [...this.hallDirt], stats: this.stats.slice(-60), ledger: this.ledger, savedAt: Date.now(),
      reviews: { ...this.reviews, history: this.reviews.history.slice() },
      incidents: JSON.parse(JSON.stringify(this.incidents)),
      loan: this.loan ? { ...this.loan } : null,
      hotel: { ...this.hotel }, hkContract: { ...this.hkContract },
      functions: { ...this.functions, bookings: this.functions.bookings.map((b) => ({ ...b })) },
      tutorial: this.tutorial ? { ...this.tutorial, done: [...this.tutorial.done] } : undefined,
      utilGrace: this.utilGrace,
      structGrace: this.structGrace,
      permits: this.permits,
      waste: waste.toSave(this.waste),
      progress: { xp: this.xp, level: this.level, legacyStars: this.legacyStars, built: [...this.builtKinds] },
      season: JSON.parse(JSON.stringify(this.season)),
      ...(this.lot.x0 !== 0 || this.lot.x1 !== BALANCE.LOT_TILES ? { lot: [this.lot.x0, this.lot.x1] as [number, number] } : {}),
      ...(this.lobby.style !== 'standard' || this.lobby.features.length ? { lobby: { style: this.lobby.style, features: this.lobby.features.slice() } } : {}),
      ...(pets.isDefault(this.pets) ? {} : { pets: pets.fromSave(this.pets) }),
      ...(parking.isDefault(this.parking) ? {} : { parking: parking.fromSave(this.parking) }),
      ...(guide.isDefault(this.guide) ? {} : { guide: guide.fromSave(this.guide) }),
      ...(this.host || racing.isDefault(this.racing) ? {} : { racing: racing.toSave(this.racing) }),
      ...(this.sandbox ? { sandbox: true } : {}),
      ...(this.annex.length ? { annex: this.annex.map((a) => ({ id: a.towerId, place: { ...a.place }, data: a.toSave() })) } : {}),
    };
  }

  static fromSave(d: SaveData): World {
    const w = new World();
    w.name = d.name; w.t = d.t; w.funds = d.funds; w.stars = d.stars; w.reputation = d.reputation;
    w.rng = new Rng(d.rng); w.nextId = d.nextId; w.bankruptDays = d.bankruptDays ?? 0;
    w.season = seasons.fromSave(w, d.season);
    if (d.lot) w.lot = { x0: d.lot[0], x1: d.lot[1] };
    w.lobby = lobby.fromSave(d.lobby);
    w.pets = pets.fromSave(d.pets);
    w.parking = parking.fromSave(d.parking);
    w.guide = guide.fromSave(d.guide);
    w.racing = racing.fromSave(d.racing);
    for (const [l, x0, x1, g0, g1] of d.strips) { w.strips.set(l, g0 !== undefined && g1 !== undefined ? { x0, x1, gap: [g0, g1] } : { x0, x1 }); w.gridFor(l, w.grid); w.gridFor(l, w.tgrid); w.gridFor(l, w.agrid); }
    for (const r of d.rooms) {
      const room: Room = { ...r, inside: 0, parked: 0 };
      if (room.status === 'occupied' && !room.tenant && isTenantRoom(room.kind)) room.tenant = units.guessTenant(room)?.id;
      w.rooms.set(room.id, room);
      const g = w.gridFor(room.level, w.grid);
      for (let i = room.x; i < room.x + room.w; i++) g.set(i, room.id);
      if (room.kind === 'metro') w.trains.set(room.id, { phase: 'none', t: 0, queue: [] });
      if (room.kind === 'dronePort') w.pads.set(room.id, { phase: 'none', t: 0, queue: [], next: 0 });
    }
    for (const t of d.transports) w.transports.set(t.id, t);
    w.repairShafts();
    w.rebuildTransportGrid();
    for (const p of d.persons) {
      if (p.pending === 'droneVisit') continue; // in the air when the game was saved: air taxi queues aren't kept
      w.persons.set(p.id, { ...p, where: p.where === 'moving' ? 'outside' : p.where });
    }
    for (const s of d.staff ?? []) if (w.rooms.has(s.roomId)) w.staff.set(s.id, { ...s });
    for (const c of d.cleaners ?? []) if (w.rooms.has(c.roomId)) w.cleaners.set(c.id, { ...c });
    if (d.contract) w.contract = { ...d.contract };
    for (const [l, v] of d.hallDirt ?? []) w.hallDirt.set(l, v);
    business.ensureStaffPeople(w);
    cleaning.ensureCleanerPeople(w);
    w.stats = d.stats ?? [];
    w.ledger = d.ledger ?? emptyLedger();
    w.reviews = d.reviews ? { ...d.reviews, history: d.reviews.history ?? [] } : reviews.freshState(w);
    w.incidents = d.incidents ? { ...incidents.freshState(w), ...d.incidents } : incidents.freshState(w);
    w.loan = d.loan ? { ...d.loan } : null;
    w.hotel = d.hotel ? { ...hotels.freshState(), ...d.hotel } : hotels.freshState();
    if (d.hkContract) w.hkContract = { ...d.hkContract };
    w.tutorial = d.tutorial ? { ...d.tutorial, done: [...d.tutorial.done] } : undefined;
    tutorial.migrate(w.tutorial);
    // towers from before utilities: a few days to build plant rooms before shortages bite
    w.utilGrace = d.utilGrace ?? d.t + UTILITIES.GRACE_DAYS * DAY;
    // towers from before structure: a few days to add Outrigger Trusses and a Wind Damper
    w.structGrace = d.structGrace ?? d.t + STRUCTURE.GRACE_DAYS * DAY;
    // towers from before planning permission keep every floor they have
    w.permits = d.permits ?? city.permitsFor(Math.max(0, ...w.strips.keys()) + 1);
    // towers from before rubbish: a few days to build a Bin Store
    w.waste = waste.fromSave(w, d.waste);
    w.functions = d.functions ? { ...functions.freshState(), ...d.functions, bookings: d.functions.bookings.map((b) => ({ ...b })) } : functions.freshState();
    if ((d.v ?? 1) < 2) w.migrateMoney();
    w.sandbox = !!d.sandbox;
    if (d.progress) {
      w.xp = d.progress.xp; w.level = d.progress.level; w.legacyStars = d.progress.legacyStars ?? 0;
      w.builtKinds = new Set(d.progress.built as Unlock[]);
    } else progress.migrate(w);
    // towers from before seasons: goals for the season they're in (from ★2)
    if (!d.season) seasons.setGoals(w);
    // shops and restaurants from before brands: their tenants get one
    brands.migrate(w);
    w.lastHour = Math.floor(w.t / HOUR);
    w.afterConstruction();
    w.resync();
    // the site's other towers (site plan)
    for (const a of d.annex ?? []) {
      const t = World.fromSave(a.data);
      w.attach(t, a.place, a.id);
      t.afterConstruction();
    }
    if (w.annex.length) w.afterConstruction();
    return w;
  }

  /**
   * Before the fix, extending a lift's span built no floor, so a shaft could reach floors that were
   * never built (rooms could even go over it there). Build that floor now, free.
   */
  private repairShafts() {
    for (const tr of this.transports.values()) {
      if (!TRANSPORT[tr.kind].isLift) continue;
      const need = new Map<number, [number, number]>();
      for (let l = tr.bottom; l <= tr.top; l++) {
        const segs = segsOf(this.strips.get(l));
        if (!segs.some(([a, b]) => a <= tr.x && tr.x + tr.w <= b)) need.set(l, [tr.x, tr.x + tr.w]);
      }
      if (need.size) this.applyFloors(this.planFloors(need));
    }
  }

  /** Version-1 saves used inflated prices: scale every amount down to real-world money. */
  private migrateMoney() {
    const k = OLD_MONEY_SCALE;
    this.funds /= k;
    const scale = (o: Record<string, number>) => { for (const key of Object.keys(o)) o[key] /= k; };
    for (const s of this.stats) { s.income /= k; s.expenses /= k; scale(s.breakdown); }
    scale(this.ledger.income); scale(this.ledger.expenses);
    for (const r of this.rooms.values()) { r.salesToday /= k; r.salesYesterday /= k; r.mode = 'lease'; }
    for (const t of this.transports.values()) t.builtCost = this.transportCost(t.kind, t.bottom, t.top, t.cars);
    this.notify('info', 'Prices are now real-world: rents, wages and build costs were rescaled, and your funds with them. You can now run your own shops and restaurants.');
  }

  /** Put everyone where their schedule says they should be, and plan the rest of today. */
  resync() {
    this.events.clear();
    this.active.clear();
    this.deskLines.clear();
    for (const r of this.rooms.values()) { r.inside = 0; r.parked = 0; }
    for (const p of this.persons.values()) {
      p.ag = undefined;
      people.placeBySchedule(this, p);
    }
    people.planDay(this, dayOf(this.t), this.t);
    this.nextTrainT = this.t;
    cleaning.resync(this);
    emergencies.resync(this);
    security.resync(this);
    liftService.resync(this);
    functions.resync(this);
  }

  /** Fresh tower. */
  static create(name: string, guided = false): World {
    const w = new World();
    w.name = name;
    w.sandbox = World.sandboxDefault;
    if (guided) w.tutorial = tutorial.freshState();
    w.waste = waste.freshState(w);
    w.lastHour = Math.floor(w.t / HOUR);
    w.nextTrainT = w.t;
    w.reviews = reviews.freshState(w);
    w.incidents = incidents.freshState(w);
    w.season = seasons.freshState(w);
    if (!guided) w.notify('info', 'Welcome! Start by painting a Lobby along the ground floor, then add offices above it with a lift or stairs.');
    return w;
  }

  // helpers used by UI
  tierIncome(r: Room) { return RENT_TIERS[r.tier].income; }
  /** Rent a leased unit pays per day at its rent level (0 if empty, or a business you run). */
  roomIncomePerDay(r: Room): number {
    if (r.status === 'vacant' || business.isRun(r) || !ROOMS[r.kind].rent || isHotelRoom(r.kind)) return 0;
    return economy.fairRent(this, r).total * this.tierIncome(r);
  }
  dayLength() { return DAY; }
}

export function levelName(l: number): string {
  if (l === 0) return 'Ground';
  return l < 0 ? `B${-l}` : `${l}F`;
}
