/**
 * Visible dirt: coffee spills, litter and scuffed footprints on the floor of offices, shops,
 * lobbies, car parks and the metro. More dirt, more marks. Drawn only when zoomed in.
 * Marks are placed from a seed per room, so the same spill stays put until it's cleaned.
 */
import * as THREE from 'three';
import { BALANCE } from '../data/balance';
import { getsDirty } from '../data/cleaning';
import { isHall } from '../data/rooms';
import { hash } from '../sim/rng';
import type { World } from '../sim/world';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M;
/** Dirt points per mark, and the most marks per 4 tiles of floor. */
const PER_MARK = 9, MAX_PER_4_TILES = 9;
const MAX = 1200;

type Painter = (c: CanvasRenderingContext2D, s: number) => void;

/** Three kinds of mark, painted once into small canvas textures. */
const PAINT: Painter[] = [
  // a coffee or drink spill
  (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s * 0.46);
    g.addColorStop(0, 'rgba(62,38,18,0.9)'); g.addColorStop(0.7, 'rgba(72,46,24,0.7)'); g.addColorStop(1, 'rgba(72,46,24,0)');
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2, r = s * (0.3 + 0.12 * Math.sin(i * 2.7) + 0.05 * Math.cos(i * 5.1));
      const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.fill();
    c.fillStyle = 'rgba(60,38,20,0.6)';
    c.beginPath(); c.arc(s * 0.8, s * 0.25, s * 0.05, 0, 7); c.arc(s * 0.15, s * 0.7, s * 0.035, 0, 7); c.fill();
  },
  // litter: a crumpled wrapper, a cup and some crumbs
  (c, s) => {
    c.fillStyle = 'rgba(235,235,225,0.95)';
    c.beginPath(); c.moveTo(s * 0.2, s * 0.3); c.lineTo(s * 0.42, s * 0.22); c.lineTo(s * 0.48, s * 0.45); c.lineTo(s * 0.3, s * 0.52); c.closePath(); c.fill();
    c.fillStyle = 'rgba(200,60,50,0.95)';
    c.beginPath(); c.ellipse(s * 0.7, s * 0.62, s * 0.13, s * 0.08, 0.6, 0, 7); c.fill();
    c.fillStyle = 'rgba(120,90,50,0.8)';
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(s * (0.3 + 0.4 * hash(i * 3.1)), s * (0.6 + 0.3 * hash(i * 7.7)), s * 0.015, 0, 7); c.fill(); }
  },
  // scuffed footprints
  (c, s) => {
    c.fillStyle = 'rgba(45,40,36,0.7)';
    for (let i = 0; i < 4; i++) {
      const x = s * (0.2 + i * 0.2), y = s * (i % 2 ? 0.38 : 0.6);
      c.beginPath(); c.ellipse(x, y, s * 0.07, s * 0.035, 0.1, 0, 7); c.fill();
      c.beginPath(); c.ellipse(x + s * 0.09, y, s * 0.03, s * 0.03, 0, 0, 7); c.fill();
    }
  },
];

function texture(paint: Painter): THREE.CanvasTexture {
  const s = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  paint(cv.getContext('2d')!, s);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const SPIN = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export class DirtFx {
  private meshes: THREE.InstancedMesh[];
  private timer = 0;

  constructor(parent: THREE.Object3D) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.meshes = PAINT.map((p) => {
      const mat = new THREE.MeshStandardMaterial({ map: texture(p), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
      const m = new THREE.InstancedMesh(geo, mat, MAX);
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = 2;
      parent.add(m);
      return m;
    });
  }

  /** Redraw the marks every half second of real time (dirt changes slowly). */
  update(w: World, dt: number, show: boolean) {
    for (const m of this.meshes) m.visible = show;
    if (!show) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    const n = [0, 0, 0];
    const add = (seed: number, x0: number, x1: number, level: number, k: number, hallOnly = false) => {
      const v = Math.floor(hash(seed * 3 + k) * 3);
      if (n[v] >= MAX) return;
      const x = x0 + 0.5 + hash(seed * 7 + k * 13) * Math.max(0.1, x1 - x0 - 1);
      if (hallOnly) { const r = w.roomAt(level, Math.floor(x / T)); if (!r || !isHall(r.kind) || w.transportAt(level, Math.floor(x / T))) return; }
      const z = -0.5 - hash(seed * 11 + k * 5) * 2.6; // the front of the room, where furniture doesn't hide it
      const size = 0.7 + hash(seed * 17 + k) * (v === 0 ? 0.8 : 0.45);
      SPIN.setFromAxisAngle(UP, hash(seed * 19 + k) * Math.PI * 2);
      tmpQ.copy(SPIN).multiply(FLAT);
      tmpM.compose(tmpV.set(x, level * F + 0.03, z), tmpQ, tmpS.set(size, size, 1));
      this.meshes[v].setMatrixAt(n[v]++, tmpM);
    };
    for (const r of w.rooms.values()) {
      if (isHall(r.kind) || !getsDirty(r.kind)) continue;
      const marks = Math.min(Math.round(MAX_PER_4_TILES * r.w / 4), Math.floor((r.dirt ?? 0) / PER_MARK * Math.max(1, r.w / 6)));
      for (let k = 0; k < marks; k++) add(r.id, r.x * T, (r.x + r.w) * T, r.level, k);
    }
    for (const [level, d] of w.hallDirt) {
      const s = w.strips.get(level);
      if (!s || d < PER_MARK) continue;
      const tiles = s.x1 - s.x0;
      const marks = Math.min(Math.round(MAX_PER_4_TILES * tiles / 4), Math.floor((d / PER_MARK) * Math.max(1, tiles / 8)));
      for (let k = 0; k < marks; k++) add(9_000_000 + level, s.x0 * T, s.x1 * T, level, k, true);
    }
    this.meshes.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; });
  }
}
