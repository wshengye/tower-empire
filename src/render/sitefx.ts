/**
 * The ground and scenery of your site (the site plan, data/site.ts): paving all round, a lawn over the
 * site, each tower's paved land, the street trees, lamps and benches beside each tower, and the city
 * beyond the site. In the site view it also shows each tower's name, the Sky Links between towers (a
 * glassy beam: nobody walks across) and the outline of a tower being placed.
 *
 * Everything here is in the site's frame (your first tower's) under the renderer's siteRoot. In the
 * side-on view the ground stops at the front of the tower you're in, so the soil cut below shows.
 */
import * as THREE from 'three';
import { BALANCE } from '../data/balance';
import { SITE } from '../data/site';
import type { SeasonId } from '../data/seasons';
import type { World } from '../sim/world';
import { centre, footprint, toSite, type Placement, type Rect } from '../sim/site';
import { loadModel, type Model } from './assets';
import { InstancedModel } from './instanced';
import { canvasTexture, mulberry, nightShade, pavingTexture, tintLeaves } from './environment';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, D = BALANCE.ROOM_DEPTH_M, WK = BALANCE.WALKWAY_M;
/** One repeat of the paving texture, in metres (the old ground: 600 repeats over 8 km). */
const PAVE_M = 8000 / 600;
/** One repeat of the grass texture, in metres. */
const GRASS_M = 9;

/** A tower's placement as a matrix: turned about y (a quarter at a time), then moved. */
export function placementMatrix(p: Placement, out = new THREE.Matrix4()): THREE.Matrix4 {
  out.makeRotationY((((p.rot % 4) + 4) % 4) * (Math.PI / 2));
  out.setPosition(p.x, 0, p.z);
  return out;
}

/** A flat rectangle on the ground (site frame) whose texture lines up with the site's grid. */
function groundRect(r: Rect, y: number, repeatM: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = [r.x0, y, r.z1, r.x1, y, r.z1, r.x1, y, r.z0, r.x0, y, r.z0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([r.x0 / repeatM, -r.z1 / repeatM, r.x1 / repeatM, -r.z1 / repeatM, r.x1 / repeatM, -r.z0 / repeatM, r.x0 / repeatM, -r.z0 / repeatM], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** A flat paved strip from a to b (site metres), `width` wide, for the paths across the lawn. */
function pathStrip(a: { x: number; z: number }, b: { x: number; z: number }, width: number, y: number): THREE.BufferGeometry {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * (width / 2), nz = (dx / len) * (width / 2);
  const pts = [[a.x + nx, a.z + nz], [a.x - nx, a.z - nz], [b.x - nx, b.z - nz], [b.x + nx, b.z + nz]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, y, z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, width / PAVE_M, 0, width / PAVE_M, len / PAVE_M, 0, len / PAVE_M], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  return g;
}

/** Where a tower's path leaves from: the middle of its front pavement. */
function frontOf(t: World): { x: number; z: number } {
  return toSite(t.place, ((t.lot.x0 + t.lot.x1) / 2) * T, WK + SITE.FRONT_M);
}

function grassTexture() {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#6b8b55'; c.fillRect(0, 0, 256, 256);
    // faintly mown stripes
    for (let i = 0; i < 2; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,230,0.025)' : 'rgba(0,30,0,0.025)'; c.fillRect(i * 128, 0, 128, 256); }
    for (let i = 0; i < 3200; i++) {
      const g = 95 + Math.random() * 60;
      c.fillStyle = `rgba(${Math.round(g * 0.62)},${Math.round(g)},${Math.round(g * 0.48)},0.3)`;
      c.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 3);
    }
  }, [1, 1]);
}

function labelTexture(text: string): { tex: THREE.CanvasTexture; aspect: number } {
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d')!;
  const font = '700 44px system-ui, -apple-system, sans-serif';
  c.font = font;
  const w = Math.ceil(c.measureText(text).width) + 56;
  cv.width = w; cv.height = 76;
  c.font = font;
  c.fillStyle = 'rgba(15,23,42,0.82)';
  c.beginPath(); c.roundRect(0, 0, w, 76, 38); c.fill();
  c.fillStyle = '#ffffff';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, w / 2, 40);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspect: w / 76 };
}

interface Building { model: number; x: number; z: number; yaw: number; s: number; sy: number }

export class SiteFx {
  readonly group = new THREE.Group();
  /** In the side-on view: keep only the ground behind the front of the tower you're in (scene coordinates). */
  private clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), WK + 0.02);
  private clipped = true;
  private paveMat: THREE.MeshStandardMaterial;
  private padMat: THREE.MeshStandardMaterial;
  private lawnMat: THREE.MeshStandardMaterial;
  private base: THREE.Mesh;
  private lawn: THREE.Mesh;
  private pads = new THREE.Group();
  private groundKey = '';
  // street props beside each tower, and trees dotted over the lawn
  private props: InstancedModel[] = [];
  private propSets: { model: Model; mats: THREE.Matrix4[] }[] = [];
  private propsKey = '';
  private propsDrawn = '';
  private propsBusy = false;
  private tree: Model | null = null;
  private leavesKey = '';
  // the city around the site
  private skyModels: Model[] = [];
  private skyline: InstancedModel[] = [];
  private buildings: Building[] = [];
  private skylineKey = '';
  // site view only
  private labels = new THREE.Group();
  private labelKey = '';
  private links = new THREE.Group();
  private linkKey = '';
  private linkMat = new THREE.MeshStandardMaterial({ color: '#bfe6ff', emissive: '#7dd3fc', emissiveIntensity: 0.5, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.6, depthWrite: false });
  /** Underground Concourses: dashes on the lawn over where the walkway runs. */
  private tunnelMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  private ghost = new THREE.Group();
  private ghostBox: THREE.Mesh;
  private ghostEdges: THREE.LineSegments;
  private ghostLand: THREE.Mesh;
  private ghostArrow: THREE.Mesh;
  private ghostKey = '';

  constructor(parent: THREE.Object3D) {
    parent.add(this.group);
    this.paveMat = new THREE.MeshStandardMaterial({ map: pavingTexture(), roughness: 0.92, metalness: 0 });
    nightShade(this.paveMat, false, 0.6);
    this.padMat = this.paveMat.clone();
    this.padMat.polygonOffset = true; this.padMat.polygonOffsetFactor = -2; this.padMat.polygonOffsetUnits = -2;
    nightShade(this.padMat, false, 0.6);
    this.lawnMat = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    nightShade(this.lawnMat, false, 0.6);
    for (const m of [this.paveMat, this.padMat, this.lawnMat]) m.clippingPlanes = [this.clip];

    this.base = new THREE.Mesh(new THREE.BufferGeometry(), this.paveMat);
    this.base.receiveShadow = true;
    this.lawn = new THREE.Mesh(new THREE.BufferGeometry(), this.lawnMat);
    this.lawn.receiveShadow = true;
    this.group.add(this.base, this.lawn, this.pads, this.labels, this.links, this.ghost);

    // the outline of a tower being placed: its lot as a see-through block, its land on the ground, an arrow out of its front
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0.5, 0.5, -0.5);
    this.ghostBox = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.22, depthWrite: false }));
    this.ghostEdges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: '#4ade80' }));
    this.ghostBox.add(this.ghostEdges);
    this.ghostLand = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.ghostLand.rotation.x = -Math.PI / 2;
    const arrow = new THREE.Shape();
    arrow.moveTo(-6, 0); arrow.lineTo(6, 0); arrow.lineTo(6, 10); arrow.lineTo(13, 10); arrow.lineTo(0, 22); arrow.lineTo(-13, 10); arrow.lineTo(-6, 10); arrow.closePath();
    const ag = new THREE.ShapeGeometry(arrow); ag.rotateX(Math.PI / 2);
    this.ghostArrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    this.ghost.add(this.ghostBox, this.ghostLand, this.ghostArrow);
    this.ghost.visible = false;
    this.ghost.matrixAutoUpdate = false;

    void this.loadModels();
  }

  private async loadModels() {
    const names = ['skyline_a', 'skyline_b', 'skyline_c', 'skyline_d', 'skyline_e', 'skyline_f'];
    this.skyModels = await Promise.all(names.map((n, i) => loadModel(n, { size: [24 + i * 3, 60 + i * 28, 24], color: '#56657a' })));
    for (const m of this.skyModels) for (const p of m.parts) {
      const mat = p.material as THREE.MeshStandardMaterial;
      mat.fog = true;
      nightShade(mat, p.role === 'emit', 0.75);
    }
    this.skyline = this.skyModels.map((m) => new InstancedModel(m, this.group, 160));
    this.skylineKey = '';
  }

  /**
   * The city round the site: rows of buildings in rings beyond the site's edge (around the middle of
   * your first tower's lot), each turned to face in.
   */
  private planCity(home: { x: number; z: number }) {
    const rnd = mulberry(7);
    this.buildings = [];
    for (let row = 0; row < 4; row++) {
      const r = SITE.RADIUS_M + 130 + row * 320;
      for (let a = 0; a < Math.PI * 2;) {
        const rr = r + rnd() * 80;
        const s = 0.5 + rnd() * 0.45 + row * 0.14;
        this.buildings.push({
          model: Math.floor(rnd() * 6), x: home.x + Math.sin(a) * rr, z: home.z + Math.cos(a) * rr,
          yaw: a + (rnd() < 0.5 ? 0 : Math.PI / 2), s, sy: s * (0.8 + rnd() * 0.6),
        });
        a += (60 + rnd() * 90 + row * 20) / r;
      }
    }
  }

  /**
   * Redraw what changed. `focusInv`: site → the frame of the tower you're in (the side-on view only
   * shows the city behind it, so none of it stands between you and the tower).
   */
  update(site: World, mode: 'tower' | 'site', focus: World, focusInv: THREE.Matrix4, placing: { place: Placement; ok: boolean } | null, settled = true) {
    const towers = site.towers;
    const home = centre(site.place, site.lot);
    // ground: paving, the lawn over the site, each tower's paved land
    const gkey = `${Math.round(home.x)}:${Math.round(home.z)}|${towers.map((t) => `${t.place.x},${t.place.z},${t.place.rot},${t.lot.x0},${t.lot.x1}`).join('|')}`;
    if (gkey !== this.groundKey) {
      this.groundKey = gkey;
      this.base.geometry.dispose();
      this.base.geometry = groundRect({ x0: home.x - 5000, x1: home.x + 5000, z0: home.z - 5000, z1: home.z + 5000 }, -0.03, PAVE_M);
      this.lawn.geometry.dispose();
      const lg = new THREE.CircleGeometry(SITE.RADIUS_M, 128);
      lg.rotateX(-Math.PI / 2);
      lg.translate(home.x, -0.03, home.z);
      const pos = lg.attributes.position, uv = lg.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / GRASS_M, -pos.getZ(i) / GRASS_M);
      this.lawn.geometry = lg;
      for (const c of [...this.pads.children]) { this.pads.remove(c); (c as THREE.Mesh).geometry.dispose(); }
      for (const t of towers) {
        const m = new THREE.Mesh(groundRect(footprint(t.place, t.lot), -0.03, PAVE_M), this.padMat);
        m.receiveShadow = true;
        this.pads.add(m);
      }
      // the ground link: a paved path across the lawn between every two towers' front doors (data/site.ts)
      for (let i = 0; i < towers.length; i++) for (let j = i + 1; j < towers.length; j++) {
        const m = new THREE.Mesh(pathStrip(frontOf(towers[i]), frontOf(towers[j]), 4, -0.026), this.padMat);
        m.receiveShadow = true;
        this.pads.add(m);
      }
    }
    const clip = mode === 'tower';
    if (clip !== this.clipped) {
      this.clipped = clip;
      for (const m of [this.paveMat, this.padMat, this.lawnMat]) { m.clippingPlanes = clip ? [this.clip] : []; m.needsUpdate = true; }
    }
    void this.refreshProps(site);
    this.drawProps(mode, focus, focusInv);
    this.updateCity(home, mode, focus, focusInv);
    const siteView = mode === 'site';
    this.labels.visible = siteView;
    // the beams wait until the camera has settled (low down, mid-flight, they'd sweep across the view)
    this.links.visible = siteView && settled;
    if (siteView) { this.updateLabels(towers); this.updateLinks(towers); }
    this.updateGhost(siteView ? placing : null);
  }

  private updateCity(home: { x: number; z: number }, mode: 'tower' | 'site', focus: World, focusInv: THREE.Matrix4) {
    if (!this.skyline.length) return;
    const key = `${Math.round(home.x)}:${Math.round(home.z)}|${mode}|${mode === 'tower' ? `${focus.place.x},${focus.place.z},${focus.place.rot}` : ''}`;
    if (key === this.skylineKey) return;
    if (this.buildings.length === 0 || !this.skylineKey.startsWith(`${Math.round(home.x)}:${Math.round(home.z)}|`)) this.planCity(home);
    this.skylineKey = key;
    for (const im of this.skyline) im.begin();
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    for (const b of this.buildings) {
      // side-on: only the city behind the front of the tower you're in
      if (mode === 'tower') { v.set(b.x, 0, b.z).applyMatrix4(focusInv); if (v.z > -60) continue; }
      m.compose(v.set(b.x, 0, b.z), q.setFromAxisAngle(up, b.yaw), s.set(b.s, b.sy, b.s));
      this.skyline[b.model].add(m);
    }
    for (const im of this.skyline) im.end();
  }

  /**
   * Trees, lamps and benches beside each tower's ground floor (never on another tower's land), and
   * clumps of trees over the lawn between towers.
   */
  private async refreshProps(site: World) {
    const towers = site.towers;
    const key = towers.map((t) => { const s0 = t.strips.get(0); return `${t.place.x},${t.place.z},${t.place.rot},${t.lot.x0},${t.lot.x1},${s0 ? `${s0.x0}:${s0.x1}` : '-'}`; }).join('|');
    if (key === this.propsKey || this.propsBusy) return;
    this.propsBusy = true;
    const [tree, lamp, bench] = await Promise.all([
      loadModel('tree', { size: [3, 6, 3], color: '#4c7a46' }),
      loadModel('street_lamp', { size: [0.4, 6, 0.4], color: '#9aa3ad' }),
      loadModel('bench', { size: [1.8, 0.8, 0.6], color: '#7a6a58' }),
    ]);
    this.propsBusy = false;
    this.propsKey = key;
    if (this.tree !== tree) { this.tree = tree; this.leavesKey = ''; }
    const lands = towers.map((t) => footprint(t.place, t.lot));
    const trees: THREE.Matrix4[] = [], lamps: THREE.Matrix4[] = [], benches: THREE.Matrix4[] = [];
    const pm = new THREE.Matrix4(), lm = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    towers.forEach((t, ti) => {
      placementMatrix(t.place, pm);
      // not on another tower's land (2 m to spare)
      const free = (lx: number, lz: number) => {
        const p = toSite(t.place, lx, lz);
        return lands.every((r, i) => i === ti || p.x < r.x0 - 2 || p.x > r.x1 + 2 || p.z < r.z0 - 2 || p.z > r.z1 + 2);
      };
      const put = (out: THREE.Matrix4[], lx: number, lz: number, yaw: number, sc: number) => {
        if (!free(lx, lz)) return false;
        lm.compose(new THREE.Vector3(lx, 0, lz), new THREE.Quaternion().setFromAxisAngle(up, yaw), new THREE.Vector3(sc, sc, sc));
        out.push(pm.clone().multiply(lm));
        return true;
      };
      const s0 = t.strips.get(0);
      const left = s0 ? s0.x0 * T - 14 : t.lot.x0 * T - 14, right = s0 ? s0.x1 * T + 14 : t.lot.x1 * T + 14;
      const rnd = mulberry(3 + ti);
      for (const [base, dir] of [[left, -1], [right, 1]] as const) {
        for (let i = 0; i < 6; i++) {
          const x = base + dir * i * 16;
          const z = -3.5 - rnd() * 1.5, sc = 0.85 + rnd() * 0.4, yaw = rnd() * 6;
          // the row stops where it reaches another tower's land
          if (!put(trees, x, z, yaw, sc)) break;
          put(lamps, x + dir * 8, -1.2, 0, 1);
          if (i % 2 === 0) put(benches, x + dir * 4, -1.6, 0, 1);
        }
      }
    });
    // clumps of trees over the lawn, kept clear of every tower's land (12 m to spare)
    const home = centre(site.place, site.lot);
    const rnd = mulberry(11);
    const clear = (x: number, z: number) => lands.every((r) => x < r.x0 - 12 || x > r.x1 + 12 || z < r.z0 - 12 || z > r.z1 + 12);
    for (let k = 0; k < 46; k++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (SITE.RADIUS_M - 40);
      const cx = home.x + Math.sin(a) * d, cz = home.z + Math.cos(a) * d;
      const n = 3 + Math.floor(rnd() * 5);
      for (let i = 0; i < n; i++) {
        const x = cx + (rnd() - 0.5) * 34, z = cz + (rnd() - 0.5) * 34, sc = 0.9 + rnd() * 0.7;
        if (!clear(x, z)) continue;
        lm.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(up, rnd() * 6), new THREE.Vector3(sc, sc, sc));
        trees.push(lm.clone());
      }
    }
    for (const p of this.props) p.dispose();
    this.props = [];
    this.propSets = [{ model: tree, mats: trees }, { model: lamp, mats: lamps }, { model: bench, mats: benches }];
    for (const s of this.propSets) {
      for (const p of s.model.parts) nightShade(p.material as THREE.MeshStandardMaterial, p.role === 'emit', 0.55);
      this.props.push(new InstancedModel(s.model, this.group, s.mats.length || 1));
    }
    this.propsDrawn = '';
  }

  /** Side-on, only the props behind the front of the pavement of the tower you're in (none between you and it). */
  private drawProps(mode: 'tower' | 'site', focus: World, focusInv: THREE.Matrix4) {
    const key = `${this.propsKey}|${mode}|${mode === 'tower' ? `${focus.place.x},${focus.place.z},${focus.place.rot}` : ''}`;
    if (key === this.propsDrawn || this.props.length !== this.propSets.length) return;
    this.propsDrawn = key;
    const v = new THREE.Vector3();
    this.propSets.forEach((s, i) => {
      const im = this.props[i];
      im.begin();
      for (const m of s.mats) {
        if (mode === 'tower') { v.setFromMatrixPosition(m).applyMatrix4(focusInv); if (v.z > WK + 0.5) continue; }
        im.add(m);
      }
      im.end();
    });
  }

  /** The street trees wear the season's leaves (bare in winter). */
  setSeason(id: SeasonId) {
    if (!this.tree || this.leavesKey === id) return;
    this.leavesKey = id;
    tintLeaves(this.tree.parts, id);
  }

  /** Each tower's name floats over its roof in the site view. */
  private updateLabels(towers: World[]) {
    const key = towers.map((t) => `${t.name}|${t.floorsAbove}|${t.place.x},${t.place.z},${t.place.rot}|${t.lot.x0},${t.lot.x1}`).join('/');
    if (key === this.labelKey) return;
    this.labelKey = key;
    for (const c of [...this.labels.children]) {
      this.labels.remove(c);
      const m = (c as THREE.Sprite).material;
      m.map?.dispose(); m.dispose();
    }
    for (const t of towers) {
      const { tex, aspect } = labelTexture(t.name);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false, toneMapped: false }));
      sp.renderOrder = 20;
      const h = 0.03;
      sp.scale.set(h * aspect, h, 1);
      const c = toSite(t.place, ((t.lot.x0 + t.lot.x1) / 2) * T, -D / 2);
      sp.position.set(c.x, (Math.max(2, t.floorsAbove) + 3) * F, c.z);
      this.labels.add(sp);
    }
  }

  /** Sky Links: a glassy beam from the room to the tower it goes to. Underground Concourses: dashes on the lawn over the walkway. (Nobody walks across.) */
  private updateLinks(towers: World[]) {
    const all: { from: World; level: number; x: number; to: World }[] = [];
    const under: { from: World; x: number; to: World }[] = [];
    for (const t of towers) for (const r of t.rooms.values()) {
      if ((r.kind !== 'skyLink' && r.kind !== 'concourse') || r.link === undefined) continue;
      const to = t.tower(r.link);
      if (!to || to === t) continue;
      if (r.kind === 'concourse') under.push({ from: t, x: r.x + r.w / 2, to });
      else all.push({ from: t, level: r.level, x: r.x + r.w / 2, to });
    }
    const key = all.map((l) => `${l.from.towerId}:${l.level}:${l.x}>${l.to.towerId}:${l.to.floorsAbove}`).join('|')
      + `|u:${under.map((l) => `${l.from.towerId}:${l.x}>${l.to.towerId}`).join('|')}`
      + `|${towers.map((t) => `${t.place.x},${t.place.z},${t.place.rot}`).join('/')}`;
    if (key === this.linkKey) return;
    this.linkKey = key;
    for (const c of [...this.links.children]) { this.links.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    for (const l of under) {
      const a = toSite(l.from.place, l.x * T, -D / 2), b = centre(l.to.place, l.to.lot);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const dash = 3, gap = 3;
      for (let s = 0; s + dash <= len; s += dash + gap) {
        const p0 = { x: a.x + ((b.x - a.x) * s) / len, z: a.z + ((b.z - a.z) * s) / len };
        const p1 = { x: a.x + ((b.x - a.x) * (s + dash)) / len, z: a.z + ((b.z - a.z) * (s + dash)) / len };
        const m = new THREE.Mesh(pathStrip(p0, p1, 1.4, 0.05), this.tunnelMat);
        m.renderOrder = 3;
        this.links.add(m);
      }
    }
    for (const l of all) {
      const y = l.level * F + 1.6;
      const a = toSite(l.from.place, l.x * T, WK);
      const cb = centre(l.to.place, l.to.lot);
      const yb = Math.min(y, Math.max(1, l.to.floorsAbove) * F + 1.6);
      const from = new THREE.Vector3(a.x, y, a.z), to = new THREE.Vector3(cb.x, yb, cb.z);
      const len = from.distanceTo(to);
      if (len < 1) continue;
      const g = new THREE.BoxGeometry(2.4, 2.6, len);
      const m = new THREE.Mesh(g, this.linkMat);
      m.position.copy(from).add(to).multiplyScalar(0.5);
      m.lookAt(to);
      m.renderOrder = 4;
      this.links.add(m);
    }
  }

  private updateGhost(placing: { place: Placement; ok: boolean } | null) {
    this.ghost.visible = !!placing;
    if (!placing) return;
    const p = placing.place;
    const key = `${p.x},${p.z},${p.rot},${placing.ok}`;
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    placementMatrix(p, this.ghost.matrix);
    this.ghost.matrixWorldNeedsUpdate = true;
    const lotW = BALANCE.LOT_TILES * T;
    this.ghostBox.position.set(0, 0, WK);
    this.ghostBox.scale.set(lotW, 12 * F, D + WK);
    const back = -D - SITE.BACK_M, front = WK + SITE.FRONT_M;
    this.ghostLand.position.set(lotW / 2, 0.05, (back + front) / 2);
    this.ghostLand.scale.set(lotW, front - back, 1);
    this.ghostArrow.position.set(lotW / 2, 0.08, front + 2);
    const c = placing.ok ? '#4ade80' : '#f87171';
    (this.ghostBox.material as THREE.MeshBasicMaterial).color.set(c);
    (this.ghostEdges.material as THREE.LineBasicMaterial).color.set(c);
    (this.ghostLand.material as THREE.MeshBasicMaterial).color.set(c);
  }
}
