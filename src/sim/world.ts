import { BALANCE, MAX_FLOORS_BY_STAR, OLD_MONEY_SCALE, RENT_TIERS } from '../data/balance';
import { ROOMS, isHall, isOperated, isTenantRoom, type RoomKind } from '../data/rooms';
import { TRANSPORT, type TransportKind } from '../data/transport';
import { MinHeap } from './heap';
import type { Amenity } from '../data/tenants';
import { Rng } from './rng';
import { at, dayOf, DAY, HOUR } from './time';
import type { Cleaner, CleaningContract, CriticVisit, DayStats, IncidentState, Notice, Person, RentTier, ReviewState, Room, Staff, Strip, Transport } from './types';
import { RouteGraph } from './routing';
import { LiftBank } from './lifts';
import * as people from './people';
import * as economy from './economy';
import * as business from './business';
import * as cleaning from './cleaning';
import * as units from './units';
import * as reviews from './reviews';
import * as incidents from './incidents';
import * as emergencies from './emergencies';

export interface Check {
  ok: boolean;
  reason?: string;
  cost: number;
}

export interface SimEvent { pid: number; act: string }

export interface Ledger {
  income: Record<string, number>;
  expenses: Record<string, number>;
  visitors: number;
  visitorScore: number;
  visitorN: number;
  waitSum: number;
  waitN: number;
}

type Listener = (type: string, payload?: unknown) => void;

export const emptyLedger = (): Ledger => ({ income: {}, expenses: {}, visitors: 0, visitorScore: 0, visitorN: 0, waitSum: 0, waitN: 0 });

/** 2: real-world prices (old saves are scaled down), businesses you run, staff. */
export const SAVE_VERSION = 2;

export interface SaveData {
  v: number;
  name: string;
  t: number;
  funds: number;
  stars: number;
  reputation: number;
  rng: number;
  nextId: number;
  bankruptDays: number;
  strips: [number, number, number][];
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
}

export class World {
  name = 'New Tower';
  t = at(0, 7);
  funds: number = BALANCE.START_FUNDS;
  stars = 1;
  reputation: number = BALANCE.START_REPUTATION;
  rng = new Rng();
  nextId = 1;
  bankruptDays = 0;
  gameOver = false;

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
  /** Lobby and sky-lobby dirt, per floor. */
  hallDirt = new Map<number, number>();
  stats: DayStats[] = [];
  ledger: Ledger = emptyLedger();
  notices: Notice[] = [];
  /** Mystery shoppers: when the next one comes, the press buzz, and past articles. */
  reviews: ReviewState = { nextT: Infinity, reason: 'surprise', buzz: 0, history: [], nextId: 1 };
  /** Event cards and their lingering effects. */
  incidents: IncidentState = { nextT: Infinity, mods: [], followUps: [], recent: [], crisisT: Infinity, crises: [] };
  /** Emergency responders in the building (not saved). */
  crewPids = new Set<number>();

  // ── derived / runtime ──
  /** Room occupancy per level: tile → room id (0 = empty). */
  grid = new Map<number, Int32Array>();
  /** Transport occupancy per level: tile → transport id (0 = empty). */
  tgrid = new Map<number, Int32Array>();
  banks = new Map<number, LiftBank>();
  graph = new RouteGraph();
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
  /** Amenities per floor: route time (sim seconds) to the nearest of each kind. */
  amenity = new Map<number, Partial<Record<Amenity, number>>>();
  lastUndo: { kind: 'room' | 'rooms' | 'transport' | 'move'; ids: number[]; cost: number; t: number; from?: { level: number; x: number } } | null = null;
  /** Cleaners at work now, and which place each is cleaning (runtime). */
  cleanerPids = new Set<number>();
  cleanClaims = new Map<number, number>();
  /** Build-menu switch: do newly built rooms go on the market straight away? (Set by the game from player prefs.) */
  openOnBuild = true;
  /** The mystery shopper's visit in progress (runtime). */
  critic: CriticVisit | null = null;
  private listeners: Listener[] = [];
  private noticeId = 1;
  private lastHour = -1;

  // ───────────────────────── events ─────────────────────────
  on(fn: Listener) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  emit(type: string, payload?: unknown) { for (const l of this.listeners) l(type, payload); }

  notify(level: Notice['level'], text: string, extra: Partial<Notice> = {}) {
    const n: Notice = { id: this.noticeId++, t: this.t, level, text, ...extra };
    this.notices.unshift(n);
    if (this.notices.length > 60) this.notices.length = 60;
    this.emit('notice', n);
  }

  // ───────────────────────── queries ─────────────────────────
  get population(): number {
    let n = 0;
    for (const r of this.rooms.values()) if (isTenantRoom(r.kind)) n += r.occupants.length;
    return n;
  }
  get floorsAbove(): number {
    let top = -1;
    for (const l of this.strips.keys()) if (l > top) top = l;
    return top + 1;
  }
  get maxLevel(): number { return MAX_FLOORS_BY_STAR[this.stars] - 1; }

  roomAt(level: number, x: number): Room | undefined {
    const g = this.grid.get(level);
    const id = g && x >= 0 && x < g.length ? g[x] : 0;
    return id ? this.rooms.get(id) : undefined;
  }
  transportAt(level: number, x: number): Transport | undefined {
    const g = this.tgrid.get(level);
    const id = g && x >= 0 && x < g.length ? g[x] : 0;
    return id ? this.transports.get(id) : undefined;
  }
  hasSlab(level: number, x: number): boolean {
    const s = this.strips.get(level);
    return !!s && x >= s.x0 && x < s.x1;
  }
  /** Levels where express lifts stop: ground, sky lobbies, transit basements. */
  isHubLevel(level: number): boolean {
    if (level === 0) return true;
    const g = this.grid.get(level);
    if (!g) return false;
    for (let i = 0; i < g.length; i++) {
      const r = g[i] ? this.rooms.get(g[i]) : undefined;
      if (r && (r.kind === 'skyLobby' || r.kind === 'metro' || r.kind === 'carPark')) return true;
    }
    return false;
  }
  roomCenterX(r: Room): number { return (r.x + r.w / 2) * BALANCE.TILE_M; }

  private gridFor(level: number, map: Map<number, Int32Array>) {
    let g = map.get(level);
    if (!g) { g = new Int32Array(BALANCE.LOT_TILES); map.set(level, g); }
    return g;
  }

  // ───────────────────────── construction checks ─────────────────────────
  private levelAllowed(level: number): string | null {
    if (level > this.maxLevel) return `Max ${this.maxLevel + 1} floors at ★${this.stars}`;
    if (level < -BALANCE.MAX_BASEMENT) return `Deepest basement is B${BALANCE.MAX_BASEMENT}`;
    return null;
  }

  /** Cost & validity of adding slab tiles [x0,x1) on a level. */
  slabCheck(level: number, x0: number, x1: number): { ok: boolean; reason?: string; cost: number; newTiles: number } {
    if (x0 < 0 || x1 > BALANCE.LOT_TILES) return { ok: false, reason: 'Outside the lot', cost: 0, newTiles: 0 };
    const s = this.strips.get(level);
    if (s && (x1 < s.x0 || x0 > s.x1)) return { ok: false, reason: 'Floors must be continuous', cost: 0, newTiles: 0 };
    let newTiles = 0;
    for (let x = x0; x < x1; x++) {
      if (s && x >= s.x0 && x < s.x1) continue;
      newTiles++;
      if (level > 0 && !this.hasSlab(level - 1, x)) return { ok: false, reason: 'Needs a floor underneath', cost: 0, newTiles: 0 };
      if (level < -1 && !this.hasSlab(level + 1, x)) return { ok: false, reason: 'Dig from the level above first', cost: 0, newTiles: 0 };
    }
    const cost = newTiles * (level < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST);
    return { ok: true, cost, newTiles };
  }

  /** `ignoreId` lets a room being moved overlap its own old spot; `baseCost` replaces the build price (moving). */
  checkRoom(kind: RoomKind, level: number, x: number, opt: { ignoreId?: number; baseCost?: number } = {}): Check {
    const def = ROOMS[kind];
    if (def.unlockStar > this.stars) return { ok: false, reason: `Unlocks at ★${def.unlockStar}`, cost: 0 };
    const la = this.levelAllowed(level);
    if (la) return { ok: false, reason: la, cost: 0 };
    switch (def.floorRule) {
      case 'ground': if (level !== 0) return { ok: false, reason: 'Ground floor only', cost: 0 }; break;
      case 'skyLobby': if (level < 15 || level % 15 !== 0) return { ok: false, reason: 'Floors 15, 30, 45 … only', cost: 0 }; break;
      case 'upper': if (level < 1) return { ok: false, reason: 'Floor 1 and above', cost: 0 }; break;
      case 'basement': if (level >= 0) return { ok: false, reason: 'Basement only', cost: 0 }; break;
      case 'commercial': if (level === 0 && this.stars < 2) return { ok: false, reason: 'Ground floor shops unlock at ★2', cost: 0 }; break;
    }
    if (level === 0 && def.floorRule !== 'ground' && def.floorRule !== 'commercial') return { ok: false, reason: 'Ground floor is for lobbies', cost: 0 };
    const w = def.tiles;
    if (x < 0 || x + w > BALANCE.LOT_TILES) return { ok: false, reason: 'Outside the lot', cost: 0 };
    const g = this.grid.get(level), tg = this.tgrid.get(level);
    for (let i = x; i < x + w; i++) {
      if (g && g[i] && g[i] !== opt.ignoreId) return { ok: false, reason: 'Space is taken', cost: 0 };
      if (tg && tg[i] && !isHall(kind)) return { ok: false, reason: 'Blocked by stairs or a lift', cost: 0 };
    }
    const sc = this.slabCheck(level, x, x + w);
    if (!sc.ok) return { ok: false, reason: sc.reason, cost: 0 };
    const cost = (opt.baseCost ?? def.cost) + sc.cost;
    if (cost > this.funds) return { ok: false, reason: 'Not enough funds', cost };
    return { ok: true, cost };
  }

  /** Why this room can't be moved right now, or null if it can. */
  moveBlocker(r: Room): string | null {
    if (isHall(r.kind)) return 'Lobbies change size from their ends instead';
    const operated = isOperated(r.kind);
    if (r.occupants.length || (!operated && r.status !== 'vacant')) return 'Only empty rooms can be moved';
    if (r.kind === 'janitor' && [...this.cleanerPids].some((pid) => this.persons.get(pid)?.roomId === r.id)) return 'Wait until the cleaners have left';
    if ((r.inside ?? 0) > 0 || (r.parked ?? 0) > 0) return 'Wait until everyone has left';
    if (r.kind === 'metro' && (this.trains.get(r.id)?.queue.length ?? 0) > 0) return 'Wait until the platform is empty';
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
    edge = Math.max(0, Math.min(BALANCE.LOT_TILES, Math.round(edge)));
    const x0 = side === 'left' ? edge : s.x0, x1 = side === 'right' ? edge : s.x1;
    const res = { x0, x1, added: 0, removed: 0 };
    if (x1 - x0 < 1) return { ok: false, reason: 'A floor needs at least one tile', cost: 0, ...res };
    if (x0 === s.x0 && x1 === s.x1) return { ok: false, reason: 'Drag the handle to resize', cost: 0, ...res };
    const tileCost = level < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST;
    // which hall (lobby) kind continues from the end being dragged, if any
    const endRoom = this.roomAt(level, side === 'left' ? s.x0 : s.x1 - 1);
    const hall = endRoom && isHall(endRoom.kind) ? endRoom.kind : undefined;
    let cost = 0;
    // growing
    const addFrom = side === 'left' ? x0 : s.x1, addTo = side === 'left' ? s.x0 : x1;
    if (addTo > addFrom) {
      const la = this.levelAllowed(level);
      if (la) return { ok: false, reason: la, cost: 0, ...res };
      const sc = this.slabCheck(level, addFrom, addTo);
      if (!sc.ok) return { ok: false, reason: sc.reason, cost: 0, ...res };
      res.added = addTo - addFrom;
      cost += sc.cost + (hall ? ROOMS[hall].cost * res.added : 0);
      if (cost > this.funds) return { ok: false, reason: 'Not enough funds', cost, ...res, hall };
    }
    // shrinking
    const remFrom = side === 'left' ? s.x0 : x1, remTo = side === 'left' ? x0 : s.x1;
    if (remTo > remFrom) {
      const tg = this.tgrid.get(level);
      for (let x = remFrom; x < remTo; x++) {
        const r = this.roomAt(level, x);
        if (r && !isHall(r.kind)) return { ok: false, reason: `${ROOMS[r.kind].name} is in the way`, cost: 0, ...res };
        if (tg && tg[x]) return { ok: false, reason: 'Stairs or a lift stand there', cost: 0, ...res };
        if (level >= 0 && this.hasSlab(level + 1, x)) return { ok: false, reason: 'The floor above rests on it', cost: 0, ...res };
        if (level < 0 && this.hasSlab(level - 1, x)) return { ok: false, reason: 'The basement below needs it', cost: 0, ...res };
        cost -= tileCost * BALANCE.DEMOLISH_REFUND;
        if (r) cost -= ROOMS[r.kind].cost * BALANCE.DEMOLISH_REFUND;
      }
      res.removed = remTo - remFrom;
    }
    return { ok: true, cost: Math.round(cost), ...res, hall };
  }

  /** For paint tools: which tiles in [x0,x1] would be painted, and the cost. */
  checkPaint(kind: RoomKind, level: number, xa: number, xb: number): Check & { tiles: number[] } {
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    const first = this.checkRoom(kind, level, x0);
    const def = ROOMS[kind];
    const tiles: number[] = [];
    let cost = 0;
    let reason: string | undefined;
    // build from the side touching the existing strip so continuity holds
    const s = this.strips.get(level);
    const order: number[] = [];
    for (let x = x0; x <= x1; x++) order.push(x);
    if (s && x0 >= s.x1) { /* left to right ok */ } else if (s && x1 < s.x0) order.reverse();
    const sim = s ? { x0: s.x0, x1: s.x1 } : null;
    for (const x of order) {
      if (x < 0 || x >= BALANCE.LOT_TILES) continue;
      if (this.roomAt(level, x)) continue;
      const base = this.checkRoom(kind, level, x);
      if (!base.ok && base.reason !== 'Floors must be continuous' && base.reason !== 'Not enough funds') { reason = base.reason; continue; }
      if (sim && (x < sim.x0 - 1 || x > sim.x1)) { reason = 'Floors must be continuous'; continue; }
      const slab = sim && x >= sim.x0 && x < sim.x1 ? 0 : level < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST;
      if (cost + def.cost + slab > this.funds) { reason = 'Not enough funds'; break; }
      cost += def.cost + slab;
      tiles.push(x);
      if (sim) { sim.x0 = Math.min(sim.x0, x); sim.x1 = Math.max(sim.x1, x + 1); }
    }
    if (!tiles.length) return { ok: false, reason: reason ?? first.reason ?? 'Nothing to build', cost: 0, tiles };
    return { ok: true, cost, tiles, reason };
  }

  checkFloor(level: number, xa: number, xb: number): Check {
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb) + 1;
    const la = this.levelAllowed(level);
    if (la) return { ok: false, reason: la, cost: 0 };
    const sc = this.slabCheck(level, x0, x1);
    if (!sc.ok) return { ok: false, reason: sc.reason, cost: 0 };
    if (sc.newTiles === 0) return { ok: false, reason: 'Floor already built', cost: 0 };
    if (sc.cost > this.funds) return { ok: false, reason: 'Not enough funds', cost: sc.cost };
    return { ok: true, cost: sc.cost };
  }

  transportCost(kind: TransportKind, bottom: number, top: number, cars: number): number {
    const d = TRANSPORT[kind];
    return d.cost + d.costPerFloor * (top - bottom + 1) * (d.isLift ? 1 : 0) + d.costPerCar * (cars - 1);
  }

  checkTransport(kind: TransportKind, x: number, bottom: number, top: number, cars = 1, ignoreId = 0): Check {
    const def = TRANSPORT[kind];
    if (def.unlockStar > this.stars) return { ok: false, reason: `Unlocks at ★${def.unlockStar}`, cost: 0 };
    if (!def.isLift) top = bottom + 1;
    if (top <= bottom) return { ok: false, reason: 'Drag to span at least 2 floors', cost: 0 };
    if (top - bottom > def.maxSpan) return { ok: false, reason: `Max span ${def.maxSpan} floors — use a sky lobby`, cost: 0 };
    const la = this.levelAllowed(top) ?? this.levelAllowed(bottom);
    if (la) return { ok: false, reason: la, cost: 0 };
    const w = def.isLift ? def.tiles * cars : def.tiles;
    if (x < 0 || x + w > BALANCE.LOT_TILES) return { ok: false, reason: 'Outside the lot', cost: 0 };
    for (let l = bottom; l <= top; l++) {
      for (let i = x; i < x + w; i++) {
        if (!this.hasSlab(l, i)) return { ok: false, reason: `Needs floor on every level (${levelName(l)})`, cost: 0 };
        const tid = this.tgrid.get(l)?.[i];
        if (tid && tid !== ignoreId) {
          // stairs and escalators stack: a flight may start on the landing of the one below (or end where one starts)
          const e = this.transports.get(tid);
          const stacks = !!e && !def.isLift && !TRANSPORT[e.kind].isLift && ((l === top && e.bottom === l) || (l === bottom && e.top === l && e.bottom !== l));
          if (!stacks) return { ok: false, reason: 'Overlaps another transport', cost: 0 };
        }
        const r = this.roomAt(l, i);
        if (r && !isHall(r.kind)) return { ok: false, reason: `Blocked by ${ROOMS[r.kind].name} on ${levelName(l)}`, cost: 0 };
      }
    }
    if (def.isLift) {
      let stops = 0;
      for (let l = bottom; l <= top; l++) if (!def.expressOnly || this.isHubLevel(l)) stops++;
      if (stops < 2) return { ok: false, reason: 'Express lifts need 2+ lobby / sky-lobby / transit floors in range', cost: 0 };
    }
    const cost = this.transportCost(kind, bottom, top, cars);
    if (cost > this.funds && !ignoreId) return { ok: false, reason: 'Not enough funds', cost };
    return { ok: true, cost };
  }

  // ───────────────────────── construction actions ─────────────────────────
  private addSlab(level: number, x0: number, x1: number) {
    const s = this.strips.get(level);
    if (!s) this.strips.set(level, { x0, x1 });
    else { s.x0 = Math.min(s.x0, x0); s.x1 = Math.max(s.x1, x1); }
    this.gridFor(level, this.grid); this.gridFor(level, this.tgrid);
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
    const sc = this.slabCheck(level, x, x + def.tiles);
    this.addSlab(level, x, x + def.tiles);
    this.spend(def.cost + sc.cost, 'Construction');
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
    for (let i = x; i < x + def.tiles; i++) g[i] = room.id;
    if (kind === 'metro') this.trains.set(room.id, { phase: 'none', t: 0, queue: [] });
    return room;
  }

  placeRoom(kind: RoomKind, level: number, x: number): Check {
    const c = this.checkRoom(kind, level, x);
    if (!c.ok) return c;
    const r = this.createRoom(kind, level, x);
    this.lastUndo = { kind: 'room', ids: [r.id], cost: c.cost, t: Date.now() };
    this.afterConstruction();
    return c;
  }

  paintRooms(kind: RoomKind, level: number, xa: number, xb: number): Check {
    const c = this.checkPaint(kind, level, xa, xb);
    if (!c.ok) return c;
    const ids: number[] = [];
    for (const x of c.tiles) ids.push(this.createRoom(kind, level, x).id);
    this.lastUndo = { kind: 'rooms', ids, cost: c.cost, t: Date.now() };
    this.afterConstruction();
    return c;
  }

  buildFloor(level: number, xa: number, xb: number): Check {
    const c = this.checkFloor(level, xa, xb);
    if (!c.ok) return c;
    this.addSlab(level, Math.min(xa, xb), Math.max(xa, xb) + 1);
    this.spend(c.cost, 'Construction');
    this.lastUndo = null;
    this.afterConstruction();
    return c;
  }

  placeTransport(kind: TransportKind, x: number, bottom: number, top: number, cars = 1): Check {
    const def = TRANSPORT[kind];
    if (!def.isLift) top = bottom + 1;
    const c = this.checkTransport(kind, x, bottom, top, cars);
    if (!c.ok) return c;
    const tr: Transport = {
      id: this.nextId++, kind, x, w: def.isLift ? def.tiles * cars : def.tiles, bottom, top, cars,
      disabledStops: [], homeLevel: Math.max(bottom, Math.min(top, 0)), builtCost: c.cost,
    };
    this.transports.set(tr.id, tr);
    this.rebuildTransportGrid();
    this.spend(c.cost, 'Construction');
    this.lastUndo = { kind: 'transport', ids: [tr.id], cost: c.cost, t: Date.now() };
    this.afterConstruction();
    return c;
  }

  /**
   * Redraw the transport map. A lift fills every level it spans. Stairs and escalators fill their
   * bottom level (where the flight is) and keep the landing above free of rooms; another flight
   * may start on that landing, so stairwells stack floor after floor.
   */
  rebuildTransportGrid() {
    for (const g of this.tgrid.values()) g.fill(0);
    const landings: Transport[] = [];
    for (const tr of this.transports.values()) {
      const lift = TRANSPORT[tr.kind].isLift;
      for (let l = tr.bottom; l <= (lift ? tr.top : tr.bottom); l++) {
        const g = this.gridFor(l, this.tgrid);
        for (let i = tr.x; i < tr.x + tr.w; i++) g[i] = tr.id;
      }
      if (!lift) landings.push(tr);
    }
    for (const tr of landings) {
      const g = this.gridFor(tr.top, this.tgrid);
      for (let i = tr.x; i < tr.x + tr.w; i++) if (!g[i]) g[i] = tr.id;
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
    if (cars > tr.cars) {
      const c = this.checkTransport(tr.kind, tr.x, tr.bottom, tr.top, cars, tr.id);
      if (!c.ok) return c;
      const add = def.costPerCar * (cars - tr.cars);
      if (add > this.funds) return { ok: false, reason: 'Not enough funds', cost: add };
      this.spend(add, 'Construction');
      tr.builtCost += add;
      tr.cars = cars; tr.w = def.tiles * cars;
      this.rebuildTransportGrid();
      this.afterConstruction();
      return { ok: true, cost: add };
    }
    const refund = def.costPerCar * (tr.cars - cars) * BALANCE.DEMOLISH_REFUND;
    this.funds += refund;
    tr.builtCost -= def.costPerCar * (tr.cars - cars);
    tr.cars = cars; tr.w = def.tiles * cars;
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
    const c = this.checkTransport(tr.kind, tr.x, bottom, top, tr.cars, tr.id);
    if (!c.ok) return c;
    const delta = def.costPerFloor * ((top - bottom) - (tr.top - tr.bottom));
    if (delta > this.funds) return { ok: false, reason: 'Not enough funds', cost: delta };
    if (delta > 0) this.spend(delta, 'Construction'); else this.funds += -delta * BALANCE.DEMOLISH_REFUND;
    tr.builtCost += delta;
    tr.bottom = bottom; tr.top = top;
    this.rebuildTransportGrid();
    tr.disabledStops = tr.disabledStops.filter((l) => l >= bottom && l <= top);
    if (tr.homeLevel < bottom || tr.homeLevel > top) tr.homeLevel = Math.max(bottom, Math.min(top, 0));
    this.afterConstruction();
    return { ok: true, cost: delta };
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
    this.relocate(r, level, x);
    this.spend(c.cost, 'Construction');
    this.lastUndo = { kind: 'move', ids: [id], cost: c.cost, t: Date.now(), from };
    this.afterConstruction();
    return c;
  }

  private relocate(r: Room, level: number, x: number) {
    const old = this.grid.get(r.level);
    if (old) for (let i = r.x; i < r.x + r.w; i++) if (old[i] === r.id) old[i] = 0;
    this.addSlab(level, x, x + r.w);
    const g = this.gridFor(level, this.grid);
    for (let i = x; i < x + r.w; i++) g[i] = r.id;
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
      const id = g[x];
      if (id) { this.rooms.delete(id); g[x] = 0; }
    }
    const addFrom = side === 'left' ? c.x0 : s.x1, addTo = side === 'left' ? s.x0 : c.x1;
    let slabCost = 0;
    if (addTo > addFrom) slabCost = this.slabCheck(level, addFrom, addTo).cost;
    s.x0 = c.x0; s.x1 = c.x1;
    if (addTo > addFrom) {
      this.spend(slabCost, 'Construction');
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
      if (g && g[r.x]) {
        const tr = this.transports.get(g[r.x]);
        if (tr && r.level === 0 && tr.bottom === 0) { /* allowed: lifts can stand on bare floor */ }
      }
    }
    people.evictRoom(this, r);
    for (const s of business.staffOf(this, id)) business.fire(this, s.id);
    for (const c of cleaning.cleanersOf(this, id)) cleaning.fireCleaner(this, c.id);
    const g = this.grid.get(r.level)!;
    for (let i = r.x; i < r.x + r.w; i++) g[i] = 0;
    this.rooms.delete(id);
    this.trains.delete(id);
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
      for (let i = u.from.x; i < u.from.x + r.w; i++) if (g && g[i] && g[i] !== r.id) return false;
      this.relocate(r, u.from.level, u.from.x);
      this.funds += u.cost;
      this.afterConstruction();
      return true;
    }
    if (u.kind === 'transport') this.demolishTransport(u.ids[0], 1);
    else for (const id of u.ids) this.demolishRoom(id, 1);
    return true;
  }

  /** Rebuild everything derived from the layout. */
  afterConstruction() {
    this.version++;
    this.stateVersion++;
    // lift banks
    const keep = new Set<number>();
    for (const tr of this.transports.values()) {
      if (!TRANSPORT[tr.kind].isLift) continue;
      keep.add(tr.id);
      let b = this.banks.get(tr.id);
      if (!b) { b = new LiftBank(tr); this.banks.set(tr.id, b); }
      b.sync(this);
    }
    for (const [id, b] of this.banks) if (!keep.has(id)) { b.dispose(this); this.banks.delete(id); }
    this.graph.build(this);
    economy.refreshAccess(this);
    people.revalidateAgents(this);
    this.emit('construct');
  }

  // ───────────────────────── simulation ─────────────────────────
  /** Advance the simulation by dt sim seconds (call with speed already applied). */
  advance(dt: number) {
    if (this.gameOver) return;
    let remaining = Math.min(dt, 2);
    while (remaining > 1e-6) {
      const step = Math.min(remaining, 0.1);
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
      people.planDay(this, day, this.t);
    }
    const hour = Math.floor(this.t / HOUR);
    if (hour !== this.lastHour) {
      if (this.lastHour >= 0) { economy.hourly(this); reviews.hourly(this); incidents.hourly(this); emergencies.hourly(this); }
      this.lastHour = hour;
    }
    while (this.events.peekKey() <= this.t) {
      const ev = this.events.pop()!;
      people.handleEvent(this, ev);
    }
    people.spawnVisitors(this, dt);
    people.updateMetro(this, dt);
    business.update(this, dt);
    cleaning.update(this, dt);
    emergencies.update(this, dt);
    for (const b of this.banks.values()) b.update(dt, this);
    people.updateAgents(this, dt);
    reviews.update(this);
  }

  income(category: string, amount: number) {
    this.ledger.income[category] = (this.ledger.income[category] ?? 0) + amount;
  }

  // ───────────────────────── saving ─────────────────────────
  toSave(): SaveData {
    const strips: [number, number, number][] = [];
    for (const [l, s] of this.strips) strips.push([l, s.x0, s.x1]);
    const rooms = [...this.rooms.values()].map((r) => {
      const { inside, noAccess, parked, serveTokens, ...rest } = r;
      void inside; void noAccess; void parked; void serveTokens;
      return { ...rest, occupants: [...r.occupants] };
    });
    const persons: Person[] = [];
    for (const p of this.persons.values()) {
      if (p.kind === 'visitor' || p.contract || p.kind === 'responder') continue;
      const { ag, stayUntil, pending, plan, fails, task, ...rest } = p;
      void ag; void stayUntil; void pending; void plan; void fails; void task;
      persons.push(rest as Person);
    }
    return {
      v: SAVE_VERSION, name: this.name, t: this.t, funds: this.funds, stars: this.stars, reputation: this.reputation,
      rng: this.rng.state, nextId: this.nextId, bankruptDays: this.bankruptDays,
      strips, rooms: rooms as Room[], transports: this.transports.size ? [...this.transports.values()].map((t) => ({ ...t, disabledStops: [...t.disabledStops] })) : [],
      persons, staff: [...this.staff.values()].map((x) => ({ ...x })), cleaners: [...this.cleaners.values()].map((x) => ({ ...x })),
      contract: { ...this.contract }, hallDirt: [...this.hallDirt], stats: this.stats.slice(-60), ledger: this.ledger, savedAt: Date.now(),
      reviews: { ...this.reviews, history: this.reviews.history.slice() },
      incidents: JSON.parse(JSON.stringify(this.incidents)),
    };
  }

  static fromSave(d: SaveData): World {
    const w = new World();
    w.name = d.name; w.t = d.t; w.funds = d.funds; w.stars = d.stars; w.reputation = d.reputation;
    w.rng = new Rng(d.rng); w.nextId = d.nextId; w.bankruptDays = d.bankruptDays ?? 0;
    for (const [l, x0, x1] of d.strips) { w.strips.set(l, { x0, x1 }); w.gridFor(l, w.grid); w.gridFor(l, w.tgrid); }
    for (const r of d.rooms) {
      const room: Room = { ...r, inside: 0, parked: 0 };
      if (room.status === 'occupied' && !room.tenant && isTenantRoom(room.kind)) room.tenant = units.guessTenant(room)?.id;
      w.rooms.set(room.id, room);
      const g = w.gridFor(room.level, w.grid);
      for (let i = room.x; i < room.x + room.w; i++) g[i] = room.id;
      if (room.kind === 'metro') w.trains.set(room.id, { phase: 'none', t: 0, queue: [] });
    }
    for (const t of d.transports) w.transports.set(t.id, t);
    w.rebuildTransportGrid();
    for (const p of d.persons) w.persons.set(p.id, { ...p, where: p.where === 'moving' ? 'outside' : p.where });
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
    if ((d.v ?? 1) < 2) w.migrateMoney();
    w.lastHour = Math.floor(w.t / HOUR);
    w.afterConstruction();
    w.resync();
    return w;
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
    for (const r of this.rooms.values()) { r.inside = 0; r.parked = 0; }
    for (const p of this.persons.values()) {
      p.ag = undefined;
      people.placeBySchedule(this, p);
    }
    people.planDay(this, dayOf(this.t), this.t);
    this.nextTrainT = this.t;
    cleaning.resync(this);
    emergencies.resync(this);
  }

  /** Fresh tower. */
  static create(name: string): World {
    const w = new World();
    w.name = name;
    w.lastHour = Math.floor(w.t / HOUR);
    w.nextTrainT = w.t;
    w.reviews = reviews.freshState(w);
    w.incidents = incidents.freshState(w);
    w.notify('info', 'Welcome! Start by painting a Lobby along the ground floor, then add offices above it with a lift or stairs.');
    return w;
  }

  // helpers used by UI
  tierIncome(r: Room) { return RENT_TIERS[r.tier].income; }
  /** Rent a leased unit pays per day at its rent level (0 if empty, or a business you run). */
  roomIncomePerDay(r: Room): number {
    if (r.status === 'vacant' || business.isRun(r) || !ROOMS[r.kind].rent) return 0;
    return economy.fairRent(this, r).total * this.tierIncome(r);
  }
  dayLength() { return DAY; }
}

export function levelName(l: number): string {
  if (l === 0) return 'Ground';
  return l < 0 ? `B${-l}` : `${l}F`;
}
