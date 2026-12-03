/**
 * Connects the game to the sound engine in src/audio:
 *  - every frame it tells the music and ambience what the tower is doing (time of day, crowd, zoom …)
 *  - it listens to the tower for things worth hearing: a lift arriving, a train pulling in,
 *    shutters going up or down, tenants moving in or out, warnings and star rank-ups
 *
 * Sounds from inside the tower only play for what's on screen and close enough, panned left or
 * right by where they happen, and rate-limited so a busy tower at 4× doesn't turn into noise.
 * Tweakables are in HEAR below.
 */
import * as THREE from 'three';
import { audio, type Sfx } from './audio';
import { BALANCE } from './data/balance';
import { ROOMS, isVenue } from './data/rooms';
import type { Renderer } from './render/renderer';
import { hourOf } from './sim/time';
import * as seasons from './sim/seasons';
import type { DayStats, Notice } from './sim/types';
import type { World } from './sim/world';

const HEAR = {
  /** Camera distance (m) past which sounds from inside the tower stop. */
  maxDist: 230,
  /** Positional sounds allowed per second (a short burst can use up to this many at once). */
  perSecond: 3,
  /** People on screen that count as a full crowd for the crowd ambience. */
  fullCrowd: 90,
  /** How often rooms are checked for shutters and tenants moving (seconds). */
  scanEvery: 0.4,
};

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M;
const RANK: Partial<Record<Sfx, number>> = { notice: 1, cash: 1, warning: 2, starUp: 3 };
const tmp = new THREE.Vector3();

export class AudioBridge {
  private world: World | null = null;
  private cars = new Map<number, string>();
  private trains = new Map<number, string>();
  private status = new Map<number, string>();
  private open = new Map<number, boolean>();
  private budget = HEAR.perSecond;
  private scanT = 0;
  /** The most important tower-wide sound this frame (several notices at once make one sound). */
  private pending: Sfx | null = null;
  private recentMoveIn = 0;

  constructor(private r: Renderer) {}

  /** A tower event (from World.on) that might make a sound. */
  onWorldEvent(type: string, payload: unknown) {
    if (type === 'starUp') this.queue('starUp');
    else if (type === 'event' && (payload as { crisis?: number }).crisis !== undefined) this.queue('warning');
    else if (type === 'notice') {
      const n = payload as Notice;
      if (n.level === 'warn' || n.level === 'bad') this.queue('warning');
      else if (n.level === 'good' && performance.now() - this.recentMoveIn > 1500) this.queue('notice');
    } else if (type === 'dayEnd') {
      const s = payload as DayStats;
      if (s.income > s.expenses) this.queue('cash');
    }
  }

  private queue(s: Sfx) {
    if (!this.pending || (RANK[s] ?? 0) > (RANK[this.pending] ?? 0)) this.pending = s;
  }

  /** Call once per frame after the world has advanced. */
  frame(w: World, dt: number, paused: boolean, speed: number) {
    const r = this.r;
    const crowd = Math.min(1, r.tower.visiblePeople / HEAR.fullCrowd);
    const wx = seasons.weather(w);
    const rain = wx === 'storm' ? 1 : wx === 'rain' ? 0.6 : 0;
    audio.update({ hour: hourOf(w.t), night: r.night, paused, speed: speed || 1, population: w.population, stars: w.stars, zoom: r.dist, crowd, underground: r.target.y < -2, rain }, dt);

    if (w !== this.world) { this.world = w; this.cars.clear(); this.trains.clear(); this.status.clear(); this.open.clear(); this.pending = null; }
    this.budget = Math.min(HEAR.perSecond, this.budget + dt * HEAR.perSecond);

    // lifts: a ding when a car stops and opens its doors
    for (const [id, b] of w.banks) {
      for (const c of b.cars) {
        const key = id * 16 + c.idx, prev = this.cars.get(key);
        if (prev === c.state) continue;
        this.cars.set(key, c.state);
        if (prev === 'move' && c.state === 'doors') this.spatial('liftDing', b.carX(c.idx), c.pos * F + 2, 0.8);
      }
    }
    // metro: a train pulling in
    for (const [id, st] of w.trains) {
      const prev = this.trains.get(id);
      if (prev === st.phase) continue;
      this.trains.set(id, st.phase);
      const room = w.rooms.get(id);
      if (room && prev !== undefined && st.phase === 'in') this.spatial('train', (room.x + room.w / 2) * T, room.level * F + 2, 1);
    }
    // rooms: shutters and tenants
    this.scanT += dt;
    if (this.scanT >= HEAR.scanEvery) {
      this.scanT = 0;
      const h = hourOf(w.t);
      for (const room of w.rooms.values()) {
        const x = (room.x + room.w / 2) * T, y = room.level * F + 2;
        const prevStatus = this.status.get(room.id);
        if (prevStatus !== room.status) {
          this.status.set(room.id, room.status);
          if (prevStatus === 'vacant' && room.status !== 'vacant') { this.recentMoveIn = performance.now(); this.spatial('moveIn', x, y, 0.9); }
          else if (prevStatus !== undefined && prevStatus !== 'vacant' && room.status === 'vacant') this.spatial('moveOut', x, y, 0.9);
        }
        if (isVenue(room.kind)) {
          const hrs = ROOMS[room.kind].hours;
          const isOpen = room.status !== 'vacant' && !!hrs && h >= hrs[0] && h < hrs[1];
          const prevOpen = this.open.get(room.id);
          if (prevOpen !== isOpen) {
            this.open.set(room.id, isOpen);
            if (prevOpen !== undefined) this.spatial(isOpen ? 'open' : 'close', x, y, 0.7);
          }
        }
      }
    }
    if (this.pending) { audio.play(this.pending); this.pending = null; }
  }

  /** Play a sound from a point in the tower, if it's on screen and the camera is close enough. */
  private spatial(s: Sfx, x: number, y: number, vol: number) {
    const r = this.r;
    if (!audio.unlocked || r.dist > HEAR.maxDist || this.budget < 1) return;
    const p = r.worldToScreen(tmp.set(x, y, 0));
    const { w, h } = r.viewSize;
    if (p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) return;
    this.budget -= 1;
    const near = 1 - r.dist / HEAR.maxDist;
    audio.play(s, { pan: Math.max(-1, Math.min(1, (p.x / w) * 2 - 1)) * 0.8, volume: vol * (0.3 + 0.7 * near) });
  }
}
