/**
 * Lift banks. Each bank has 1–6 cars sharing one dispatcher.
 * - People waiting on a floor register a hall call (up or down).
 * - The dispatcher gives each call to the car with the best estimated arrival.
 * - Cars sweep in one direction while there are requests ahead (collective control),
 *   then reverse. Idle cars return to their home floor.
 */
import { BALANCE } from '../data/balance';
import { EMERGENCY } from '../data/emergencies';
import { LIFT_SERVICE } from '../data/liftService';
import { TRANSPORT, type TransportDef } from '../data/transport';
import type { Transport } from './types';
import type { World } from './world';
import * as people from './people';
import * as progress from './progress';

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

  constructor(public tr: Transport) {
    this.def = TRANSPORT[tr.kind];
    this.home = tr.homeLevel;
  }

  get centerX() { return (this.tr.x + this.tr.w / 2) * BALANCE.TILE_M; }
  carX(i: number) { return (this.tr.x + i * this.def.tiles + this.def.tiles / 2) * BALANCE.TILE_M; }

  setHome(level: number) { this.home = level; }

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
    if (!this.stopSet.has(this.home)) this.home = stops.includes(0) ? 0 : (stops[0] ?? this.tr.bottom);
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
      for (const l of [...c.calls]) if (!this.stopSet.has(l)) c.calls.delete(l);
      for (const pid of [...c.riders]) {
        const d = people.riderDest(w, pid);
        if (d === null || !this.stopSet.has(d)) {
          c.riders.splice(c.riders.indexOf(pid), 1);
          people.ejectRider(w, pid, this.nearestStop(c.pos));
        }
      }
      if (c.pos > this.tr.top || c.pos < this.tr.bottom) { c.pos = this.home; c.v = 0; c.state = 'idle'; }
    }
    for (const q of [this.qUp, this.qDown]) {
      for (const [l, ids] of q) {
        if (!this.stopSet.has(l)) { q.delete(l); for (const pid of ids) people.replanWaiting(w, pid); }
      }
    }
    for (const k of [...this.assign.keys()]) if (!this.stopSet.has(keyLevel(k))) this.assign.delete(k);
    for (const [k, v] of this.assign) if (v >= this.cars.length) this.assign.set(k, -1);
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
    const roundTrip = (2 * span) / (this.def.speed * this.power) + this.stops.length * 0.6 + 4;
    const base = Math.max(2, roundTrip / (2 * cars));
    const q = this.queueLen(level);
    return 0.5 * base + 0.5 * Math.min(this.waitEMA, 120) + (q / (this.def.capacity * cars)) * roundTrip;
  }

  enqueue(pid: number, level: number, dir: 1 | -1) {
    const q = dir > 0 ? this.qUp : this.qDown;
    let a = q.get(level);
    if (!a) { a = []; q.set(level, a); }
    a.push(pid);
    const k = key(level, dir);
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
    if (outOfUse(c)) return Infinity;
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
    t += c.calls.size * 1.2 + (c.riders.length / this.def.capacity) * 4;
    if (c.riders.length >= this.def.capacity) t += 30;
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
    for (const s of this.stops) {
      const d = (s - c.pos) * c.dir;
      if (d >= stopDist - c.v * 0.25 - 0.05 && (best === null || d < (best - c.pos) * c.dir)) best = s;
    }
    if (best === null) best = c.dir > 0 ? this.stops[this.stops.length - 1] : this.stops[0];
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
          if (!this.boardStep(c, w)) { c.state = 'close'; c.timer = def.doorS; break; }
          c.timer += def.boardS;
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
    const hasAlight = c.riders.some((pid) => people.riderDest(w, pid) === L);
    const ahead = (dir: number) => {
      if (dir === 0) return false;
      for (const l of c.calls) if ((l - L) * dir > 0) return true;
      for (const [k, ci] of this.assign) if (ci === c.idx && (keyLevel(k) - L) * dir > 0) return true;
      return false;
    };
    const qLen = (dir: number) => (dir > 0 ? this.qUp : this.qDown).get(L)?.length ?? 0;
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
    c.timer = this.def.doorS;
  }

  /** One person leaves or boards. Returns false when nothing left to do. */
  private boardStep(c: Car, w: World): boolean {
    const L = Math.round(c.pos);
    for (let i = 0; i < c.riders.length; i++) {
      const pid = c.riders[i];
      if (people.riderDest(w, pid) === L) {
        c.riders.splice(i, 1);
        people.onAlight(w, pid, L, this, c.idx);
        return true;
      }
    }
    if (c.serveDir === 0) {
      if (this.qUp.get(L)?.length) c.serveDir = 1;
      else if (this.qDown.get(L)?.length) c.serveDir = -1;
      else return false;
      c.dir = c.serveDir;
      this.assign.delete(key(L, c.serveDir));
    }
    const q = (c.serveDir > 0 ? this.qUp : this.qDown).get(L);
    if (q && q.length) {
      if (c.riders.length >= this.def.capacity) {
        this.assign.set(key(L, c.serveDir), -1); // leftover people call another car
        return false;
      }
      const pid = q.shift()!;
      if (!q.length) (c.serveDir > 0 ? this.qUp : this.qDown).delete(L);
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
