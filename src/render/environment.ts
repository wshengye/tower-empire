/**
 * Sky dome, sun & lights through the day, ground, soil cross-section, skyline and street props.
 */
import * as THREE from 'three';
import { BALANCE } from '../data/balance';
import type { World } from '../sim/world';
import { loadModel, type Model, type Part } from './assets';
import { InstancedModel } from './instanced';
import { SEASONS, type SeasonId } from '../data/seasons';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M;

/** Brightness of city/background lights (skyline windows, street lamps). */
export const cityGlow = { value: 0 };

interface Key { h: number; top: string; hor: string; sun: number; amb: number; city: number }
const KEYS: Key[] = [
  { h: 0, top: '#04060f', hor: '#121831', sun: 0.0, amb: 0.35, city: 1 },
  { h: 5, top: '#070b22', hor: '#1f2547', sun: 0.0, amb: 0.35, city: 1 },
  { h: 6.3, top: '#2e4579', hor: '#e9925a', sun: 0.6, amb: 0.5, city: 0.6 },
  { h: 8, top: '#3f78c8', hor: '#b9d4ee', sun: 1.6, amb: 0.75, city: 0 },
  { h: 12, top: '#3a76d0', hor: '#cfe2f4', sun: 2.0, amb: 0.85, city: 0 },
  { h: 16.5, top: '#3f72bd', hor: '#e2d3b8', sun: 1.7, amb: 0.8, city: 0 },
  { h: 18.6, top: '#283c78', hor: '#ef8448', sun: 0.7, amb: 0.55, city: 0.5 },
  { h: 19.8, top: '#0c1231', hor: '#3a2c55', sun: 0.05, amb: 0.4, city: 1 },
  { h: 24, top: '#04060f', hor: '#121831', sun: 0.0, amb: 0.35, city: 1 },
];

function sample(h: number) {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const f = (h - a.h) / (b.h - a.h);
  const ca = new THREE.Color(a.top), cb = new THREE.Color(b.top);
  const ha = new THREE.Color(a.hor), hb = new THREE.Color(b.hor);
  return {
    top: ca.lerp(cb, f), hor: ha.lerp(hb, f),
    sun: a.sun + (b.sun - a.sun) * f, amb: a.amb + (b.amb - a.amb) * f, city: a.city + (b.city - a.city) * f,
  };
}

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the far plane
}`;
const skyFrag = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform float uSun; uniform float uStars;
varying vec3 vDir;
float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  vec3 col = mix(uHor, uTop, pow(max(h, 0.0), 0.55));
  col = mix(col, uHor * 0.6, clamp(-h * 4.0, 0.0, 1.0));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += vec3(1.0, 0.85, 0.6) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25) * uSun;
  if (uStars > 0.0 && d.y > 0.05) {
    vec3 q = floor(d * 420.0);
    float st = step(0.9975, hash(q));
    col += vec3(st) * uStars * smoothstep(0.05, 0.4, d.y);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

export class Environment {
  group = new THREE.Group();
  hemi = new THREE.HemisphereLight('#cfe3ff', '#3a3530', 0.8);
  sun = new THREE.DirectionalLight('#fff1dc', 2);
  fill = new THREE.DirectionalLight('#fff6ea', 0.9);
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private soil: THREE.Mesh | null = null;
  private soilMat: THREE.MeshStandardMaterial;
  private soilKey = '';
  private skyline: InstancedModel[] = [];
  private props: InstancedModel[] = [];
  private lotProps = '';
  /** Weather from WeatherFx: how overcast (0–1) and a lightning flash (0–1). */
  cloud = 0;
  flash = 0;
  private tree: Model | null = null;
  private leavesKey = '';

  constructor(private scene: THREE.Scene) {
    scene.add(this.group);
    this.group.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.fill.position.set(0, 0.35, 1);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false,
      uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: 1 }, uStars: { value: 0 } },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.group.add(this.sky);
    scene.fog = new THREE.Fog('#cfe2f4', 700, 3800);

    // ground: plaza paving behind the front line
    const paving = canvasTexture(256, 256, (c) => {
      c.fillStyle = '#8d8f93'; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(40,40,45,0.35)'; c.lineWidth = 2;
      for (let i = 0; i <= 256; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); }
      for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},255,0.025)`; c.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
    }, [600, 300]);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(8000, 4000),
      new THREE.MeshStandardMaterial({ map: paving, roughness: 0.92, metalness: 0 }),
    );
    nightShade(ground.material as THREE.MeshStandardMaterial, false, 0.6);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.03, -2000 + 2);
    ground.receiveShadow = true;
    this.group.add(ground);

    // soil cross-section (holes cut for basements)
    const soilTex = canvasTexture(64, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#5a4636'); g.addColorStop(0.15, '#4a392c'); g.addColorStop(0.5, '#3a2e25'); g.addColorStop(1, '#2a221c');
      c.fillStyle = g; c.fillRect(0, 0, 64, 512);
      for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`; c.fillRect(0, Math.random() * 512, 64, 2 + Math.random() * 6); }
      for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,230,200,${Math.random() * 0.06})`; c.fillRect(Math.random() * 64, Math.random() * 512, 2, 2); }
    });
    soilTex.wrapS = THREE.RepeatWrapping;
    this.soilMat = new THREE.MeshStandardMaterial({ map: soilTex, roughness: 1, metalness: 0 });
    nightShade(this.soilMat, false, 0.45);

    void this.loadBackground();
  }

  private async loadBackground() {
    const names = ['skyline_a', 'skyline_b', 'skyline_c', 'skyline_d', 'skyline_e', 'skyline_f'];
    const models = await Promise.all(names.map((n, i) => loadModel(n, { size: [24 + i * 3, 60 + i * 28, 24], color: '#56657a' })));
    const rnd = mulberry(7);
    const placements: THREE.Matrix4[][] = models.map(() => []);
    const lotW = BALANCE.LOT_TILES * T;
    for (let row = 0; row < 4; row++) {
      const z = -420 - row * 320;
      for (let x = -2600; x < lotW + 2600; x += 60 + rnd() * 90 + row * 20) {
        const i = Math.floor(rnd() * models.length);
        const s = 0.55 + rnd() * 0.55 + row * 0.12;
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(x, 0, z - rnd() * 80),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() < 0.5 ? 0 : Math.PI / 2),
          new THREE.Vector3(s, s * (0.8 + rnd() * 0.6), s),
        );
        placements[i].push(m);
      }
    }
    models.forEach((model, i) => this.skyline.push(this.placeStatic(model, placements[i], true)));
    void this.refreshLotProps(null);
  }

  /** Static instanced background models, fogged, darkened at night, with city-glow windows. */
  private placeStatic(model: Model, mats: THREE.Matrix4[], fog: boolean): InstancedModel {
    for (const p of model.parts) {
      const m = p.material as THREE.MeshStandardMaterial;
      m.fog = fog;
      nightShade(m, p.role === 'emit', fog ? 0.75 : 0.55);
    }
    const im = new InstancedModel(model, this.group, mats.length || 1);
    im.begin();
    for (const m of mats) im.add(m);
    im.end();
    return im;
  }

  /** Trees, lamps and benches beside the lot (re-placed when the tower grows). */
  async refreshLotProps(w: World | null) {
    const s0 = w?.strips.get(0);
    const key = s0 ? `${s0.x0}:${s0.x1}` : 'none';
    if (key === this.lotProps) return;
    this.lotProps = key;
    for (const p of this.props) p.dispose();
    this.props = [];
    const [tree, lamp, bench] = await Promise.all([
      loadModel('tree', { size: [3, 6, 3], color: '#4c7a46' }),
      loadModel('street_lamp', { size: [0.4, 6, 0.4], color: '#9aa3ad' }),
      loadModel('bench', { size: [1.8, 0.8, 0.6], color: '#7a6a58' }),
    ]);
    this.tree = tree; this.leavesKey = '';
    const left = s0 ? s0.x0 * T - 14 : -14, right = s0 ? s0.x1 * T + 14 : BALANCE.LOT_TILES * T + 14;
    const trees: THREE.Matrix4[] = [], lamps: THREE.Matrix4[] = [], benches: THREE.Matrix4[] = [];
    const rnd = mulberry(3);
    for (let i = 0; i < 16; i++) {
      for (const [base, dir] of [[left, -1], [right, 1]] as const) {
        const x = base + dir * i * 16;
        const z = -3.5 - rnd() * 1.5;
        const sc = 0.85 + rnd() * 0.4;
        trees.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(sc, sc, sc)));
        lamps.push(new THREE.Matrix4().makeTranslation(x + dir * 8, 0, -1.2));
        if (i % 2 === 0) benches.push(new THREE.Matrix4().makeTranslation(x + dir * 4, 0, -1.6));
      }
    }
    this.props.push(this.placeStatic(tree, trees, false), this.placeStatic(lamp, lamps, false), this.placeStatic(bench, benches, false));
  }

  /** Rebuild the soil face with holes where basements are dug. */
  updateSoil(w: World) {
    const levels = [...w.strips.entries()].filter(([l]) => l < 0).sort((a, b) => b[0] - a[0]);
    const key = levels.map(([l, s]) => `${l}:${s.x0}:${s.x1}`).join('|');
    if (key === this.soilKey && this.soil) return;
    this.soilKey = key;
    if (this.soil) { this.group.remove(this.soil); this.soil.geometry.dispose(); }
    const depth = (BALANCE.MAX_BASEMENT + 2) * F + 600;
    const outer = new THREE.Shape();
    outer.moveTo(-6000, 0); outer.lineTo(6000, 0); outer.lineTo(6000, -depth); outer.lineTo(-6000, -depth); outer.closePath();
    if (levels.length) {
      // basement strips are nested (each level sits inside the one above), so the hole is a staircase outline
      const rightSide: THREE.Vector2[] = [], leftSide: THREE.Vector2[] = [];
      levels.forEach(([l, s], i) => {
        const top = i === 0 ? 0 : (l + 1) * F - BALANCE.SLAB_M;
        const bottom = l * F - BALANCE.SLAB_M;
        rightSide.push(new THREE.Vector2(s.x1 * T, top), new THREE.Vector2(s.x1 * T, bottom));
        leftSide.push(new THREE.Vector2(s.x0 * T, top), new THREE.Vector2(s.x0 * T, bottom));
      });
      const pts = [...rightSide, ...leftSide.reverse()];
      // drop the shared top corners so the hole touches the ground line cleanly
      const hole = new THREE.Path(pts.map((p) => new THREE.Vector2(p.x, Math.min(p.y, -0.001))));
      outer.holes.push(hole);
    }
    const geo = new THREE.ShapeGeometry(outer);
    // uv: repeat soil texture horizontally every 32 m, vertically over the depth
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) / 32; uv[i * 2 + 1] = Math.max(0, 1 + pos.getY(i) / 90); }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.soil = new THREE.Mesh(geo, this.soilMat);
    this.soil.position.z = BALANCE.WALKWAY_M + 0.02;
    this.group.add(this.soil);
  }

  /** The trees by the street wear the season's leaves (bare in winter). */
  setSeason(id: SeasonId) {
    if (!this.tree || this.leavesKey === id) return;
    this.leavesKey = id;
    tintLeaves(this.tree.parts, id);
  }

  /** Update sky colours and lights for the time of day (greyer under cloud, white in a lightning flash). */
  update(hour: number, camera: THREE.Camera, target: THREE.Vector3) {
    const k = sample(hour);
    const cl = this.cloud, fl = this.flash;
    if (cl > 0.001) {
      const grey = new THREE.Color('#8f99a7').multiplyScalar(0.3 + 0.7 * (1 - k.city));
      k.top.lerp(grey, cl * 0.85);
      k.hor.lerp(grey.multiplyScalar(1.12), cl * 0.75);
    }
    if (fl > 0) { k.top.lerp(new THREE.Color('#dfe6ff'), fl * 0.55); k.hor.lerp(new THREE.Color('#eef2ff'), fl * 0.45); }
    this.skyMat.uniforms.uTop.value.copy(k.top);
    this.skyMat.uniforms.uHor.value.copy(k.hor);
    const sunAngle = ((hour - 6) / 13) * Math.PI; // 6:00 rise → 19:00 set
    const sunDir = new THREE.Vector3(-Math.cos(sunAngle) * 0.8, Math.sin(sunAngle), 0.55).normalize();
    this.skyMat.uniforms.uSunDir.value.copy(sunDir);
    this.skyMat.uniforms.uSun.value = Math.max(0, k.sun / 2) * (1 - cl);
    this.skyMat.uniforms.uStars.value = k.city * 0.9;
    this.sky.position.copy(camera.position);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(k.hor);
    fog.near = 700 - 450 * cl; fog.far = 3800 - 2000 * cl; // rain and snow close in

    const day = Math.max(0, Math.sin(sunAngle));
    this.sun.intensity = (0.1 + k.sun * 0.9) * (1 - 0.7 * cl); // faint moonlight at night (it glared off the top floor); dimmer under cloud
    this.sun.color.setHSL(0.09, 0.5 * (1 - day) + 0.15, 0.6 + 0.3 * day);
    const dir = day > 0.02 ? sunDir.clone().setZ(Math.abs(sunDir.z) + 0.6).normalize() : new THREE.Vector3(0.3, 0.8, 0.6).normalize();
    this.sun.position.copy(target).addScaledVector(dir, 300);
    this.sun.target.position.copy(target);
    this.fill.position.copy(target).add(new THREE.Vector3(-30, 60, 300));
    this.fill.target.position.copy(target);
    this.fill.intensity = 0.4 + (1 - day) * 0.2; // interiors stay readable at night
    this.hemi.intensity = k.amb * 0.55 + fl * 1.6;
    this.hemi.color.copy(k.top).lerp(new THREE.Color('#ffffff'), 0.5);
    cityGlow.value = k.city;
    return { night: k.city };
  }
}

/** Background materials get darker at night; their emissive windows/lamps glow with cityGlow. */
export function nightShade(m: THREE.MeshStandardMaterial, emissive: boolean, amount: number) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uCity = cityGlow;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCity;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  diffuseColor.rgb *= 1.0 - uCity * ${amount.toFixed(2)};
  ${emissive ? 'totalEmissiveRadiance *= uCity * 0.3;' : ''}`);
  };
  m.customProgramCacheKey = () => `night-${emissive ? 1 : 0}-${amount}`;
  m.needsUpdate = true;
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The season's leaf colours on a model's parts named 'leaves*' (hidden in winter: bare branches). */
export function tintLeaves(parts: Part[], id: SeasonId) {
  const c = SEASONS[id].leaves;
  for (const p of parts) {
    if (!p.name.startsWith('leaves')) continue;
    const m = p.material as THREE.MeshStandardMaterial;
    m.visible = !!c;
    if (c) m.color.set(p.name === 'leaves' ? c[0] : c[1]);
  }
}
