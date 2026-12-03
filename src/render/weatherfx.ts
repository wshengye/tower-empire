/**
 * The weather on screen: rain and snow falling in front of the tower, lightning in storms, snow lying
 * on the ground and the roofs, and festival lights strung along the lobby. The sky and leaves are
 * tinted by Environment (it reads `cloud` and `flash` from here). Weather itself comes from
 * sim/seasons.ts; this only draws it.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALANCE } from '../data/balance';
import { SEASONS, type Weather } from '../data/seasons';
import * as seasons from '../sim/seasons';
import type { World } from '../sim/world';
import { segsOf } from '../sim/floors';
import { needsSky } from '../data/rooms';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, WK = BALANCE.WALKWAY_M;

/** How overcast each kind of weather is: 0 = clear sky, 1 = dark storm clouds. */
const CLOUD: Record<Weather, number> = { clear: 0, cloudy: 0.45, rain: 0.65, storm: 0.85, heat: 0, snow: 0.5 };
/** Raindrops (storms use them all) and snowflakes. */
const RAIN = 1600, SNOW = 1400;

function dotTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.8)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export class WeatherFx {
  group = new THREE.Group();
  /** 0–1, eased toward today's weather so the sky doesn't snap at midnight. */
  cloud = 0;
  /** 0–1: a lightning flash fading out. */
  flash = 0;
  private time = 0;
  private nextFlash = 3;
  private rain: THREE.LineSegments;
  private rainPos: Float32Array;
  private rainSeed: Float32Array;
  private rainMat: THREE.LineBasicMaterial;
  private snow: THREE.Points;
  private snowPos: Float32Array;
  private snowSeed: Float32Array;
  private snowMat: THREE.PointsMaterial;
  private ground: THREE.Mesh;
  private groundMat: THREE.MeshStandardMaterial;
  private roofs: THREE.Mesh | null = null;
  private roofMat: THREE.MeshStandardMaterial;
  private roofKey = '';
  private bulbs: THREE.InstancedMesh | null = null;
  private bulbKey = '';

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    const seed = (n: number) => { const a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
    // rain: short slanted streaks
    this.rainSeed = seed(RAIN);
    this.rainPos = new Float32Array(RAIN * 6);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rainMat = new THREE.LineBasicMaterial({ color: '#c3d2e4', transparent: true, opacity: 0.38, depthWrite: false, fog: false });
    this.rain = new THREE.LineSegments(rg, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.rain.renderOrder = 5;
    // snow: soft round flakes drifting down
    this.snowSeed = seed(SNOW);
    this.snowPos = new Float32Array(SNOW * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.snowMat = new THREE.PointsMaterial({ color: '#ffffff', map: dotTexture(), transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true, fog: false });
    this.snow = new THREE.Points(sg, this.snowMat);
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    this.snow.renderOrder = 5;
    // snow lying on the ground (just above the paving; the ground-floor slab hides it under the lobby)
    this.groundMat = new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 0.95, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 4000), this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.set(0, -0.012, -2000 + WK - 0.05);
    this.ground.receiveShadow = true;
    this.ground.visible = false;
    this.roofMat = new THREE.MeshStandardMaterial({ color: '#f2f6fb', roughness: 0.9 });
    this.group.add(this.rain, this.snow, this.ground);
  }

  /** Each frame: real seconds since the last frame, and where the camera looks. */
  update(w: World, dt: number, target: THREE.Vector3, dist: number) {
    const wx = seasons.weather(w);
    this.time += dt;
    this.cloud += (CLOUD[wx] - this.cloud) * Math.min(1, dt * 0.6);
    // the box the rain and snow fall through: what's in view in front of the tower, scaled with the zoom
    const W = dist * 1.9, H = dist * 1.3, z0 = WK + 1, zd = Math.max(20, dist * 0.55);
    const raining = wx === 'rain' || wx === 'storm';
    this.rain.visible = raining;
    if (raining) {
      const n = wx === 'storm' ? RAIN : Math.round(RAIN * 0.6);
      const len = dist * 0.03, slant = dist * (wx === 'storm' ? 0.012 : 0.005), speed = wx === 'storm' ? 1.5 : 1.1;
      const p = this.rainPos, s = this.rainSeed;
      for (let i = 0; i < n; i++) {
        const fall = (s[i * 3 + 1] - this.time * speed * (0.85 + s[i * 3] * 0.3)) % 1;
        const x = target.x + (s[i * 3] - 0.5) * W, y = target.y + ((fall + 1) % 1 - 0.5) * H, z = z0 + s[i * 3 + 2] * zd;
        p.set([x, y, z, x + slant, y + len, z], i * 6);
      }
      this.rain.geometry.setDrawRange(0, n * 2);
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rainMat.opacity = wx === 'storm' ? 0.45 : 0.35;
    }
    this.snow.visible = wx === 'snow';
    if (this.snow.visible) {
      const p = this.snowPos, s = this.snowSeed;
      for (let i = 0; i < SNOW; i++) {
        const fall = (s[i * 3 + 1] - this.time * 0.07 * (0.7 + s[i * 3 + 2] * 0.6)) % 1;
        const sway = Math.sin(this.time * 0.9 + s[i * 3] * 40) * W * 0.008;
        p[i * 3] = target.x + (s[i * 3] - 0.5) * W + sway;
        p[i * 3 + 1] = target.y + ((fall + 1) % 1 - 0.5) * H;
        p[i * 3 + 2] = z0 + s[i * 3 + 2] * zd;
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
      this.snowMat.size = Math.max(0.3, dist * 0.013);
    }
    // lightning: a flash every few seconds in a storm, fading fast
    this.flash = Math.max(0, this.flash - dt * 5);
    if (wx === 'storm') {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) { this.flash = 1; this.nextFlash = 2.5 + Math.random() * 7; }
    }
    // snow lying about
    const snow = w.season.snow;
    this.ground.visible = snow > 0.02;
    this.groundMat.opacity = Math.min(0.92, snow * 1.1);
    const roofKey = snow > 0.15 ? `${w.version}|${Math.round(snow * 4)}` : '';
    if (roofKey !== this.roofKey) { this.roofKey = roofKey; this.rebuildRoofs(w, snow); }
    this.updateBulbs(w);
  }

  /** A layer of snow on every roof open to the sky (not on landing pads, glass crowns, terraces or the plaza). */
  private rebuildRoofs(w: World, snow: number) {
    if (this.roofs) { this.group.remove(this.roofs); this.roofs.geometry.dispose(); this.roofs = null; }
    if (!this.roofKey) return;
    const depth = 0.06 + snow * 0.18, D = BALANCE.ROOM_DEPTH_M;
    const geos: THREE.BufferGeometry[] = [];
    const box = (x0: number, x1: number, y: number) => {
      const g = new THREE.BoxGeometry(x1 - x0, depth, D + WK + 0.2);
      g.translate((x0 + x1) / 2, y + depth / 2, (WK - D - 0.2) / 2);
      geos.push(g);
    };
    for (const [l, s] of w.strips) {
      if (l < 0) continue;
      for (const [s0, s1] of segsOf(s)) {
        let run = -1;
        for (let x = s0; x <= s1; x++) {
          const k = x < s1 ? w.roomAt(l, x)?.kind : undefined;
          const open = x < s1 && !w.hasSlab(l + 1, x) && !(k && needsSky(k));
          if (open && run < 0) run = x;
          if (!open && run >= 0) { box(run * T + 0.05, x * T - 0.05, (l + 1) * F); run = -1; }
        }
      }
    }
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false)!;
    geos.forEach((g) => g.dispose());
    this.roofs = new THREE.Mesh(merged, this.roofMat);
    this.roofs.receiveShadow = true;
    this.group.add(this.roofs);
  }

  /** Festival lights: strings of bulbs in the season's colours along the ground floor, while a festival is on. */
  private updateBulbs(w: World) {
    const on = seasons.festivalOn(w);
    const s0 = w.strips.get(0);
    const key = on && s0 ? `${seasons.seasonId(w)}|${s0.x0}:${s0.x1}` : '';
    if (key === this.bulbKey) return;
    this.bulbKey = key;
    if (this.bulbs) { this.group.remove(this.bulbs); this.bulbs.dispose(); this.bulbs = null; }
    if (!key || !s0) return;
    const colors = SEASONS[seasons.seasonId(w)].festival.colors.map((c) => new THREE.Color(c));
    const pts: [number, number][] = [];
    const span = 6, step = 0.7, top = F - BALANCE.SLAB_M - 0.08;
    for (const [a, b] of segsOf(s0)) {
      for (let x = a * T + 0.3; x <= b * T - 0.3; x += step) {
        const f = ((x - a * T) % span) / span;
        pts.push([x, top - Math.sin(Math.PI * f) * 0.45]);
      }
    }
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), mat, pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, y], i) => {
      im.setMatrixAt(i, m.makeTranslation(x, y, WK - 0.15));
      im.setColorAt(i, colors[i % colors.length].clone().multiplyScalar(1.6));
    });
    im.frustumCulled = false;
    this.bulbs = im;
    this.group.add(im);
  }
}
