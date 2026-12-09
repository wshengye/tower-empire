/**
 * Route planning. The building is a graph:
 *  - "hall" nodes: where you stand to use a transport on a given floor
 *  - "car" nodes: inside a lift at a given stop (rides link car nodes)
 * Walking between transports on the same floor links hall nodes.
 * There are two graphs: the public one (no Service Lifts) and the staff one (every transport;
 * guest lifts cost staff a little extra once there is a Service Lift, so they keep out of the way).
 * A search from one or more start points gives the cheapest trip (in sim seconds)
 * to any (floor, x) — used both to pick destinations and to build the legs of a trip.
 * Twin towers: on a floor split between two towers, people can only walk within one tower,
 * unless a Sky Bridge spans the open air between them (sim/floors.ts).
 */
import { BALANCE } from '../data/balance';
import { TRANSPORT } from '../data/transport';
import { MinHeap } from './heap';
import type { Leg } from './types';
import type { World } from './world';

const WALK = 0, STAIR = 1, BOARD = 2, RIDE = 3, ALIGHT = 4;

export interface Source { level: number; x: number; cost: number }

interface Edge { to: number; kind: number; cost: number }

export class RouteGraph {
  nTr: number[] = [];
  nLevel: number[] = [];
  nX: number[] = [];
  nCar: boolean[] = [];
  adj: Edge[][] = [];
  halls = new Map<number, number[]>();
  /** Floors split between twin towers with no bridge across: the middle of the open air (metres). */
  split = new Map<number, number>();

  /** Are these two points on a floor in different towers, with no way to walk across? */
  apart(level: number, xa: number, xb: number): boolean {
    const m = this.split.get(level);
    return m !== undefined && (xa < m) !== (xb < m);
  }

  private add(tr: number, level: number, x: number, car: boolean): number {
    const id = this.nTr.length;
    this.nTr.push(tr); this.nLevel.push(level); this.nX.push(x); this.nCar.push(car); this.adj.push([]);
    if (!car) {
      let a = this.halls.get(level);
      if (!a) { a = []; this.halls.set(level, a); }
      a.push(id);
    }
    return id;
  }
  private edge(a: number, b: number, kind: number, cost: number) { this.adj[a].push({ to: b, kind, cost }); }

  build(w: World, staff = false) {
    this.nTr = []; this.nLevel = []; this.nX = []; this.nCar = []; this.adj = []; this.halls.clear(); this.split.clear();
    const T = BALANCE.TILE_M;
    for (const [l, s] of w.strips) if (s.gap && !w.bridged(l)) this.split.set(l, (s.gap[0] + s.gap[1]) / 2 * T);
    const serviceLift = staff && [...w.transports.values()].some((tr) => TRANSPORT[tr.kind].staffOnly);
    for (const tr of w.transports.values()) {
      const def = TRANSPORT[tr.kind];
      if (def.staffOnly && !staff) continue;
      if (!def.isLift) {
        const xl = tr.x * T + 0.6, xr = (tr.x + tr.w) * T - 0.6;
        const a = this.add(tr.id, tr.bottom, xl, false);
        const b = this.add(tr.id, tr.top, xr, false);
        const esc = tr.kind === 'escalator';
        this.edge(a, b, STAIR, (esc ? BALANCE.ESCALATOR_S : BALANCE.STAIRS_UP_S) + 1.5);
        this.edge(b, a, STAIR, (esc ? BALANCE.ESCALATOR_S : BALANCE.STAIRS_DOWN_S) + 1);
      } else {
        const bank = w.banks.get(tr.id);
        if (!bank) continue;
        const cx = (tr.x + tr.w / 2) * T;
        let prevCar = -1, prevLevel = 0;
        for (const s of bank.stops) {
          const h = this.add(tr.id, s, cx, false);
          const c = this.add(tr.id, s, cx, true);
          this.edge(h, c, BOARD, serviceLift && !def.staffOnly ? BALANCE.STAFF_GUEST_LIFT_S : 0);
          this.edge(c, h, ALIGHT, def.doorS * 2 + 1);
          if (prevCar >= 0) {
            const travel = Math.abs(s - prevLevel) / def.speed + 0.7;
            this.edge(prevCar, c, RIDE, travel);
            this.edge(c, prevCar, RIDE, travel);
          }
          prevCar = c; prevLevel = s;
        }
      }
    }
    for (const ids of this.halls.values()) {
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          if (this.apart(this.nLevel[ids[i]], this.nX[ids[i]], this.nX[ids[j]])) continue;
          const d = Math.abs(this.nX[ids[i]] - this.nX[ids[j]]) / BALANCE.WALK_SPEED;
          this.edge(ids[i], ids[j], WALK, d);
          this.edge(ids[j], ids[i], WALK, d);
        }
      }
    }
  }

  /**
   * The cheapest trip from the sources to everywhere. `stay`: someone already queuing for a lift on a
   * floor uses their own expected wait for it (sim/people.ts rethink), not the usual estimate.
   */
  search(w: World, sources: Source[], stay?: { tr: number; level: number; wait: number }): RouteTree {
    const n = this.nTr.length;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const prevKind = new Int8Array(n);
    const src = new Int32Array(n).fill(-1);
    const heap = new MinHeap<number>();
    const ws = BALANCE.WALK_SPEED;
    sources.forEach((s, si) => {
      const ids = this.halls.get(s.level);
      if (!ids) return;
      for (const id of ids) {
        if (this.apart(s.level, s.x, this.nX[id])) continue;
        const c = s.cost + Math.abs(s.x - this.nX[id]) / ws;
        if (c < dist[id]) { dist[id] = c; src[id] = si; prev[id] = -1; heap.push(c, id); }
      }
    });
    while (heap.size) {
      const k = heap.peekKey();
      const u = heap.pop()!;
      if (k > dist[u] + 1e-9) continue;
      for (const e of this.adj[u]) {
        let c = e.cost;
        if (e.kind === BOARD) {
          const tr = this.nTr[e.to], level = this.nLevel[u];
          if (stay && stay.tr === tr && stay.level === level) c = stay.wait + e.cost;
          else { const b = w.banks.get(tr); c = (b ? b.estWait(level) : 1e6) + e.cost; }
        }
        const nd = dist[u] + c;
        if (nd < dist[e.to]) {
          dist[e.to] = nd; prev[e.to] = u; prevKind[e.to] = e.kind; src[e.to] = src[u];
          heap.push(nd, e.to);
        }
      }
    }
    return new RouteTree(this, sources, dist, prev, prevKind, src);
  }
}

export interface RouteHit { cost: number; node: number; si: number }

export class RouteTree {
  constructor(
    private g: RouteGraph,
    public sources: Source[],
    private dist: Float64Array,
    private prev: Int32Array,
    private prevKind: Int8Array,
    private src: Int32Array,
  ) {}

  costTo(level: number, x: number): RouteHit {
    let best = Infinity, node = -1, si = -1;
    const ws = BALANCE.WALK_SPEED;
    for (let i = 0; i < this.sources.length; i++) {
      const s = this.sources[i];
      if (s.level !== level || this.g.apart(level, s.x, x)) continue;
      const c = s.cost + Math.abs(s.x - x) / ws;
      if (c < best) { best = c; node = -1; si = i; }
    }
    const ids = this.g.halls.get(level);
    if (ids) {
      for (const id of ids) {
        const d = this.dist[id];
        if (d === Infinity || this.g.apart(level, this.g.nX[id], x)) continue;
        const c = d + Math.abs(this.g.nX[id] - x) / ws;
        if (c < best) { best = c; node = id; si = this.src[id]; }
      }
    }
    return { cost: best, node, si };
  }

  /** Legs to reach (level, x). Returns null if unreachable. */
  pathTo(level: number, x: number, hit?: RouteHit): { legs: Leg[]; origin: Source } | null {
    const h = hit ?? this.costTo(level, x);
    if (h.cost === Infinity || h.si < 0) return null;
    const g = this.g;
    const chain: number[] = [];
    for (let n = h.node; n >= 0; n = this.prev[n]) chain.push(n);
    chain.reverse();
    const legs: Leg[] = [];
    if (chain.length) {
      legs.push({ t: 'walk', level: g.nLevel[chain[0]], x: g.nX[chain[0]] });
      let boardLevel = 0;
      for (let i = 1; i < chain.length; i++) {
        const v = chain[i];
        switch (this.prevKind[v]) {
          case WALK: legs.push({ t: 'walk', level: g.nLevel[v], x: g.nX[v] }); break;
          case STAIR: legs.push({ t: 'stair', tr: g.nTr[v], from: g.nLevel[chain[i - 1]], to: g.nLevel[v] }); break;
          case BOARD: boardLevel = g.nLevel[v]; break;
          case ALIGHT: legs.push({ t: 'lift', tr: g.nTr[v], from: boardLevel, to: g.nLevel[v] }); break;
        }
      }
    }
    legs.push({ t: 'walk', level, x });
    // merge consecutive walks on the same level
    const out: Leg[] = [];
    for (const l of legs) {
      const last = out[out.length - 1];
      if (l.t === 'walk' && last && last.t === 'walk' && last.level === l.level) out[out.length - 1] = l;
      else out.push(l);
    }
    return { legs: out, origin: this.sources[h.si] };
  }
}
