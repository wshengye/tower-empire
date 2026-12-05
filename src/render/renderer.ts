/**
 * Owns the WebGL renderer, scene, camera rig, post-processing and quality presets.
 *
 * The site plan (data/site.ts): every tower on the site has its own TowerView under `siteRoot`, which
 * is moved so the tower you're in always stands at the origin unturned. The side-on view, building,
 * picking and the coach all work in that tower's frame, as they did before there was a site. The site
 * view is a camera orbiting over the whole site; flying between the two eases the camera across.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BALANCE } from '../data/balance';
import { hourOf } from '../sim/time';
import type { World } from '../sim/world';
import { Environment } from './environment';
import { WeatherFx } from './weatherfx';
import * as seasons from '../sim/seasons';
import { TowerView, type View } from './tower';
import { SiteFx, placementMatrix } from './sitefx';
import { SITE } from '../data/site';
import { centre, type Placement } from '../sim/site';

export type Quality = 'low' | 'medium' | 'high';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, D = BALANCE.ROOM_DEPTH_M, WK = BALANCE.WALKWAY_M;
/** Seconds to fly between the side-on view and the site view. */
const FLY_S = 1.2;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Renderer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  env: Environment;
  weather: WeatherFx;
  private clock = new THREE.Clock();
  /** The tower you're in (or last were in). */
  tower: TowerView;
  /** Every tower's view, by its number on the site. */
  readonly views = new Map<number, TowerView>();
  /** The site's frame: placed so the tower you're in stands at the origin, unturned. */
  readonly siteRoot = new THREE.Group();
  site: SiteFx;
  /** 'tower': side-on, in one tower. 'site': the camera over the whole site. */
  mode: 'tower' | 'site' = 'tower';
  focusId = 0;
  /** The site view's camera (site frame): the ground point it looks at, its turn about the vertical, its tilt and distance. */
  siteCam = { x: 0, z: 0, yaw: 0, pitch: 0.42, dist: 600 };
  /** Where the site view is turning to (it eases round, a quarter at a time). */
  private yawTo = 0;
  /** A flight between views: where the camera started (site frame) and how far through. */
  private fly: { t: number; pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  /** What the camera looks at this frame (scene frame). */
  readonly look = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  private frameNo = 0;
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  quality: Quality;
  /** Camera target (metres) and distance. */
  target = new THREE.Vector3(BALANCE.LOT_TILES, 14, 0);
  dist = 120;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private canvas: HTMLCanvasElement;
  /** 0 = day … 1 = night, from the last frame (used by the sound). */
  night = 0;
  /** Canvas size in CSS pixels. */
  get viewSize() { return { w: this.canvas.clientWidth, h: this.canvas.clientHeight }; }
  /** Canvas size (CSS px) the drawing buffer and camera were last set up for. */
  private sizeW = 0;
  private sizeH = 0;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.canvas = canvas;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.85;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true; // the ground stops at the front of the tower in the side-on view
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 12000);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.env = new Environment(this.scene);
    this.weather = new WeatherFx(this.scene);
    this.siteRoot.matrixAutoUpdate = false;
    this.scene.add(this.siteRoot);
    this.site = new SiteFx(this.siteRoot);
    this.tower = this.viewFor(0);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.1, 0.3, 0.96);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.setQuality(quality);
    this.resize();
  }

  setQuality(q: Quality) {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1.25) : q === 'medium' ? Math.min(dpr, 1.75) : Math.min(dpr, 2));
    this.renderer.shadowMap.enabled = q === 'high';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.env.sun.castShadow = q === 'high';
    if (q === 'high') {
      this.env.sun.shadow.mapSize.set(2048, 2048);
      this.env.sun.shadow.bias = -0.0004;
      this.env.sun.shadow.normalBias = 0.03;
    }
    for (const v of this.views.values()) v.setQualityShadows(q === 'high');
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.sizeW = w; this.sizeH = h;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  get halfH() { return this.dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); }
  get halfW() { return this.halfH * this.camera.aspect; }

  clampCamera(w: World) {
    const top = Math.max(w.floorsAbove + 6, 12) * F;
    const bottom = -(BALANCE.MAX_BASEMENT + 1.5) * F;
    this.dist = THREE.MathUtils.clamp(this.dist, 14, 900);
    this.target.x = THREE.MathUtils.clamp(this.target.x, w.lot.x0 * T - 80, w.lot.x1 * T + 80);
    this.target.y = THREE.MathUtils.clamp(this.target.y, bottom, top);
  }

  /** A tower's view (made the first time it's needed). */
  viewFor(id: number): TowerView {
    let v = this.views.get(id);
    if (!v) {
      v = new TowerView(this.siteRoot);
      v.group.matrixAutoUpdate = false;
      v.setQualityShadows(this.quality === 'high');
      this.views.set(id, v);
    }
    return v;
  }

  /** Go into a tower (instantly): its view becomes the one you build in, standing at the origin. */
  focus(site: World, id: number) {
    const t = site.tower(id) ?? site;
    const old = this.tower;
    this.focusId = t.towerId;
    this.tower = this.viewFor(t.towerId);
    if (old !== this.tower) {
      old.hideGhost(); old.buildMode = false; old.overlay = 'none';
      old.selectedRoom = old.selectedTransport = old.selectedStrip = null; old.stripPreview = null;
      old.coach.setOutline(null); old.coach.setRibbon(null);
    }
    this.placeSite(site);
  }

  /** Put each tower's view where it stands, and the site so the tower you're in is at the origin. */
  private placeSite(site: World) {
    const ids = new Set<number>();
    for (const t of site.towers) {
      ids.add(t.towerId);
      const v = this.viewFor(t.towerId);
      placementMatrix(t.place, v.group.matrix);
      v.group.matrixWorldNeedsUpdate = true;
    }
    for (const [id, v] of this.views) if (!ids.has(id)) v.group.visible = false;
    const f = site.tower(this.focusId) ?? site;
    placementMatrix(f.place, this.siteRoot.matrix).invert();
    this.siteRoot.matrixWorldNeedsUpdate = true;
  }

  /** Is the camera flying between views? */
  get flying() { return !!this.fly; }

  /**
   * Fly to the site view, or into tower `id`. Call after setting up where it should end (siteCam, or
   * target/dist for the tower).
   */
  flyTo(site: World, mode: 'tower' | 'site', id = this.focusId) {
    this.placeCamera();
    const toSiteFrame = this.siteRoot.matrix.clone().invert();
    this.fly = { t: 0, pos: this.camera.position.clone().applyMatrix4(toSiteFrame), look: this.look.clone().applyMatrix4(toSiteFrame) };
    if (id !== this.focusId) this.focus(site, id);
    this.mode = mode;
    this.yawTo = this.siteCam.yaw;
  }

  /** Jump straight to a view (no flight). */
  jumpTo(site: World, mode: 'tower' | 'site', id = this.focusId) {
    this.fly = null;
    if (id !== this.focusId) this.focus(site, id);
    this.mode = mode;
    this.yawTo = this.siteCam.yaw;
  }

  /** The site view's yaw that looks at a tower's front (the camera stands in front of it). */
  static yawFacing(p: Placement) { return (((p.rot % 4) + 4) % 4) * (Math.PI / 2); }

  /** Turn the site view a quarter (+1 / −1); it eases round. */
  turnSite(dir: number) { this.yawTo += dir * (Math.PI / 2); }

  private siteMetresPerPx() {
    return (2 * this.siteCam.dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.max(1, this.canvas.clientHeight);
  }

  /** Site view: pan by a screen-space delta in pixels (the ground under the finger follows it). */
  panSite(dx: number, dy: number, site: World) {
    const c = this.siteCam, k = this.siteMetresPerPx();
    const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw); // screen right, on the ground
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); // away from the camera, on the ground
    const fk = k / Math.max(0.3, Math.sin(c.pitch));
    c.x += -dx * k * rx + dy * fk * fx;
    c.z += -dx * k * rz + dy * fk * fz;
    this.clampSite(site);
  }

  /** Site view: zoom in or out. */
  zoomSite(factor: number, site: World) {
    this.siteCam.dist *= factor;
    this.clampSite(site);
  }

  clampSite(site: World) {
    const c = this.siteCam;
    c.dist = THREE.MathUtils.clamp(c.dist, 90, 900);
    // flatter close up (more like standing among the towers), steeper further out
    c.pitch = 0.3 + 0.3 * ((c.dist - 90) / (900 - 90));
    const home = centre(site.place, site.lot);
    const dx = c.x - home.x, dz = c.z - home.z, d = Math.hypot(dx, dz), max = SITE.RADIUS_M + 60;
    if (d > max) { c.x = home.x + (dx / d) * max; c.z = home.z + (dz / d) * max; }
  }

  /** The camera's position and what it looks at, in the scene's frame, for the side-on view. */
  private towerPose(pos: THREE.Vector3, look: THREE.Vector3) {
    const tilt = 0.07;
    pos.set(this.target.x, this.target.y + this.dist * tilt, this.dist);
    look.set(this.target.x, this.target.y, 0);
  }

  /** … and for the site view. */
  private sitePose(pos: THREE.Vector3, look: THREE.Vector3) {
    const c = this.siteCam;
    look.set(c.x, 0, c.z);
    pos.set(c.x + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist);
    look.applyMatrix4(this.siteRoot.matrix);
    pos.applyMatrix4(this.siteRoot.matrix);
  }

  private placeCamera() {
    const pos = this.camPos, look = this.look;
    if (this.mode === 'site') this.sitePose(pos, look); else this.towerPose(pos, look);
    if (this.fly) {
      const e = ease(Math.min(1, this.fly.t / FLY_S));
      const m = this.siteRoot.matrix;
      pos.lerpVectors(this.fly.pos.clone().applyMatrix4(m), pos, e);
      look.lerpVectors(this.fly.look.clone().applyMatrix4(m), look, e);
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  /** Site view: the point on the ground (site frame) under a screen pixel. */
  siteGround(px: number, py: number): { x: number; z: number } | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    this.placeCamera();
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!hit) return null;
    hit.applyMatrix4(this.siteRoot.matrix.clone().invert());
    return { x: hit.x, z: hit.z };
  }

  /** Site view: the tower under a screen pixel (its building, or the land round it), nearest first. */
  pickTower(site: World, px: number, py: number): World | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    this.placeCamera();
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(ndc, this.camera);
    let best: World | null = null, bd = Infinity;
    const inv = new THREE.Matrix4(), hit = new THREE.Vector3();
    for (const t of site.towers) {
      const v = this.views.get(t.towerId);
      if (!v) continue;
      v.group.updateMatrixWorld();
      inv.copy(v.group.matrixWorld).invert();
      const ray = this.ray.ray.clone().applyMatrix4(inv);
      const top = Math.max(3, t.floorsAbove + 1) * F;
      const box = new THREE.Box3(new THREE.Vector3(t.lot.x0 * T, -0.5, -D - SITE.BACK_M), new THREE.Vector3(t.lot.x1 * T, top, WK + SITE.FRONT_M));
      if (!ray.intersectBox(box, hit)) continue;
      const d = hit.applyMatrix4(v.group.matrixWorld).distanceTo(this.camera.position);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  /** Screen pixel → world point on the z=0 plane (front of rooms). */
  screenToWorld(px: number, py: number): THREE.Vector3 | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    this.placeCamera();
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(ndc, this.camera);
    const out = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.plane, out);
  }

  /** World point → screen pixel (client coordinates). */
  worldToScreen(v: THREE.Vector3): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    this.placeCamera();
    this.camera.updateMatrixWorld();
    const p = v.clone().project(this.camera);
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  /** Zoom keeping the world point under the cursor fixed. */
  zoomAt(px: number, py: number, factor: number, w: World) {
    const before = this.screenToWorld(px, py);
    this.dist *= factor;
    this.clampCamera(w);
    const after = this.screenToWorld(px, py);
    if (before && after) { this.target.x += before.x - after.x; this.target.y += before.y - after.y; }
    this.clampCamera(w);
  }

  /** Pan by a screen-space delta in pixels. */
  panPixels(dx: number, dy: number, w: World) {
    const r = this.canvas.getBoundingClientRect();
    const mPerPx = (2 * this.halfH) / r.height;
    this.target.x -= dx * mPerPx;
    this.target.y += dy * mPerPx;
    this.clampCamera(w);
  }

  /**
   * Draw a frame. `site`: your first tower (the whole site); `w`: the tower you're in. `placing`: a
   * new tower's outline while you place it (site view).
   */
  render(site: World, w: World, placing: { place: Placement; ok: boolean } | null = null) {
    // Keep the picture the same shape as the canvas on screen. Phones and tablets (iOS especially)
    // can report the old size when rotated, which would leave the view stretched.
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    if (cw && ch && (cw !== this.sizeW || ch !== this.sizeH)) this.resize();
    const dt = Math.min(0.1, this.clock.getDelta());
    this.frameNo++;
    if (this.fly) { this.fly.t += dt; if (this.fly.t >= FLY_S) this.fly = null; }
    // the site view eases round to the quarter it's turning to
    const c = this.siteCam;
    c.yaw += (this.yawTo - c.yaw) * Math.min(1, dt * 6);
    if (Math.abs(this.yawTo - c.yaw) < 1e-4) c.yaw = this.yawTo;
    this.placeSite(site);
    this.placeCamera();
    const sideOn = this.mode === 'tower' && !this.fly;
    const camDist = this.camera.position.distanceTo(this.look);
    this.weather.update(w, dt, this.look, sideOn ? this.dist : camDist);
    this.env.cloud = this.weather.cloud;
    this.env.flash = this.weather.flash;
    this.site.setSeason(seasons.seasonId(w));
    const { night } = this.env.update(hourOf(w.t), this.camera, this.look);
    this.night = night;
    this.env.showSoil(sideOn);
    this.env.updateSoil(w);
    this.site.update(site, sideOn ? 'tower' : 'site', w, placementMatrix(w.place).invert(), placing, !this.fly);
    if (this.env.sun.castShadow) {
      const s = this.env.sun.shadow.camera;
      const span = Math.min(260, (sideOn ? this.halfW : camDist * 0.6) * 1.3 + 10);
      s.left = -span; s.right = span; s.top = span; s.bottom = -span; s.near = 1; s.far = 900;
      s.updateProjectionMatrix();
    }
    const view: View = { cx: this.target.x, cy: this.target.y, halfW: this.halfW, halfH: this.halfH, dist: this.dist, quality: this.quality };
    const camLocal = new THREE.Vector3(), inv = new THREE.Matrix4();
    for (const t of site.towers) {
      const v = this.views.get(t.towerId);
      if (!v) continue;
      if (v === this.tower && sideOn) { v.group.visible = true; v.setSeason(seasons.seasonId(w)); v.update(t, view, night); continue; }
      // side-on, a tower standing in front of the one you're in would block the view: it's left out
      const cc = centre(t.place, t.lot);
      const inFocus = camLocal.set(cc.x, 0, cc.z).applyMatrix4(placementMatrix(w.place, inv).invert());
      v.group.visible = !sideOn || inFocus.z < WK + SITE.FRONT_M;
      if (!v.group.visible) continue;
      // the others draw the whole tower, with detail by how far away it is (and side-on, a little less often)
      if (sideOn && this.frameNo % 3 !== t.towerId % 3) continue;
      v.group.updateMatrixWorld();
      const top = Math.max(4, t.floorsAbove + 2) * F;
      const mid = new THREE.Vector3(((t.lot.x0 + t.lot.x1) / 2) * T, top / 2, -D / 2).applyMatrix4(v.group.matrixWorld);
      v.setSeason(seasons.seasonId(w));
      v.update(t, { cx: ((t.lot.x0 + t.lot.x1) / 2) * T, cy: top / 2 - 10, halfW: ((t.lot.x1 - t.lot.x0) * T) / 2 + 30, halfH: top / 2 + 40, dist: this.camera.position.distanceTo(mid), quality: this.quality }, night);
    }
    this.scene.environmentIntensity = 0.3 + (1 - night) * 0.2;
    if (this.quality === 'low') {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.bloom.strength = 0.03 + night * 0.12; // a soft halo at night, none by day
      this.composer.render();
    }
  }
}
