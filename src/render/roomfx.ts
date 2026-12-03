/**
 * Visual feedback for what is happening in each room:
 *  - lights follow the people inside: homes go dark when everyone is out, dim to a night-light
 *    while residents sleep; offices light up as workers arrive and go dark when the last one leaves
 *  - shops, cafés and restaurants roll down a shutter and show CLOSED after hours, OPEN while trading
 *  - empty rooms show FOR LEASE, or NOT LEASING if the player has taken them off the market
 *  - sleeping homes get a few drifting "z"s when zoomed in
 */
import * as THREE from 'three';
import { BALANCE } from '../data/balance';
import { ROOMS, isFunctionRoom, isHome, isHotelRoom, isOperated, isOutdoor, isVenue } from '../data/rooms';
import { hash } from '../sim/rng';
import type { Room } from '../sim/types';
import { SLEEP } from './roomlife';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M;
const ROOM_H = F - BALANCE.SLAB_M;

export type Sign = 'lease' | 'unlisted' | 'open' | 'closed';
export interface RoomMood {
  /** Brightness of the room's lights, 0..1. */
  light: number;
  sleeping: boolean;
  sign: Sign | null;
  /** 1 = shutter fully down. */
  shutter: number;
}

const ALWAYS_ON: RoomMood = { light: 1, sleeping: false, sign: null, shutter: 0 };

export function isAsleepHour(h: number) { return h >= SLEEP.from || h < SLEEP.to; }

/**
 * What a room looks like right now, from its status, who is inside and the hour.
 * `trading` overrides the opening-hours check for shops (a business you run shuts when it is short-staffed).
 */
export function roomMood(r: Room, h: number, trading?: boolean): RoomMood {
  if (isHotelRoom(r.kind)) {
    // a hotel room is lit while guests are in, dim while they sleep, dark when empty
    const inside = r.inside ?? 0;
    if (inside === 0) return { light: 0.05, sleeping: false, sign: null, shutter: 0 };
    return isAsleepHour(h) ? { light: 0.14, sleeping: true, sign: null, shutter: 0 } : ALWAYS_ON;
  }
  // a function room is lit while guests are in, and dimmed (set up for the next event) otherwise
  if (isFunctionRoom(r.kind)) return (r.inside ?? 0) > 0 ? ALWAYS_ON : { light: 0.1, sleeping: false, sign: null, shutter: 0 };
  if (isOperated(r.kind)) return ALWAYS_ON;
  const venue = isVenue(r.kind);
  if (r.status === 'vacant') return { light: 0.03, sleeping: false, sign: r.closed ? 'unlisted' : 'lease', shutter: venue && r.closed && !isOutdoor(r.kind) ? 1 : 0 };
  const inside = r.inside ?? 0;
  if (venue) {
    const hrs = ROOMS[r.kind].hours;
    const open = trading ?? (!!hrs && h >= hrs[0] && h < hrs[1]);
    // an open-air place has no shutter to roll down
    return open ? { light: 1, sleeping: false, sign: 'open', shutter: 0 } : { light: 0.04, sleeping: false, sign: 'closed', shutter: isOutdoor(r.kind) ? 0 : 1 };
  }
  if (isHome(r.kind)) {
    if (inside === 0) return { light: 0.05, sleeping: false, sign: null, shutter: 0 };
    if (isAsleepHour(h)) return { light: 0.14, sleeping: true, sign: null, shutter: 0 };
    return ALWAYS_ON;
  }
  return { light: inside > 0 ? 1 : 0.06, sleeping: false, sign: null, shutter: 0 };
}

// ───────────────────────── sign textures ─────────────────────────
const SIGNS: Record<Sign, { text: string; bg: string; fg: string; w: number }> = {
  lease: { text: 'FOR LEASE', bg: '#0f5132', fg: '#d1fae5', w: 2.6 },
  unlisted: { text: 'NOT LEASING', bg: '#3f3f46', fg: '#e4e4e7', w: 2.9 },
  open: { text: 'OPEN', bg: '#1f2937', fg: '#fde68a', w: 1.3 },
  closed: { text: 'CLOSED', bg: '#7f1d1d', fg: '#fee2e2', w: 1.7 },
};
const SIGN_H = 0.62;

function textTexture(text: string, bg: string, fg: string, wM: number, hM: number) {
  const px = 128;
  const cv = document.createElement('canvas');
  cv.width = Math.round(wM * px); cv.height = Math.round(hM * px);
  const c = cv.getContext('2d')!;
  const r = cv.height * 0.22;
  c.fillStyle = bg;
  c.beginPath(); c.roundRect(2, 2, cv.width - 4, cv.height - 4, r); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3; c.stroke();
  c.fillStyle = fg;
  c.font = `700 ${Math.round(cv.height * 0.52)}px system-ui, -apple-system, Segoe UI, sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, cv.width / 2, cv.height * 0.54);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function zTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#c7d2fe';
  c.font = '700 54px system-ui, -apple-system, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('z', 32, 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const tmpM = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

export class RoomFx {
  group = new THREE.Group();
  private signs = new Map<Sign, THREE.InstancedMesh>();
  private shutterMesh: THREE.InstancedMesh;
  private zMesh: THREE.InstancedMesh;
  /** Shutter position per venue (animated toward the target). */
  private shutterNow = new Map<number, number>();
  private venues: { r: Room; target: number }[] = [];
  private sleepers: Room[] = [];

  constructor(parent: THREE.Object3D) {
    parent.add(this.group);
    const plane = new THREE.PlaneGeometry(1, 1);
    for (const k of Object.keys(SIGNS) as Sign[]) {
      const s = SIGNS[k];
      const mat = new THREE.MeshBasicMaterial({ map: textTexture(s.text, s.bg, s.fg, s.w, SIGN_H), transparent: true, toneMapped: false, depthWrite: false });
      const m = new THREE.InstancedMesh(plane, mat, 64);
      m.count = 0; m.frustumCulled = false; m.renderOrder = 3;
      this.group.add(m);
      this.signs.set(k, m);
    }
    // roller shutter: plane hanging from its top edge, with slats fixed in world space so it slides down
    const sg = new THREE.PlaneGeometry(1, 1);
    sg.translate(0.5, -0.5, 0);
    const sm = new THREE.MeshStandardMaterial({ color: '#8c939c', metalness: 0.55, roughness: 0.45, side: THREE.DoubleSide });
    sm.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vWy;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWy = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vWy;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.72 + 0.28 * smoothstep(0.08, 0.2, fract(vWy * 3.2));');
    };
    sm.customProgramCacheKey = () => 'shutter-v1';
    this.shutterMesh = new THREE.InstancedMesh(sg, sm, 64);
    this.shutterMesh.count = 0; this.shutterMesh.frustumCulled = false;
    this.group.add(this.shutterMesh);
    this.zMesh = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: zTexture(), transparent: true, depthWrite: false, toneMapped: false }), 64);
    this.zMesh.count = 0; this.zMesh.frustumCulled = false; this.zMesh.renderOrder = 3;
    this.group.add(this.zMesh);
  }

  private grow(m: THREE.InstancedMesh, need: number): THREE.InstancedMesh {
    if (need <= m.instanceMatrix.count) return m;
    const bigger = new THREE.InstancedMesh(m.geometry, m.material, Math.max(need, m.instanceMatrix.count * 2));
    bigger.count = 0; bigger.frustumCulled = false; bigger.renderOrder = m.renderOrder;
    this.group.remove(m); this.group.add(bigger);
    m.dispose();
    return bigger;
  }

  /** Called whenever rooms are redrawn: lay out signs and remember which rooms animate. */
  rebuild(list: { r: Room; mood: RoomMood }[]) {
    const bySign = new Map<Sign, Room[]>();
    this.venues = [];
    this.sleepers = [];
    for (const { r, mood } of list) {
      if (mood.sign) { const a = bySign.get(mood.sign) ?? []; a.push(r); bySign.set(mood.sign, a); }
      if (isVenue(r.kind)) this.venues.push({ r, target: mood.shutter });
      if (mood.sleeping) this.sleepers.push(r);
    }
    for (const [k, mesh0] of this.signs) {
      const rooms = bySign.get(k) ?? [];
      const mesh = this.grow(mesh0, rooms.length);
      this.signs.set(k, mesh);
      const w = SIGNS[k].w;
      rooms.forEach((r, i) => {
        tmpM.compose(tmpV.set((r.x + r.w / 2) * T, r.level * F + ROOM_H - 0.45, 0.07), tmpQ.identity(), tmpS.set(w, SIGN_H, 1));
        mesh.setMatrixAt(i, tmpM);
      });
      mesh.count = rooms.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    // forget shutters of rooms that are gone
    const ids = new Set(this.venues.map((v) => v.r.id));
    for (const id of this.shutterNow.keys()) if (!ids.has(id)) this.shutterNow.delete(id);
    for (const v of this.venues) if (!this.shutterNow.has(v.r.id)) this.shutterNow.set(v.r.id, v.target);
  }

  /** Per frame: roll shutters, float the z's. `dt` is real seconds, `t` an animation clock. */
  update(dt: number, t: number, showDetail: boolean) {
    let sm = this.grow(this.shutterMesh, this.venues.length);
    this.shutterMesh = sm;
    let n = 0;
    for (const v of this.venues) {
      let s = this.shutterNow.get(v.r.id) ?? v.target;
      s += (v.target - s) * Math.min(1, dt * 1.6);
      if (Math.abs(v.target - s) < 0.002) s = v.target;
      this.shutterNow.set(v.r.id, s);
      if (s < 0.01) continue;
      const r = v.r;
      tmpM.compose(tmpV.set(r.x * T + 0.12, r.level * F + ROOM_H - 0.02, 0.045), tmpQ.identity(), tmpS.set(r.w * T - 0.24, (ROOM_H - 0.06) * s, 1));
      sm.setMatrixAt(n++, tmpM);
    }
    sm.count = n;
    sm.instanceMatrix.needsUpdate = true;
    // z z z over sleeping homes
    const zs = showDetail ? this.sleepers.length * 3 : 0;
    const zm = this.grow(this.zMesh, zs);
    this.zMesh = zm;
    let k = 0;
    if (showDetail) {
      for (const r of this.sleepers) {
        for (let j = 0; j < 3; j++) {
          const ph = (t * 0.33 + j / 3 + hash(r.id) ) % 1;
          const size = 0.55 + j * 0.18;
          const sc = size * Math.sin(Math.PI * ph); // grow then fade out
          tmpM.compose(tmpV.set((r.x + r.w * 0.62) * T + ph * 1.1, r.level * F + 1.9 + ph * 1.3, 0.1), tmpQ.identity(), tmpS.set(sc, sc, 1));
          zm.setMatrixAt(k++, tmpM);
        }
      }
    }
    zm.count = k;
    zm.instanceMatrix.needsUpdate = true;
  }
}
