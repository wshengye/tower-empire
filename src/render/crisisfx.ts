/**
 * Emergencies on the tower: flames, smoke and an orange glow for a fire; water pouring through
 * the ceiling and a spreading puddle for a burst pipe; and a pulsing warning icon over every
 * emergency (it grows as you zoom out, so you can always find it).
 * The jammed lift's flashing cabin and the power cut's dark rooms are drawn in tower.ts.
 */
import * as THREE from 'three';
import { BALANCE } from '../data/balance';
import { EMERGENCY_DEFS, type CrisisKind } from '../data/emergencies';
import { intensity } from '../sim/emergencies';
import { MIN } from '../sim/time';
import { hash } from '../sim/rng';
import type { Room } from '../sim/types';
import type { World } from '../sim/world';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M;
const ROOM_H = F - BALANCE.SLAB_M;

function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  paint(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A cartoon flame: three orange tongues, a yellow middle and a pale core. */
const flameTex = () => canvasTexture(64, 128, (c) => {
  const tongue = (cx: number, top: number, w: number, base: number) => {
    const mid = top + (base - top) * 0.4;
    c.beginPath();
    c.moveTo(cx, top);
    c.bezierCurveTo(cx + w * 0.35, mid, cx + w, base - w * 0.9, cx + w * 0.75, base - 6);
    c.bezierCurveTo(cx + w * 0.4, base + 2, cx - w * 0.4, base + 2, cx - w * 0.75, base - 6);
    c.bezierCurveTo(cx - w, base - w * 0.9, cx - w * 0.35, mid, cx, top);
    c.fill();
  };
  const grad = (a: string, b: string) => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, a); g.addColorStop(0.45, b); g.addColorStop(1, b); return g; };
  c.fillStyle = grad('rgba(230,60,20,0.2)', 'rgba(245,95,25,0.95)');
  tongue(32, 4, 26, 124); tongue(17, 44, 14, 124); tongue(47, 36, 14, 124);
  c.fillStyle = grad('rgba(255,170,40,0.3)', 'rgba(255,190,60,1)');
  tongue(32, 40, 17, 122);
  c.fillStyle = 'rgba(255,245,200,0.95)';
  tongue(32, 82, 9, 120);
});
const smokeTex = () => canvasTexture(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.6, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});
const dropTex = () => canvasTexture(16, 64, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(70,140,225,0)'); g.addColorStop(0.5, 'rgba(70,140,225,0.85)'); g.addColorStop(1, 'rgba(150,200,250,1)');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(8, 34, 5, 30, 0, 0, 7); c.fill();
});
const puddleTex = () => canvasTexture(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(90,150,210,0.75)'); g.addColorStop(0.75, 'rgba(90,150,210,0.55)'); g.addColorStop(1, 'rgba(90,150,210,0)');
  c.fillStyle = g;
  c.beginPath();
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI * 2, r = 50 + 9 * Math.sin(i * 2.3) + 5 * Math.cos(i * 4.1);
    if (i) c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); else c.moveTo(64 + r, 64);
  }
  c.fill();
});
/** Round warning badge with the emergency's emoji. */
const iconTex = (emoji: string) => canvasTexture(128, 128, (c) => {
  c.fillStyle = 'rgba(16,18,24,0.88)';
  c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill();
  c.lineWidth = 9; c.strokeStyle = '#ef4444';
  c.beginPath(); c.arc(64, 64, 54, 0, 7); c.stroke();
  c.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(emoji, 64, 70);
});

/** A pool of flat quads facing the camera's side of the tower, each with its own material (for fading). */
class Pool {
  private meshes: THREE.Mesh[] = [];
  private used = 0;
  constructor(parent: THREE.Object3D, n: number, mat: THREE.Material, order: number, flat = false) {
    const geo = new THREE.PlaneGeometry(1, 1);
    if (flat) geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat.clone());
      m.visible = false; m.frustumCulled = false; m.renderOrder = order;
      parent.add(m);
      this.meshes.push(m);
    }
  }
  begin() { this.used = 0; }
  next(): THREE.Mesh | null {
    const m = this.meshes[this.used];
    if (!m) return null;
    this.used++;
    m.visible = true;
    return m;
  }
  end() { for (let i = this.used; i < this.meshes.length; i++) this.meshes[i].visible = false; }
}
const opacity = (m: THREE.Mesh, v: number) => { (m.material as THREE.MeshBasicMaterial).opacity = v; };

export class CrisisFx {
  private group = new THREE.Group();
  private flames: Pool;
  private smoke: Pool;
  private drops: Pool;
  private puddles: Pool;
  private icons = new Map<CrisisKind, Pool>();
  /** One light, always in the scene (adding and removing lights recompiles every material). */
  private glow = new THREE.PointLight('#ff7a2a', 0, 18, 1.6);

  constructor(parent: THREE.Object3D) {
    parent.add(this.group);
    this.group.add(this.glow);
    const basic = (map: THREE.Texture, extra: THREE.MeshBasicMaterialParameters = {}) =>
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...extra });
    this.flames = new Pool(this.group, 48, basic(flameTex()), 6);
    this.smoke = new Pool(this.group, 90, basic(smokeTex(), { color: '#1c1c20' }), 7);
    this.drops = new Pool(this.group, 40, basic(dropTex()), 4);
    this.puddles = new Pool(this.group, 2, basic(puddleTex(), { polygonOffset: true, polygonOffsetFactor: -3 }), 3, true);
    for (const d of EMERGENCY_DEFS) this.icons.set(d.id, new Pool(this.group, 2, basic(iconTex(d.emoji), { depthTest: false }), 20));
  }

  update(w: World, t: number, dist: number) {
    const pools = [this.flames, this.smoke, this.drops, this.puddles, ...this.icons.values()];
    for (const p of pools) p.begin();
    let glow = 0;
    const near = dist < 340;
    for (const c of w.incidents.crises) {
      const k = intensity(w, c);
      const r = c.roomId !== undefined ? w.rooms.get(c.roomId) : undefined;
      if (c.kind === 'fire' && r) {
        if (near) this.fire(r, k, t, c.id);
        if (near && c.choice !== undefined && !c.crew) this.sprinklers(r, t, c.id);
        glow = k;
        this.glow.position.set((r.x + r.w / 2) * T, r.level * F + 1.6, -1.5);
      }
      if (c.kind === 'pipe' && r && near) this.leak(r, k, t, c.id, (w.t - c.start) / MIN);
      // the warning badge: over the room, on the jammed car, or at the switchboard
      let x = c.work.x, y = c.work.level * F + ROOM_H - 0.5, onCar = false;
      if (r) x = (r.x + r.w / 2) * T;
      if (c.kind === 'lift') {
        const b = c.bank !== undefined ? w.banks.get(c.bank) : undefined;
        const car = b?.cars[c.car ?? 0];
        if (b && car) { x = b.carX(car.idx); y = car.pos * F + ROOM_H * 0.75; onCar = true; }
      }
      const m = this.icons.get(c.kind)?.next();
      if (m) {
        const size = Math.max(1.5, dist * 0.032) * (1 + 0.08 * Math.sin(t * 5));
        // rooms: sits on the ceiling line; the jammed car: right on the cabin, so it never drifts onto the next floor
        m.position.set(x, y + (onCar ? 0 : size * 0.5) + Math.sin(t * 3) * 0.1 * size, 1.2);
        m.scale.set(size, size, 1);
      }
    }
    this.glow.intensity = glow > 0 ? (60 + 25 * Math.sin(t * 13) + 15 * Math.sin(t * 7.3)) * glow : 0;
    for (const p of pools) p.end();
  }

  /** Flames along the kitchen at the back of the room; smoke rising to the ceiling and rolling out the front. */
  private fire(r: Room, k: number, t: number, id: number) {
    const x0 = r.x * T + 0.6, x1 = (r.x + r.w) * T - 0.6, y = r.level * F;
    const n = Math.min(12, Math.max(3, Math.round(r.w * 1.2)));
    for (let i = 0; i < n; i++) {
      const m = this.flames.next();
      if (!m) break;
      const h = hash(id * 13 + i);
      const flick = 0.78 + 0.18 * Math.sin(t * (8 + h * 6) + i * 1.7) + 0.08 * Math.sin(t * 23 + i * 3.1);
      const s = (1.0 + h * 0.6) * (0.35 + 0.65 * k) * flick;
      m.position.set(x0 + (x1 - x0) * ((i + 0.5) / n) + (h - 0.5) * 0.5, y + 0.02 + s * 0.95, -1.4 - hash(id * 7 + i) * 1.4);
      m.scale.set(s * 1.05, s * 1.9, 1);
      opacity(m, 0.7 + 0.3 * k);
    }
    const ns = n * 3;
    for (let i = 0; i < ns; i++) {
      const m = this.smoke.next();
      if (!m) break;
      const P = 3 + hash(i * 3 + id) * 1.8;
      const f = (t / P + hash(i * 11 + id)) % 1;
      const sx = x0 + (x1 - x0) * hash(i * 5 + id * 3);
      let py: number, pz: number;
      if (f < 0.45) { const g = f / 0.45; py = y + 1.4 + g * (ROOM_H - 2.1); pz = -1.8 + g * 0.8; }
      else { const g = (f - 0.45) / 0.55; py = y + ROOM_H - 0.7 + g * 0.5; pz = -1 + g * 3; }
      m.position.set(sx + Math.sin(f * 6 + i) * 0.4, py, pz);
      const s = (1 + f * 2.2) * (0.5 + 0.5 * k);
      m.scale.set(s, s, 1);
      opacity(m, Math.min(1, f / 0.12) * Math.min(1, (1 - f) * 1.6) * k);
    }
  }

  /** Sprinklers: fine water falling across the room. */
  private sprinklers(r: Room, t: number, id: number) {
    const x0 = r.x * T + 0.5, x1 = (r.x + r.w) * T - 0.5, y = r.level * F;
    const n = Math.min(30, Math.round(r.w * 3));
    for (let i = 0; i < n; i++) {
      const m = this.drops.next();
      if (!m) return;
      const f = (t / 0.55 + hash(i * 7 + id)) % 1;
      m.position.set(x0 + (x1 - x0) * hash(i * 13 + id), y + ROOM_H - 0.2 - f * (ROOM_H - 0.3), -0.8 - hash(i * 3 + id) * 2.4);
      m.scale.set(0.07, 0.36, 1);
      opacity(m, 0.8);
    }
  }

  /** Water dripping and pouring from the ceiling, and a puddle that spreads the longer it runs. */
  private leak(r: Room, k: number, t: number, id: number, minutes: number) {
    const x0 = r.x * T, x1 = (r.x + r.w) * T, y = r.level * F;
    const cx = x0 + (x1 - x0) * (0.3 + 0.4 * hash(id * 5));
    const cols = 3, per = 6;
    for (let col = 0; col < cols; col++) {
      const x = cx + (col - 1) * 0.9 + (hash(id + col) - 0.5) * 0.3;
      const z = -1.6 - col * 0.7;
      const P = col === 0 ? 0.35 : 0.7; // the middle one pours, the others drip
      for (let i = 0; i < per; i++) {
        if (col !== 0 && i >= per * k) break;
        const m = this.drops.next();
        if (!m) return;
        const f = (t / P + i / per + hash(col * 7 + id)) % 1;
        m.position.set(x + (col === 0 ? Math.sin(t * 9 + i) * 0.04 : 0), y + ROOM_H - 0.1 - f * (ROOM_H - 0.15), z);
        m.scale.set(col === 0 ? 0.16 : 0.09, col === 0 ? 0.7 : 0.35, 1);
        opacity(m, 0.8 * (0.4 + 0.6 * k));
      }
    }
    const m = this.puddles.next();
    if (m) {
      const s = Math.min((x1 - x0) * 0.85, 1.2 + minutes * 0.06);
      m.position.set(cx, y + 0.03, -2.3);
      m.scale.set(s, 1, Math.min(3.2, s * 0.6));
      opacity(m, 0.4 + 0.5 * k);
    }
  }
}
