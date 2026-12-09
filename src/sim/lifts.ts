/**
 * Lift banks. Each bank has 1–6 cars sharing one dispatcher.
 * - People waiting on a floor register a hall call (up or down).
 * - The dispatcher gives each call to the car with the best estimated arrival.
 * - Cars sweep in one direction while there are requests ahead (collective control),
 *   then reverse. Idle cars return to their home floor.
 * - Double-deck cars (data/transport.ts DOUBLE_DECK) stop at "halts": a car's position is its lower
 *   deck, and the upper deck is the floor above, so each halt serves two floors (paired from the
 *   bottom of the lift). Hall calls and the cars' own calls are kept by halt; queues stay by floor.
 *   With single cars, every halt is just a floor.
 */
import { BALANCE } from '../data/balance';
import { EMERGENCY } from '../data/emergencies';
import { LIFT_SERVICE } from '../data/liftService';
import { TRANSPORT, type TransportDef } from '../data/transport';
import type { Transport } from './types';
import type { World } from './world';
import * as people from './people';
import * as progress from './progress';
import * as lobby from './lobby';
import { LOBBY_FX } from '../data/lobby';
import * as depth from './depth';

export interface Car {
  idx: number;
  /** Position in floors (float). */
  pos: number;
  /** Speed magnitude in floors/s. */
  v: number;
  dir: -1 | 0 | 1;
  state: 'idle' | 'move' | 'doors' | 'board' | 'close';
  timer: number;
  riders: number[];
  calls: Set<number>;
  serveDir: -1 | 0 | 1;
  idleT: number;
  /** 0 → 1 door openness for rendering. */
  door: number;
  /** Times the doors re-opened at the current floor. */
  reopened: number;
  lastLevel: number;
  /** Jammed (an emergency): it doesn't move or open until it's fixed. */
  broken?: boolean;
  /** Held at its landing while the maintenance crew services it: out of use, like a jammed car. */
  service?: boolean;
  /** You've asked for it to be serviced: it takes no new calls and drops off its riders first (sim/liftService.ts). */
  due?: boolean;
}

/** Out of use: jammed, or being serviced. */
export const outOfUse = (c: Car) => !!(c.broken || c.service);

/** Cars brake this many times harder than they accelerate. */
const BRAKE = 1.5;

const key = (level: number, dir: number) => level * 2 + (dir > 0 ? 1 : 0);
const keyLevel = (k: number) => Math.floor(k / 2);
const keyDir = (k: number): 1 | -1 => (((k % 2) + 2) % 2 === 1 ? 1 : -1);

export class LiftBank {
  def: TransportDef;
  stops: number[] = [];
  stopSet = new Set<number>();
  cars: Car[] = [];
  qUp = new Map<number, number[]>();
  qDown = new Map<number, number[]>();
  /** Hall call → car index (-1 = not yet assigned). */
  assign = new Map<number, number>();
  waitEMA = 6;
  servedToday = 0;
  private rebalanceT = 0;
  home = 0;
  /** Share of normal speed (lower in a power cut, when the cars run on backup batteries). */
  power = 1;
  /** 2 with double-deck cars. */
  decks = 1;
  /** Where cars stop: the stops themselves, or with double-deck cars the lower floor of each pair. */
  halts: number[] = [];
  private haltSet = new Set<number>();
  /** People a car carries (both decks). */
  cap = 0;

  constructor(public tr: Transport) {
    this.def = TRANSPORT[tr.kind];
    this.home = tr.homeLevel;
    this.cap = this.def.capacity;
  }

  get centerX() { return (this.tr.x + this.tr.w / 2) * BALANCE.TILE_M; }
  /** Car i's centre across the tower: its shaft (cars stand front to back first; see sim/depth.ts). */
  carX(i: number) { return (this.tr.x + depth.carSlot(this.tr, i).col * this.def.tiles + this.def.tiles / 2) * BALANCE.TILE_M; }
  /** The front of car i (0 = the landing doors; cars further back stand in the rows behind). */
  carZ(i: number) { return depth.rowFrontZ(depth.carSlot(this.tr, i).row); }

  setHome(level: number) { this.home = this.decks === 2 ? this.haltOf(level) : level; }

  /** The halt a car stops at to serve this floor (double-deck: the lower floor of its pair; the top floor pairs with the one below it). */
  haltOf(level: number): number {
    if (this.decks !== 2) return level;
    const b = this.tr.bottom;
    return Math.max(b, Math.min(b + 2 * Math.floor((level - b) / 2), this.tr.top - 1));
  }
  isHalt(level: number) { return this.haltSet.has(level); }
  /** The floors a car standing at this halt serves (with its doors open on both decks). */
  floorsAt(halt: number): number[] {
    if (this.decks !== 2) return [halt];
    return [halt, halt + 1].filter((l) => this.stopSet.has(l) && this.haltOf(l) === halt);
  }
  /** Is a deck of this car level with the floor (for drawing the landing doors open)? */
  atFloor(c: Car, level: number, eps = 0.05): boolean {
    return Math.abs(c.pos - level) < eps || (this.decks === 2 && Math.abs(c.pos + 1 - level) < eps);
  }
  /** The deck a rider stands on: the upper one when they're getting off at the upper floor of a pair. */
  deckOf(w: World, pid: number): 0 | 1 {
    if (this.decks !== 2) return 0;
    const d = people.riderDest(w, pid);
    return d !== null && d !== this.haltOf(d) ? 1 : 0;
  }
  private queueAt(halt: number, dir: number): number {
    const q = dir > 0 ? this.qUp : this.qDown;
    let n = 0;
    for (const l of this.floorsAt(halt)) n += q.get(l)?.length ?? 0;
    return n;
  }

  /** Recompute stops and car count after construction changes. */
  sync(w: World) {
    this.def = TRANSPORT[this.tr.kind];
    const stops: number[] = [];
    for (let l = this.tr.bottom; l <= this.tr.top; l++) {
      if (this.tr.disabledStops.includes(l)) continue;
      if (this.def.expressOnly && !w.isHubLevel(l)) continue;
      stops.push(l);
    }
    this.stops = stops;
    this.stopSet = new Set(stops);
    this.decks = this.tr.decks === 2 && stops.length >= 2 ? 2 : 1;
    this.cap = this.def.capacity * this.decks;
    this.halts = [...new Set(stops.map((l) => this.haltOf(l)))].sort((a, b) => a - b);
    this.haltSet = new Set(this.halts);
    if (!this.stopSet.has(this.home) && !this.haltSet.has(this.home)) this.home = stops.includes(0) ? 0 : (stops[0] ?? this.tr.bottom);
    this.home = this.haltOf(this.home);
    // cars
    while (this.cars.length < this.tr.cars) {
      this.cars.push({
        idx: this.cars.length, pos: this.home, v: 0, dir: 0, state: 'idle', timer: 0,
        riders: [], calls: new Set(), serveDir: 0, idleT: 0, door: 0, reopened: 0, lastLevel: this.home,
      });
    }
    while (this.cars.length > this.tr.cars) {
      const c = this.cars.pop()!;
      for (const pid of c.riders) people.ejectRider(w, pid, this.nearestStop(c.pos));
    }
    if (this.tr.wear && this.tr.wear.length > this.tr.cars) this.tr.wear.length = this.tr.cars;
    // drop riders whose destination stop vanished, and queues on vanished stops
    for (const c of this.cars) {
      for (const pid of [...c.riders]) {
        const d = people.riderDest(w, pid);
        if (d === null || !this.stopSet.has(d)) {
          c.riders.splice(c.riders.indexOf(pid), 1);
          people.ejectRider(w, pid, this.nearestStop(c.pos));
        }
      }
      // a car's own calls are where its riders get off (by halt, so this also follows a switch to or from double-deck cars)
      c.calls.clear();
      for (const pid of c.riders) { const d = people.riderDest(w, pid); if (d !== null) c.calls.add(this.haltOf(d)); }
      const topPos = this.decks === 2 ? this.tr.top - 1 : this.tr.top;
      if (c.pos > topPos + 1e-6 || c.pos < this.tr.bottom) { c.pos = this.home; c.v = 0; c.state = 'idle'; }
    }
    for (const q of [this.qUp, this.qDown]) {
      for (const [l, ids] of q) {
        if (!this.stopSet.has(l)) { q.delete(l); for (const pid of ids) people.replanWaiting(w, pid); }
      }
    }
    for (const k of [...this.assign.keys()]) if (!this.haltSet.has(keyLevel(k))) this.assign.delete(k);
    for (const [k, v] of this.assign) if (v >= this.cars.length) this.assign.set(k, -1);
    // every floor with people waiting has a hall call at its halt
    for (const [q, dir] of [[this.qUp, 1], [this.qDown, -1]] as const) {
      for (const l of q.keys()) { const k = key(this.haltOf(l), dir); if (!this.assign.has(k)) this.assign.set(k, -1); }
    }
  }

  dispose(w: World) {
    for (const c of this.cars) for (const pid of c.riders) people.ejectRider(w, pid, this.nearestStop(c.pos));
    for (const q of [this.qUp, this.qDown]) for (const ids of q.values()) for (const pid of ids) people.replanWaiting(w, pid);
    this.cars = []; this.qUp.clear(); this.qDown.clear(); this.assign.clear();
  }

  nearestStop(pos: number): number {
    let best = this.stops[0] ?? 0, bd = Infinity;
    for (const s of this.stops) { const d = Math.abs(s - pos); if (d < bd) { bd = d; best = s; } }
    return best;
  }

  queueLen(level: number) { return (this.qUp.get(level)?.length ?? 0) + (this.qDown.get(level)?.length ?? 0); }
  totalWaiting() { let n = 0; for (const q of this.qUp.values()) n += q.length; for (const q of this.qDown.values()) n += q.length; return n; }

  /** Expected wait in sim seconds at a level (used by route planning). */
  estWait(level: number): number {
    if (this.cars.length && this.cars.every(outOfUse)) return EMERGENCY.BROKEN_BANK_WAIT_S;
    const span = Math.max(1, this.tr.top - this.tr.bottom);
    const cars = Math.max(1, this.cars.filter((c) => !outOfUse(c)).length);
    const roundTrip = (2 * span) / (this.def.speed * this.power) + this.halts.length * 0.6 + 4;
    const base = Math.max(2, roundTrip / (2 * cars));
    const q = this.queueLen(level);
    return 0.5 * base + 0.5 * Math.min(this.waitEMA, 120) + (q / (this.cap * cars)) * roundTrip;
  }

  /**
   * How long someone already in the queue here can expect to wait: the car on its way if they'll fit in
   * it, otherwise half a gap between cars plus a round trip for every carful ahead of them.
   */
  waitFor(pid: number, level: number, dir: 1 | -1): number {
    if (this.cars.length && this.cars.every(outOfUse)) return EMERGENCY.BROKEN_BANK_WAIT_S;
    const q = (dir > 0 ? this.qUp : this.qDown).get(level) ?? [];
    const ahead = Math.max(0, q.indexOf(pid));
    const halt = this.haltOf(level);
    const ci = this.assign.get(key(halt, dir));
    const car = ci !== undefined && ci >= 0 ? this.cars[ci] : undefined;
    const eta = car ? this.eta(car, halt, dir) : Infinity;
    const room = car ? Math.max(0, this.cap - car.riders.length) : 0;
    if (car && eta < Infinity && ahead < Math.max(1, room)) return eta;
    const span = Math.max(1, this.tr.top - this.tr.bottom);
    const cars = Math.max(1, this.cars.filter((c) => !outOfUse(c)).length);
    const roundTrip = (2 * span) / (this.def.speed * this.power) + this.halts.length * 0.6 + 4;
    const later = ((ahead - room) / (this.cap * cars)) * roundTrip;
    return eta < Infinity ? eta + Math.max(0, later) : 0.5 * Math.max(2, roundTrip / (2 * cars)) + (ahead / (this.cap * cars)) * roundTrip;
  }

  enqueue(pid: number, level: number, dir: 1 | -1) {
    const q = dir > 0 ? this.qUp : this.qDown;
    let a = q.get(level);
    if (!a) { a = []; q.set(level, a); }
    a.push(pid);
    const k = key(this.haltOf(level), dir);
    if (!this.assign.has(k)) this.assign.set(k, -1);
  }

  removeWaiting(pid: number) {
    for (const q of [this.qUp, this.qDown]) {
      for (const [l, ids] of q) {
        const i = ids.indexOf(pid);
        if (i >= 0) { ids.splice(i, 1); if (!ids.length) q.delete(l); return; }
      }
    }
  }

  removeRider(pid: number) {
    for (const c of this.cars) {
      const i = c.riders.indexOf(pid);
      if (i >= 0) { c.riders.splice(i, 1); return; }
    }
  }

  // ───────────────────────── dispatching ─────────────────────────
  private requests(c: Car): { level: number; dir: number; hall: boolean }[] {
    const out: { level: number; dir: number; hall: boolean }[] = [];
    for (const l of c.calls) out.push({ level: l, dir: 0, hall: false });
    for (const [k, ci] of this.assign) if (ci === c.idx) out.push({ level: keyLevel(k), dir: keyDir(k), hall: true });
    return out;
  }

  private eta(c: Car, level: number, dir: number): number {
    if (outOfUse(c) || c.due) return Infinity;
    const sp = this.def.speed * this.power;
    let t: number;
    if (c.state === 'idle' || c.dir === 0) {
      t = Math.abs(c.pos - level) / sp;
    } else {
      const ahead = (level - c.pos) * c.dir >= 0;
      if (ahead && (dir === c.dir)) {
        t = Math.abs(level - c.pos) / sp;
      } else {
        let far = c.pos;
        for (const r of this.requests(c)) if ((r.level - far) * c.dir > 0) far = r.level;
        t = (Math.abs(far - c.pos) + Math.abs(far - level)) / sp;
      }
    }
    t += c.calls.size * 1.2 + (c.riders.length / this.cap) * 4;
    if (c.riders.length >= this.cap) t += 30;
    return t;
  }

  private dispatch(dt: number) {
    this.rebalanceT += dt;
    const rebalance = this.rebalanceT > 3;
    if (rebalance) this.rebalanceT = 0;
    for (const [k, ci] of this.assign) {
      if (ci >= 0 && !rebalance && !(this.cars[ci] && outOfUse(this.cars[ci]))) continue;
      const level = keyLevel(k), dir = keyDir(k);
      let best = -1, bt = Infinity;
      for (const c of this.cars) {
        const t = this.eta(c, level, dir);
        if (t < bt) { bt = t; best = c.idx; }
      }
      if (ci >= 0 && best !== ci) {
        // hysteresis: only switch if clearly better
        const cur = this.cars[ci];
        if (cur && this.eta(cur, level, dir) < bt * 1.4) continue;
      }
      this.assign.set(k, best);
    }
  }

  /** Pick the next floor to head to, updating direction. Null if nothing to do. */
  private nextTarget(c: Car): number | null {
    const L = Math.round(c.pos);
    const atFloor = Math.abs(c.pos - L) < 0.02;
    let reqs = this.requests(c);
    // don't keep re-opening for latecomers once we have people aboard
    if (atFloor && c.riders.length && c.reopened >= 1) reqs = reqs.filter((r) => !(r.hall && r.level === L));
    const moving = c.state === 'move' && c.v > 0.05 && c.dir !== 0;
    const stopDist = moving ? (c.v * c.v) / (2 * this.def.accel * this.power * BRAKE) : 0;
    const canStop = (l: number) => !moving || (l - c.pos) * c.dir >= stopDist - c.v * 0.25 - 0.05;
    if (!reqs.length) return moving ? this.brakeTarget(c, stopDist) : null;
    if (c.dir === 0) {
      let best = reqs[0].level, bd = Infinity;
      for (const r of reqs) { const d = Math.abs(r.level - c.pos); if (d < bd) { bd = d; best = r.level; } }
      c.dir = best > c.pos + 0.01 ? 1 : best < c.pos - 0.01 ? -1 : 0;
      return best;
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      let target: number | null = null, td = Infinity;
      for (const r of reqs) {
        const d = (r.level - c.pos) * c.dir;
        if (d < -0.02 || !canStop(r.level)) continue;
        if ((!r.hall || r.dir === c.dir) && d < td) { td = d; target = r.level; }
      }
      if (target !== null) return target;
      // furthest opposite-direction hall call ahead (turnaround point)
      let far: number | null = null, fd = -1;
      for (const r of reqs) {
        const d = (r.level - c.pos) * c.dir;
        if (d < -0.02 || !canStop(r.level)) continue;
        if (r.hall && r.dir !== c.dir && d > fd) { fd = d; far = r.level; }
      }
      if (far !== null) return far;
      // never reverse while moving: brake to the next floor first
      if (moving) return this.brakeTarget(c, stopDist);
      if (attempt === 0) c.dir = (-c.dir) as 1 | -1;
    }
    c.dir = 0;
    return null;
  }

  /** The first stop ahead that the car can still brake for. */
  private brakeTarget(c: Car, stopDist: number): number {
    let best: number | null = null;
    for (const s of this.halts) {
      const d = (s - c.pos) * c.dir;
      if (d >= stopDist - c.v * 0.25 - 0.05 && (best === null || d < (best - c.pos) * c.dir)) best = s;
    }
    if (best === null) best = c.dir > 0 ? this.halts[this.halts.length - 1] : this.halts[0];
    return best;
  }

  // ───────────────────────── per-tick update ─────────────────────────
  update(dt: number, w: World) {
    if (!this.cars.length || this.stops.length < 2) return;
    this.dispatch(dt);
    for (const c of this.cars) this.updateCar(c, dt, w);
  }

  private updateCar(c: Car, dt: number, w: World) {
    const def = this.def;
    if (outOfUse(c)) {
      // jammed: doors shut; being serviced: doors open while the crew works on it
      c.v = 0;
      const k = dt / Math.max(0.2, def.doorS);
      c.door = c.service && !c.broken ? Math.min(1, c.door + k) : Math.max(0, c.door - k);
      return;
    }
    const doorTarget = c.state === 'doors' || c.state === 'board' ? 1 : 0;
    c.door += Math.sign(doorTarget - c.door) * Math.min(Math.abs(doorTarget - c.door), dt / Math.max(0.2, def.doorS));
    switch (c.state) {
      case 'idle': {
        const t = this.nextTarget(c);
        if (t !== null) {
          c.idleT = 0;
          if (Math.abs(t - c.pos) < 0.02) this.arrive(c, w);
          else c.state = 'move';
        } else {
          c.idleT += dt;
          if (c.idleT > 3 && Math.abs(c.pos - this.home) > 0.02) {
            c.dir = this.home > c.pos ? 1 : -1;
            this.moveToward(c, this.home, dt);
            if (Math.abs(c.pos - this.home) < 0.001) { c.v = 0; c.dir = 0; }
          }
        }
        break;
      }
      case 'move': {
        const t = this.nextTarget(c);
        if (t === null) { c.state = 'idle'; c.idleT = 0; break; }
        if (this.moveToward(c, t, dt)) this.arrive(c, w);
        break;
      }
      case 'doors':
        c.timer -= dt;
        if (c.timer <= 0) { c.state = 'board'; c.timer = 0; }
        break;
      case 'board':
        c.timer -= dt;
        while (c.timer <= 0) {
          if (!this.boardStep(c, w)) { c.state = 'close'; c.timer = def.doorS * this.lobbyPace(w, c); break; }
          c.timer += def.boardS * this.lobbyPace(w, c);
        }
        break;
      case 'close':
        c.timer -= dt;
        if (c.timer <= 0) {
          c.state = this.nextTarget(c) !== null ? 'move' : 'idle';
          c.idleT = 0;
        }
        break;
    }
  }

  /** Returns true when the car has arrived at the target. */
  private moveToward(c: Car, target: number, dt: number): boolean {
    const d = target - c.pos;
    const ad = Math.abs(d);
    if (ad < 0.001) { c.pos = target; c.v = 0; return true; }
    const accel = this.def.accel * this.power;
    const vStop = Math.sqrt(2 * accel * BRAKE * ad);
    c.v = Math.min(c.v + accel * dt, this.def.speed * this.power, vStop);
    const step = Math.max(c.v, 0.08) * dt;
    if (step >= ad) { c.pos = target; c.v = 0; return true; }
    c.pos += Math.sign(d) * step;
    return false;
  }

  private arrive(c: Car, w: World) {
    const L = Math.round(c.pos);
    c.pos = L; c.v = 0;
    if (L === c.lastLevel) c.reopened++; else { c.reopened = 0; c.lastLevel = L; }
    // every stop wears the car a little (a Maintenance Room's crew services it: sim/liftService.ts)
    if (progress.has(w, 'liftWear')) {
      const wear = (this.tr.wear ??= []);
      wear[c.idx] = Math.min(1, (wear[c.idx] ?? 0) + LIFT_SERVICE.WEAR_PER_STOP);
    }
    c.calls.delete(L);
    const hasAlight = c.riders.some((pid) => { const d = people.riderDest(w, pid); return d !== null && this.haltOf(d) === L; });
    const ahead = (dir: number) => {
      if (dir === 0) return false;
      for (const l of c.calls) if ((l - L) * dir > 0) return true;
      for (const [k, ci] of this.assign) if (ci === c.idx && (keyLevel(k) - L) * dir > 0) return true;
      return false;
    };
    const qLen = (dir: number) => this.queueAt(L, dir);
    let serve: -1 | 0 | 1 = 0;
    if (c.dir !== 0 && (c.riders.length > 0 && ahead(c.dir))) serve = c.dir;
    else if (c.dir !== 0 && qLen(c.dir) > 0) serve = c.dir;
    else if (c.dir !== 0 && ahead(c.dir) && qLen(-c.dir) === 0) serve = c.dir;
    else if (qLen(-(c.dir || 1)) > 0) serve = (-(c.dir || 1)) as 1 | -1;
    else if (qLen(c.dir || 1) > 0) serve = (c.dir || 1) as 1 | -1;
    c.serveDir = serve;
    if (serve !== 0) { c.dir = serve; this.assign.delete(key(L, serve)); }
    // clear an assignment in the other direction too if nobody waits there
    for (const d of [1, -1]) if (qLen(d) === 0 && this.assign.get(key(L, d)) === c.idx) this.assign.delete(key(L, d));
    if (!hasAlight && (serve === 0 || qLen(serve) === 0)) {
      c.state = 'idle'; c.idleT = 0;
      if (!c.riders.length && !c.calls.size) c.dir = 0;
      return;
    }
    c.state = 'doors';
    c.timer = this.def.doorS * this.lobbyPace(w, c);
  }

  /** Destination dispatch: doors and boarding are quicker at a lobby stop (1 = the usual pace). */
  protected lobbyPace(w: World, c: Car): number {
    return lobby.dispatchAt(w, Math.round(c.pos)) ? LOBBY_FX.DISPATCH_BOARD : 1;
  }

  /** One person leaves or boards. Returns false when nothing left to do. */
  private boardStep(c: Car, w: World): boolean {
    const L = Math.round(c.pos);
    for (let i = 0; i < c.riders.length; i++) {
      const pid = c.riders[i];
      const d = people.riderDest(w, pid);
      if (d !== null && this.haltOf(d) === L) {
        c.riders.splice(i, 1);
        people.onAlight(w, pid, d, this, c.idx);
        return true;
      }
    }
    if (c.serveDir === 0) {
      if (this.queueAt(L, 1)) c.serveDir = 1;
      else if (this.queueAt(L, -1)) c.serveDir = -1;
      else return false;
      c.dir = c.serveDir;
      this.assign.delete(key(L, c.serveDir));
    }
    const qs = c.serveDir > 0 ? this.qUp : this.qDown;
    const floor = this.floorsAt(L).find((l) => qs.get(l)?.length);
    const q = floor !== undefined ? qs.get(floor) : undefined;
    if (q && q.length && floor !== undefined) {
      if (c.riders.length >= this.cap) {
        this.assign.set(key(L, c.serveDir), -1); // leftover people call another car
        return false;
      }
      // destination dispatch: when more are waiting than one car can take, a car going to enough
      // parts of the tower leaves people bound elsewhere for the next car, so each car stops less
      let qi = 0;
      if (this.cars.length > 1 && c.riders.length + q.length > this.cap && lobby.dispatchAt(w, L)) {
        const zones = new Set([...c.calls].map((z) => Math.floor(z / 5)));
        if (zones.size >= LOBBY_FX.DISPATCH_ZONES) {
          qi = q.findIndex((id) => { const d = people.riderDest(w, id); return d !== null && zones.has(Math.floor(d / 5)); });
          if (qi < 0) { this.assign.set(key(L, c.serveDir), -1); return false; }
        }
      }
      const pid = q.splice(qi, 1)[0];
      if (!q.length) qs.delete(floor);
      const dest = people.riderDest(w, pid);
      if (dest === null || !this.stopSet.has(dest)) { people.replanWaiting(w, pid); return true; }
      c.riders.push(pid);
      c.calls.add(this.haltOf(dest));
      people.onBoard(w, pid, this, c.idx);
      return true;
    }
    return false;
  }
}

// ───────────────────────── maglev loop (Milestone 5) ─────────────────────────
/** Floors of travel a maglev cabin spends crossing between its shafts, at the top and at the bottom. */
const TURN = 1;
/** The closest a maglev cabin gets to the one ahead of it, in floors along the loop. */
const MAGLEV_GAP = 1.1;
/** How many cabins fit on a maglev loop spanning this many floors (bottom to top). */
export const maglevMaxCars = (span: number) => Math.max(1, Math.floor((2 * Math.max(1, span) + 2 * TURN) / MAGLEV_GAP));

/** A place on the loop where a cabin may stop: a floor, on the way up or on the way down, and whose queues board there. */
interface LoopStop { s: number; level: number; dirs: (1 | -1)[] }

/**
 * A maglev loop. Ropeless cabins circulate: each climbs the left shaft, crosses over at the top, comes down the
 * right shaft and crosses back at the bottom. Cabins only ever move forward, never closer than MAGLEV_GAP floors
 * to the cabin ahead, and stop only where a rider gets off or someone waiting is going their way.
 * - While anyone is waiting or riding, the cabins circulate. An empty cabin that has caught up with the one ahead
 *   waits at a floor until it's back in the middle of its neighbours, so cabins stay evenly spread instead of
 *   bunching into a convoy (and when the tower is quiet they spread out and park).
 * - People waiting at the highest stop board on the way up (they ride over the top and down), and at the
 *   lowest stop on the way down, so nobody waits for a cabin to come all the way round.
 * - A jammed cabin is shunted aside and the others pass it, so one breakdown doesn't stop the loop.
 * - No cables: maglev cabins don't wear, so they never need a Maintenance Room's service.
 */
export class MaglevLoop extends LiftBank {
  /** Each cabin's place along the loop, in floors: 0 … span is the up shaft, then the top crossing, the down shaft, the bottom crossing. */
  s: number[] = [];
  private loopLen = 0;
  private points: LoopStop[] = [];
  /** The stop each cabin is standing at (-1 = between stops), and the one it last left (so it doesn't stop there again). */
  private atPt: number[] = [];
  private lastPt: number[] = [];
  /** Where a holding cabin is stopping (a floor along the loop; NaN = not holding). */
  private holdAt: number[] = [];

  get span() { return Math.max(1, this.tr.top - this.tr.bottom); }
  /** The length of the loop, in floors of travel. */
  get len() { return 2 * this.span + 2 * TURN; }

  /** A place on the loop as a height and a shaft (0 = the up shaft, 1 = the down shaft, in between while crossing). */
  private place(s: number): { pos: number; shaft: number } {
    const n = this.span, b = this.tr.bottom;
    if (s <= n) return { pos: b + s, shaft: 0 };
    if (s < n + TURN) return { pos: b + n, shaft: (s - n) / TURN };
    if (s <= 2 * n + TURN) return { pos: b + n - (s - n - TURN), shaft: 1 };
    return { pos: b, shaft: 1 - (s - 2 * n - TURN) / TURN };
  }

  /** Maglev cabins run in their own two shafts, at the usual depth. */
  carZ() { return -1; }

  carX(i: number) {
    const half = this.def.tiles / 2;
    return (this.tr.x + half / 2 + this.place(this.s[i] ?? 0).shaft * half) * BALANCE.TILE_M;
  }

  sync(w: World) {
    const oldLen = this.loopLen;
    super.sync(w);
    const L = this.len;
    // the span changed: keep each cabin the same share of the way round
    if (oldLen && oldLen !== L) this.s = this.s.map((s) => Math.min(L - 1e-6, (s / oldLen) * L));
    this.s.length = Math.min(this.s.length, this.cars.length);
    if (!this.s.length) for (let i = 0; i < this.cars.length; i++) this.s.push((i * L) / this.cars.length); // a new loop: evenly spaced
    while (this.s.length < this.cars.length) this.s.push(this.freeSpot());
    this.loopLen = L;
    // stops: each floor on the way up, then each floor on the way down
    const n = this.span, top = this.tr.top, lo = this.stops[0], hi = this.stops[this.stops.length - 1];
    const pts: LoopStop[] = [];
    for (const l of this.stops) pts.push({ s: l - this.tr.bottom, level: l, dirs: l === hi ? [1, -1] : [1] });
    for (let i = this.stops.length - 1; i >= 0; i--) {
      const l = this.stops[i];
      pts.push({ s: n + TURN + (top - l), level: l, dirs: l === lo ? [-1, 1] : [-1] });
    }
    this.points = pts;
    this.atPt = this.cars.map(() => -1);
    this.lastPt = this.cars.map(() => -1);
    this.holdAt = this.cars.map(() => NaN);
    for (const c of this.cars) {
      if (c.state !== 'idle') c.state = 'move';
      this.locate(c);
    }
  }

  /** The middle of the widest gap between cabins: where a new cabin joins the loop. */
  private freeSpot(): number {
    const L = this.len;
    if (!this.s.length) return 0;
    const sorted = [...this.s].sort((a, b) => a - b);
    let best = 0, bw = -1;
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i], b = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + L;
      if (b - a > bw) { bw = b - a; best = a + (b - a) / 2; }
    }
    return best % L;
  }

  private locate(c: Car) {
    const p = this.place(this.s[c.idx] ?? 0);
    c.pos = p.pos;
    c.dir = p.shaft === 0 ? 1 : p.shaft === 1 ? -1 : c.dir;
  }

  /** Someone waiting for a passing cabin: the usual estimate (cabins take whoever's waiting as they pass). */
  waitFor(_pid: number, level: number): number { return this.estWait(level); }

  /** Expected wait: about half the time between cabins, plus a cabin for every load of people already waiting. */
  estWait(level: number): number {
    const live = this.cars.filter((c) => !outOfUse(c)).length;
    if (!live) return EMERGENCY.BROKEN_BANK_WAIT_S;
    const lap = (this.len / (this.def.speed * this.power)) * 1.3 + 4;
    const headway = lap / live;
    const q = this.queueLen(level);
    return 0.5 * Math.max(2, headway / 2) + 0.5 * Math.min(this.waitEMA, 120) + (q / this.def.capacity) * headway;
  }

  update(dt: number, w: World) {
    this.assign.clear(); // no dispatcher: cabins take whoever is waiting as they pass
    if (!this.cars.length || this.stops.length < 2) return;
    const active = this.totalWaiting() > 0 || this.cars.some((c) => c.riders.length > 0);
    for (const c of this.cars) this.step(c, dt, w, active);
  }

  /** How far along the loop the working cabins just ahead and just behind are (jammed cabins are passed, so ignored). */
  private neighbours(c: Car): { ahead: number; behind: number } {
    const L = this.len, s = this.s[c.idx];
    let ahead = Infinity, behind = Infinity;
    for (const o of this.cars) {
      if (o === c || outOfUse(o)) continue;
      let d = this.s[o.idx] - s;
      if (d < 0 || (d === 0 && o.idx > c.idx)) d += L;
      if (d < ahead) ahead = d;
      if (L - d < behind) behind = L - d;
    }
    return { ahead, behind };
  }

  /** Should this cabin stop here: someone aboard gets off, or someone waiting boards (if there's space)? */
  private wants(c: Car, p: LoopStop): boolean {
    if (c.calls.has(p.level)) return true;
    if (c.riders.length >= this.def.capacity) return false;
    for (const d of p.dirs) if ((d > 0 ? this.qUp : this.qDown).get(p.level)?.length) return true;
    return false;
  }

  /** The next stop ahead (within `horizon` floors) that this cabin wants and can still brake for. */
  private nextWanted(c: Car, brake: number, horizon: number): { d: number; pt: number } | null {
    const pts = this.points, n = pts.length, L = this.len, s = this.s[c.idx];
    let lo = 0, hi = n;
    while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].s < s - 1e-6) lo = m + 1; else hi = m; }
    for (let k = 0; k < n; k++) {
      const i = (lo + k) % n;
      let d = pts[i].s - s;
      if (d < -1e-6) d += L;
      if (d > horizon) break;
      if (d < 1e-4 && this.lastPt[c.idx] === i) continue;
      if (d < brake - c.v * 0.25 - 0.05) continue; // too late to stop: the next cabin will
      if (this.wants(c, pts[i])) return { d: Math.max(0, d), pt: i };
    }
    return null;
  }

  private step(c: Car, dt: number, w: World, active: boolean) {
    const def = this.def;
    if (outOfUse(c)) {
      c.v = 0;
      const k = dt / Math.max(0.2, def.doorS);
      c.door = c.service && !c.broken ? Math.min(1, c.door + k) : Math.max(0, c.door - k);
      return;
    }
    const doorTarget = c.state === 'doors' || c.state === 'board' ? 1 : 0;
    c.door += Math.sign(doorTarget - c.door) * Math.min(Math.abs(doorTarget - c.door), dt / Math.max(0.2, def.doorS));
    switch (c.state) {
      case 'doors':
        c.timer -= dt;
        if (c.timer <= 0) { c.state = 'board'; c.timer = 0; }
        return;
      case 'board':
        c.timer -= dt;
        while (c.timer <= 0) {
          if (!this.boardAt(c, w)) { c.state = 'close'; c.timer = def.doorS; break; }
          c.timer += def.boardS;
        }
        return;
      case 'close':
        c.timer -= dt;
        if (c.timer <= 0) { c.state = 'move'; this.atPt[c.idx] = -1; }
        return;
    }
    // moving forward round the loop
    const sp = def.speed * this.power, acc = def.accel * this.power, L = this.len;
    const { ahead, behind } = this.neighbours(c);
    const gap = Math.min(MAGLEV_GAP, (L / this.cars.length) * 0.9);
    const room = ahead === Infinity ? Infinity : Math.max(0, ahead - gap);
    const brake = (c.v * c.v) / (2 * acc * BRAKE);
    // self-spacing: an empty cabin that's nearer the cabin ahead than the one behind waits at the next floor
    // (and when nobody's about, cabins only move to even out the gaps, then park)
    const tol = Math.max(1, (L / this.cars.length) * 0.25);
    const empty = !c.riders.length;
    const hold = empty && (active ? ahead !== Infinity && ahead < behind - tol : ahead === Infinity || ahead <= behind + tol);
    const next = active ? this.nextWanted(c, brake, Math.min(room + 0.5, L)) : null;
    const toStop = next && next.d <= room ? next.d : Infinity;
    const s = this.s[c.idx];
    if (!hold) this.holdAt[c.idx] = NaN;
    else if (Number.isNaN(this.holdAt[c.idx])) this.holdAt[c.idx] = Math.ceil(s + brake - 1e-9) % L; // the first floor it can stop at
    const toFloor = hold ? (this.holdAt[c.idx] - s + L) % L : Infinity;
    const d = Math.min(toStop, room, toFloor);
    c.v = Math.min(c.v + acc * dt, active ? sp : sp * 0.5, Math.sqrt(2 * acc * BRAKE * d));
    let stepS = c.v * dt;
    if (toStop < Infinity && toStop <= toFloor) {
      stepS = Math.max(stepS, 0.08 * dt);
      if (stepS >= toStop) { this.stopAt(c, next!.pt); return; }
    }
    stepS = Math.min(stepS, room, toFloor);
    this.s[c.idx] = (s + stepS) % L;
    if (this.lastPt[c.idx] >= 0 && Math.abs(this.points[this.lastPt[c.idx]].s - this.s[c.idx]) > 0.01) this.lastPt[c.idx] = -1;
    this.locate(c);
    if (c.v <= 0.001 && stepS <= 1e-6) {
      c.v = 0;
      c.state = active ? 'move' : 'idle';
    } else c.state = 'move';
  }

  private stopAt(c: Car, pt: number) {
    const p = this.points[pt];
    this.s[c.idx] = p.s;
    this.locate(c);
    c.v = 0;
    this.atPt[c.idx] = pt; this.lastPt[c.idx] = pt;
    if (p.level === c.lastLevel) c.reopened++; else { c.reopened = 0; c.lastLevel = p.level; }
    c.calls.delete(p.level);
    c.serveDir = p.dirs[0];
    c.state = 'doors'; c.timer = this.def.doorS;
  }

  /** One person gets off or boards at the stop the cabin is standing at. Returns false when nothing's left to do. */
  private boardAt(c: Car, w: World): boolean {
    const p = this.points[this.atPt[c.idx]];
    if (!p) return false;
    const L = p.level;
    for (let i = 0; i < c.riders.length; i++) {
      const pid = c.riders[i];
      if (people.riderDest(w, pid) === L) {
        c.riders.splice(i, 1);
        people.onAlight(w, pid, L, this, c.idx);
        return true;
      }
    }
    if (c.riders.length >= this.def.capacity) return false;
    for (const dir of p.dirs) {
      const qs = dir > 0 ? this.qUp : this.qDown;
      const q = qs.get(L);
      if (!q?.length) continue;
      const pid = q.shift()!;
      if (!q.length) qs.delete(L);
      const dest = people.riderDest(w, pid);
      if (dest === null || !this.stopSet.has(dest)) { people.replanWaiting(w, pid); return true; }
      c.riders.push(pid);
      c.calls.add(dest);
      people.onBoard(w, pid, this, c.idx);
      return true;
    }
    return false;
  }
}
