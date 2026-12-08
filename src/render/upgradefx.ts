/**
 * What a room's upgrades look like (data/upgrades.ts `look`), drawn over its model:
 *  - plants:   potted plants by the front corners
 *  - lights:   warm pendant lights across the ceiling
 *  - screen:   a wall screen high on the back wall
 *  - art:      a framed picture on the back wall
 *  - neon:     a neon strip along the top of the back wall
 *  - tech:     an equipment rack with blinking lights, back right
 *  - canopy:   a fabric canopy on four poles over the space (outdoor rooms)
 *  - fountain: a round stone basin with a jet of water
 * Food halls (sim/neighbours.ts) get festoon lights strung along their front, across every member.
 * A room shows each look once, however many of its upgrades have it. All pieces are instanced, so
 * a tower full of upgrades costs a handful of draw calls.
 */
import * as THREE from 'three';
import { BALANCE } from '../data/balance';
import { upgradeById, type UpgradeLook } from '../data/upgrades';
import { hash } from '../sim/rng';
import type { Room } from '../sim/types';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, D = BALANCE.ROOM_DEPTH_M;
const ROOM_H = F - BALANCE.SLAB_M;
/** Back-wall props stand just in front of the wall. */
const BACK = -D + 0.4;

type PartKey = 'pot' | 'leaf' | 'cord' | 'bulb' | 'bezel' | 'screen' | 'frame' | 'canvas' | 'neon' | 'rack' | 'led' | 'canopy' | 'pole' | 'basin' | 'water' | 'jet' | 'wire' | 'festoon';

/** A food hall's span along one floor (tiles), for its festoon lights. */
export interface HallSpan { level: number; x0: number; x1: number }

const ART = ['#c8553d', '#2a7f7a', '#3d5a80', '#d08c2f', '#7b4b94', '#4f772d'];
const NEON = ['#ff3d9a', '#22d3ee', '#a855f7', '#fb923c'];
const FABRIC = ['#efe6d2', '#d9734e', '#3f8f8a', '#e2b44c'];

function parts(): Record<PartKey, { geo: THREE.BufferGeometry; mat: THREE.Material }> {
  const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
  const glow = (color: string, intensity: number) => new THREE.MeshStandardMaterial({ color: '#111', emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
  const tinted = () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
  const up = (g: THREE.BufferGeometry, y: number) => { g.translate(0, y, 0); return g; };
  return {
    pot: { geo: up(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 10), 0.21), mat: std('#a85c3b') },
    leaf: { geo: new THREE.IcosahedronGeometry(0.36, 0), mat: std('#4f8f4a', { flatShading: true }) },
    cord: { geo: up(new THREE.BoxGeometry(0.02, 1, 0.02), -0.5), mat: std('#222') },
    bulb: { geo: new THREE.SphereGeometry(0.13, 10, 8), mat: glow('#ffcf8a', 1.8) },
    bezel: { geo: new THREE.BoxGeometry(1, 1, 0.06), mat: std('#16181c', { roughness: 0.3 }) },
    screen: { geo: new THREE.PlaneGeometry(1, 1), mat: glow('#6fb8ff', 0.95) },
    frame: { geo: new THREE.BoxGeometry(1, 1, 0.05), mat: std('#5b4330') },
    canvas: { geo: new THREE.PlaneGeometry(1, 1), mat: tinted() },
    neon: { geo: new THREE.BoxGeometry(1, 0.1, 0.05), mat: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }) },
    rack: { geo: up(new THREE.BoxGeometry(0.6, 1.9, 0.5), 0.95), mat: std('#2c3138', { metalness: 0.4, roughness: 0.4 }) },
    led: { geo: new THREE.PlaneGeometry(0.42, 0.04), mat: new THREE.MeshBasicMaterial({ color: '#5dff8a', toneMapped: false }) },
    canopy: { geo: new THREE.BoxGeometry(1, 0.06, 1), mat: tinted() },
    pole: { geo: up(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), 0.5), mat: std('#3a3f45', { metalness: 0.5 }) },
    basin: { geo: up(new THREE.CylinderGeometry(0.72, 0.78, 0.36, 18), 0.18), mat: std('#b9b2a5') },
    water: { geo: up(new THREE.CylinderGeometry(0.64, 0.64, 0.03, 18), 0.34), mat: new THREE.MeshStandardMaterial({ color: '#3fa7d6', emissive: '#1d6f9e', emissiveIntensity: 0.35, roughness: 0.1, metalness: 0.2 }) },
    jet: { geo: up(new THREE.CylinderGeometry(0.03, 0.07, 0.8, 8), 0.4), mat: new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.6, roughness: 0.05 }) },
    wire: { geo: new THREE.BoxGeometry(1, 0.025, 0.025), mat: std('#1c1c1c') },
    festoon: { geo: new THREE.SphereGeometry(0.085, 8, 6), mat: new THREE.MeshBasicMaterial({ color: '#ffd38a', toneMapped: false }) },
  };
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const Z = new THREE.Vector3(0, 0, 1);

interface Put { m: THREE.Matrix4; color?: string }

export class UpgradeFx {
  group = new THREE.Group();
  private meshes = new Map<PartKey, THREE.InstancedMesh>();
  private defs = parts();
  private key = '';

  constructor(parent: THREE.Object3D) {
    parent.add(this.group);
    this.group.name = 'upgrades';
  }

  /** Which looks a room shows, from its installed upgrades. */
  static looksOf(r: Room): Set<UpgradeLook> {
    const out = new Set<UpgradeLook>();
    for (const id of r.upgrades ?? []) { const l = upgradeById(id)?.look; if (l) out.add(l); }
    return out;
  }

  /** Lay out every room's upgrade props (called when the rooms are redrawn; cheap when nothing changed). */
  rebuild(rooms: Iterable<Room>, halls: HallSpan[] = []) {
    const list: { r: Room; looks: Set<UpgradeLook> }[] = [];
    for (const r of rooms) {
      if (!r.upgrades?.length) continue;
      const looks = UpgradeFx.looksOf(r);
      if (looks.size) list.push({ r, looks });
    }
    const key = list.map(({ r, looks }) => `${r.id}:${r.x}:${r.level}:${r.w}:${[...looks].join(',')}`).join('|') + '#' + halls.map((h) => `${h.level}:${h.x0}:${h.x1}`).join('|');
    if (key === this.key) return;
    this.key = key;
    const out = new Map<PartKey, Put[]>();
    const put = (k: PartKey, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, color?: string, rz = 0) => {
      tmpM.compose(tmpV.set(x, y, z), rz ? tmpQ.setFromAxisAngle(Z, rz) : tmpQ.identity(), tmpS.set(sx, sy, sz));
      let a = out.get(k); if (!a) { a = []; out.set(k, a); }
      a.push({ m: tmpM.clone(), color });
    };
    for (const { r, looks } of list) {
      const x0 = r.x * T, x1 = (r.x + r.w) * T, W = x1 - x0, y0 = r.level * F, h = Math.floor(hash(r.id) * 997);
      const mid = (x0 + x1) / 2;
      if (looks.has('plants')) {
        const spots = W >= 3 ? [x0 + 0.5, x1 - 0.5] : [x1 - 0.5];
        for (const x of spots) { put('pot', x, y0, -0.9); put('leaf', x, y0 + 0.72, -0.9, 1, 1.15, 1); }
      }
      if (looks.has('lights')) {
        const n = Math.max(1, Math.floor(W / 2.4));
        for (let i = 0; i < n; i++) {
          const x = x0 + (W * (i + 0.5)) / n;
          put('cord', x, y0 + ROOM_H, -2.6, 1, 0.45, 1);
          put('bulb', x, y0 + ROOM_H - 0.55, -2.6);
        }
      }
      if (looks.has('screen')) {
        const sw = Math.min(2.2, W * 0.4), sh = Math.min(1.1, sw * 0.56);
        put('bezel', mid, y0 + 2.25, BACK, sw + 0.12, sh + 0.12, 1);
        put('screen', mid, y0 + 2.25, BACK + 0.035, sw, sh, 1);
      }
      if (looks.has('art') && !(looks.has('screen') && W < 6)) {
        const x = x0 + W * 0.24;
        put('frame', x, y0 + 2.15, BACK, 1.1, 0.8, 1);
        put('canvas', x, y0 + 2.15, BACK + 0.03, 0.95, 0.65, 1, ART[h % ART.length]);
      }
      if (looks.has('neon')) put('neon', mid, y0 + ROOM_H - 0.95, -D + 0.8, Math.max(0.6, W - 0.8), 1, 1, NEON[h % NEON.length]);
      if (looks.has('tech')) {
        const x = x1 - 0.6;
        put('rack', x, y0, -D + 0.6);
        for (let i = 0; i < 4; i++) put('led', x, y0 + 0.5 + i * 0.36, -D + 0.6 + 0.26);
      }
      if (looks.has('canopy')) {
        const cz = -3.6, cd = 4.6, cy = y0 + 3.0;
        put('canopy', mid, cy, cz, Math.max(1, W - 0.4), 1, cd, FABRIC[h % FABRIC.length]);
        for (const x of [x0 + 0.3, x1 - 0.3]) for (const z of [cz - cd / 2 + 0.1, cz + cd / 2 - 0.1]) put('pole', x, y0, z, 1, 3, 1);
      }
      if (looks.has('fountain')) {
        const x = W >= 6 ? x0 + W * 0.66 : mid;
        put('basin', x, y0, -3.8); put('water', x, y0, -3.8); put('jet', x, y0 + 0.35, -3.8);
      }
    }
    // food halls: a sagging string of warm bulbs along the front, hung every few metres
    for (const hl of halls) {
      const x0 = hl.x0 * T + 0.3, x1 = hl.x1 * T - 0.3, top = hl.level * F + ROOM_H - 0.2, z = -0.7;
      const spans = Math.max(1, Math.round((x1 - x0) / 4)), sw = (x1 - x0) / spans, sag = 0.38;
      const yAt = (x: number) => { const t = ((x - x0) % sw) / sw; return top - sag * Math.sin(Math.PI * t); };
      const step = sw / 6;
      for (let i = 0; i < spans * 6; i++) {
        const a = x0 + i * step, b = a + step, ya = yAt(a), yb = i % 6 === 5 ? top : yAt(b);
        put('wire', (a + b) / 2, (ya + yb) / 2, z, Math.hypot(b - a, yb - ya), 1, 1, undefined, Math.atan2(yb - ya, b - a));
        put('festoon', a + step / 2, (ya + yb) / 2 - 0.1, z);
      }
    }
    for (const k of Object.keys(this.defs) as PartKey[]) {
      const items = out.get(k) ?? [];
      let mesh = this.meshes.get(k);
      if (!mesh || mesh.instanceMatrix.count < items.length) {
        if (mesh) { this.group.remove(mesh); mesh.dispose(); }
        if (!items.length) { this.meshes.delete(k); continue; }
        mesh = new THREE.InstancedMesh(this.defs[k].geo, this.defs[k].mat, Math.max(8, items.length * 2));
        mesh.frustumCulled = false;
        mesh.castShadow = false; mesh.receiveShadow = k === 'canopy' || k === 'basin';
        this.meshes.set(k, mesh);
        this.group.add(mesh);
      }
      items.forEach((it, i) => {
        mesh!.setMatrixAt(i, it.m);
        if (it.color) mesh!.setColorAt(i, tmpC.set(it.color));
      });
      mesh.count = items.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Hidden once the glass front of the tower covers the rooms (far zoom). */
  setVisible(v: boolean) { this.group.visible = v; }
}
