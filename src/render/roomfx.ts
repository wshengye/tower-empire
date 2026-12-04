/**
 * Visual feedback for what is happening in each room:
 *  - lights follow the people inside: homes go dark when everyone is out, dim to a night-light
 *    while residents sleep; offices light up as workers arrive and go dark when the last one leaves
 *  - shops, cafés and restaurants roll down a shutter and show CLOSED after hours, OPEN while trading
 *  - empty rooms show FOR LEASE, or NOT LEASING if the player has taken them off the market
 *  - sleeping homes get a few drifting "z"s when zoomed in
 *  - shops, cafés and restaurants with a tenant (or your house brand) show its name on a fascia sign
 *    over the shopfront, in its colours and lettering, with any Brass Spoons it holds (data/brands.ts)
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

// ───────────────────────── brand signs ─────────────────────────
const BRAND_H = 0.56;
const PX = 128;
const FONTS: Record<string, string> = {
  bold: '800 {s}px system-ui, -apple-system, Segoe UI, sans-serif',
  clean: '600 {s}px system-ui, -apple-system, Segoe UI, sans-serif',
  serif: '600 {s}px Georgia, "Times New Roman", serif',
  script: 'italic 600 {s}px Georgia, "Times New Roman", serif',
};

/** A fascia sign: the brand's name in its lettering and colours, at most `maxM` metres wide. Returns the texture and its width in metres. */
function brandTexture(text: string, bg: string, fg: string, style: string, spoons: number, maxM: number): { tex: THREE.CanvasTexture; wM: number } {
  const label = style === 'bold' ? text.toUpperCase() : text;
  const h = Math.round(BRAND_H * PX);
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d')!;
  let size = Math.round(h * 0.56);
  const spaced = style === 'serif' || style === 'bold';
  const measure = () => {
    c.font = FONTS[style].replace('{s}', String(size));
    if ('letterSpacing' in c) (c as unknown as { letterSpacing: string }).letterSpacing = spaced ? `${Math.round(size * 0.06)}px` : '0px';
    return c.measureText(label).width;
  };
  const spoonW = spoons ? spoons * h * 0.42 + h * 0.2 : 0;
  const pad = h * 0.45;
  let tw = measure();
  const maxPx = Math.max(h * 2, maxM * PX);
  while (tw + spoonW + pad * 2 > maxPx && size > h * 0.3) { size -= 2; tw = measure(); }
  const wPx = Math.min(maxPx, Math.ceil(tw + spoonW + pad * 2));
  cv.width = wPx; cv.height = h;
  c.fillStyle = bg;
  c.beginPath(); c.roundRect(2, 2, wPx - 4, h - 4, style === 'script' || style === 'serif' ? h * 0.08 : h * 0.18); c.fill();
  c.strokeStyle = style === 'script' ? fg : 'rgba(255,255,255,0.3)'; c.lineWidth = style === 'script' ? 2 : 3; c.stroke();
  measure(); // the resize reset the context
  c.fillStyle = fg;
  c.textAlign = 'left'; c.textBaseline = 'middle';
  const x0 = (wPx - tw - spoonW) / 2;
  c.fillText(label, x0, h * 0.54);
  if (spoons) {
    c.font = `${Math.round(h * 0.42)}px system-ui, sans-serif`;
    c.fillText('🥄'.repeat(spoons), x0 + tw + h * 0.2, h * 0.54);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, wM: wPx / PX };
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
  /** One sign per branded venue, redrawn only when its name, look or spoons change. */
  private brandSigns = new Map<number, { key: string; mesh: THREE.Mesh; wM: number }>();
  private plane = new THREE.PlaneGeometry(1, 1);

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
    const branded = new Set<number>();
    for (const { r, mood } of list) {
      if (mood.sign) { const a = bySign.get(mood.sign) ?? []; a.push(r); bySign.set(mood.sign, a); }
      if (r.brand && r.status !== 'vacant' && isVenue(r.kind)) { this.brandSign(r); branded.add(r.id); }
      if (isVenue(r.kind)) this.venues.push({ r, target: mood.shutter });
      if (mood.sleeping) this.sleepers.push(r);
    }
    for (const [k, mesh0] of this.signs) {
      const rooms = bySign.get(k) ?? [];
      const mesh = this.grow(mesh0, rooms.length);
      this.signs.set(k, mesh);
      const w = SIGNS[k].w;
      rooms.forEach((r, i) => {
        if (branded.has(r.id)) {
          // under the brand's fascia: a smaller OPEN / CLOSED tag by the door
          const sc = 0.7;
          tmpM.compose(tmpV.set((r.x + r.w) * T - (w * sc) / 2 - 0.3, r.level * F + ROOM_H - 1.02, 0.07), tmpQ.identity(), tmpS.set(w * sc, SIGN_H * sc, 1));
        } else tmpM.compose(tmpV.set((r.x + r.w / 2) * T, r.level * F + ROOM_H - 0.45, 0.07), tmpQ.identity(), tmpS.set(w, SIGN_H, 1));
        mesh.setMatrixAt(i, tmpM);
      });
      mesh.count = rooms.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    // signs of tenants who left, or rooms that are gone
    for (const [id, s] of this.brandSigns) if (!branded.has(id)) { this.group.remove(s.mesh); (s.mesh.material as THREE.MeshBasicMaterial).map?.dispose(); (s.mesh.material as THREE.Material).dispose(); this.brandSigns.delete(id); }
    // forget shutters of rooms that are gone
    const ids = new Set(this.venues.map((v) => v.r.id));
    for (const id of this.shutterNow.keys()) if (!ids.has(id)) this.shutterNow.delete(id);
    for (const v of this.venues) if (!this.shutterNow.has(v.r.id)) this.shutterNow.set(v.r.id, v.target);
  }

  /** Make (or move) a venue's brand fascia over its shopfront. */
  private brandSign(r: Room) {
    const b = r.brand!;
    const maxM = r.w * T - 0.5;
    const key = `${b.name}|${b.bg}|${b.fg}|${b.style}|${b.spoons ?? 0}|${maxM}`;
    let s = this.brandSigns.get(r.id);
    if (!s || s.key !== key) {
      if (s) { this.group.remove(s.mesh); (s.mesh.material as THREE.MeshBasicMaterial).map?.dispose(); (s.mesh.material as THREE.Material).dispose(); }
      const { tex, wM } = brandTexture(b.name, b.bg, b.fg, b.style, b.spoons ?? 0, maxM);
      const mesh = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
      mesh.renderOrder = 3; mesh.frustumCulled = false;
      this.group.add(mesh);
      s = { key, mesh, wM };
      this.brandSigns.set(r.id, s);
    }
    s.mesh.position.set((r.x + r.w / 2) * T, r.level * F + ROOM_H - 0.36, 0.08);
    s.mesh.scale.set(s.wM, BRAND_H, 1);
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
