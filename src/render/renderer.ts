/**
 * Owns the WebGL renderer, scene, camera rig, post-processing and quality presets.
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

export type Quality = 'low' | 'medium' | 'high';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M;

export class Renderer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  env: Environment;
  weather: WeatherFx;
  private clock = new THREE.Clock();
  tower: TowerView;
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
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 12000);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.env = new Environment(this.scene);
    this.weather = new WeatherFx(this.scene);
    this.tower = new TowerView(this.scene);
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
    this.tower.setQualityShadows(q === 'high');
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

  private placeCamera() {
    const tilt = 0.07;
    this.camera.position.set(this.target.x, this.target.y + this.dist * tilt, this.dist);
    this.camera.lookAt(this.target.x, this.target.y, 0);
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

  render(w: World) {
    // Keep the picture the same shape as the canvas on screen. Phones and tablets (iOS especially)
    // can report the old size when rotated, which would leave the view stretched.
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    if (cw && ch && (cw !== this.sizeW || ch !== this.sizeH)) this.resize();
    this.placeCamera();
    this.weather.update(w, Math.min(0.1, this.clock.getDelta()), this.target, this.dist);
    this.env.cloud = this.weather.cloud;
    this.env.flash = this.weather.flash;
    this.env.setSeason(seasons.seasonId(w));
    this.tower.setSeason(seasons.seasonId(w));
    const { night } = this.env.update(hourOf(w.t), this.camera, this.target);
    this.night = night;
    this.env.updateSoil(w);
    void this.env.refreshLotProps(w);
    if (this.env.sun.castShadow) {
      const s = this.env.sun.shadow.camera;
      const span = Math.min(260, this.halfW * 1.3 + 10);
      s.left = -span; s.right = span; s.top = span; s.bottom = -span; s.near = 1; s.far = 900;
      s.updateProjectionMatrix();
    }
    const view: View = { cx: this.target.x, cy: this.target.y, halfW: this.halfW, halfH: this.halfH, dist: this.dist, quality: this.quality };
    this.tower.update(w, view, night);
    this.scene.environmentIntensity = 0.3 + (1 - night) * 0.2;
    if (this.quality === 'low') {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.bloom.strength = 0.03 + night * 0.12; // a soft halo at night, none by day
      this.composer.render();
    }
  }
}
