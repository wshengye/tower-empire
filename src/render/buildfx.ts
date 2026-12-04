/**
 * Build-mode helpers drawn over the scene:
 *  - the dig guide: while a build tool is active, basement levels are outlined on the soil
 *    (B1, B2 …) so you can see where each level sits and where you're allowed to dig next
 *  - the ◀ ▶ handles at the ends of a selected floor or lobby, dragged to resize it
 *  - on touch screens, handles at the ends of a build preview waiting for ✓ (◀ ▶ for a lobby or
 *    floor, ▲ ▼ for a lift), dragged to stretch it before building
 */
import * as THREE from 'three';
import { BALANCE, LAND } from '../data/balance';
import type { World } from '../sim/world';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, SLAB = BALANCE.SLAB_M, WK = BALANCE.WALKWAY_M;
const ROOM_H = F - SLAB;
const GUIDE = '#9fe7ff';

function labelTexture(text: string, width = 128) {
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = 64;
  const c = cv.getContext('2d')!;
  c.fillStyle = 'rgba(8,16,24,0.75)';
  c.beginPath(); c.roundRect(4, 8, width - 8, 48, 14); c.fill();
  c.fillStyle = GUIDE;
  c.font = '700 34px system-ui, -apple-system, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, width / 2, 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function handleTexture(dir: -1 | 1) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#7fe3ff';
  c.beginPath(); c.arc(48, 48, 42, 0, Math.PI * 2); c.fill();
  c.lineWidth = 5; c.strokeStyle = '#0b1018'; c.stroke();
  c.fillStyle = '#0b1018';
  c.beginPath();
  c.moveTo(48 + dir * 20, 48); c.lineTo(48 - dir * 12, 28); c.lineTo(48 - dir * 12, 68); c.closePath();
  c.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class BuildFx {
  group = new THREE.Group();
  private guide = new THREE.Group();
  private guideKey = '';
  private labels = new Map<number, THREE.SpriteMaterial>();
  private saleMat?: THREE.SpriteMaterial;
  private lineMat = new THREE.LineDashedMaterial({ color: GUIDE, dashSize: 0.9, gapSize: 0.6, transparent: true, opacity: 0.85, depthTest: false });
  private tickMat = new THREE.LineBasicMaterial({ color: GUIDE, transparent: true, opacity: 0.45, depthTest: false });
  private fillMat = new THREE.MeshBasicMaterial({ color: GUIDE, transparent: true, opacity: 0.07, depthTest: false, depthWrite: false });
  readonly handleL: THREE.Sprite;
  readonly handleR: THREE.Sprite;
  /** Build preview ends (touch): A is left or bottom, B is right or top. */
  readonly ghostA: THREE.Sprite;
  readonly ghostB: THREE.Sprite;

  constructor(parent: THREE.Object3D) {
    parent.add(this.group);
    this.group.add(this.guide);
    this.guide.renderOrder = 7;
    const mk = (dir: -1 | 1) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: handleTexture(dir), depthTest: false, sizeAttenuation: false, toneMapped: false }));
      s.scale.set(0.03, 0.03, 1);
      s.renderOrder = 9;
      s.visible = false;
      this.group.add(s);
      return s;
    };
    this.handleL = mk(-1);
    this.handleR = mk(1);
    this.ghostA = mk(-1);
    this.ghostB = mk(1);
    this.ghostA.scale.set(0.033, 0.033, 1);
    this.ghostB.scale.set(0.033, 0.033, 1);
  }

  /** Handles at the ends of a touch build preview: 'h' = left/right of a run of tiles, 'v' = bottom/top of a lift. */
  setGhostHandles(kind: 'h' | 'v' | null, a?: THREE.Vector3, b?: THREE.Vector3) {
    const on = !!kind && !!a && !!b;
    this.ghostA.visible = on; this.ghostB.visible = on;
    if (!on) return;
    // the arrows point outwards: left/right, or (turned a quarter) down/up
    const rot = kind === 'v' ? Math.PI / 2 : 0;
    this.ghostA.material.rotation = rot; this.ghostB.material.rotation = rot;
    this.ghostA.position.copy(a!); this.ghostB.position.copy(b!);
  }

  private label(l: number) {
    let m = this.labels.get(l);
    if (!m) { m = new THREE.SpriteMaterial({ map: labelTexture(`B${-l}`), depthTest: false, toneMapped: false }); this.labels.set(l, m); }
    return m;
  }

  /** Show or hide the basement dig guide; rebuilt when the layout changes. */
  updateGuide(w: World, on: boolean) {
    const key = on ? `on:${w.version}` : 'off';
    if (key === this.guideKey) return;
    this.guideKey = key;
    for (const c of [...this.guide.children]) {
      this.guide.remove(c);
      if (!(c instanceof THREE.Sprite)) (c as THREE.Mesh).geometry.dispose();
    }
    if (!on) return;
    const z = WK + 0.06;
    const dashed: number[] = [], ticks: number[] = [];
    for (let l = -1; l >= -BALANCE.MAX_BASEMENT; l--) {
      // B1 can be dug anywhere on the lot; deeper levels only under the level above
      const above = l === -1 ? w.lot : w.strips.get(l + 1);
      if (!above) break;
      const x0 = above.x0 * T, x1 = above.x1 * T;
      const y0 = l * F - SLAB, y1 = (l + 1) * F - SLAB;
      dashed.push(x0, y0, z, x1, y0, z, x1, y0, z, x1, y1, z, x1, y1, z, x0, y1, z, x0, y1, z, x0, y0, z);
      for (let x = above.x0; x <= above.x1; x++) ticks.push(x * T, y0, z, x * T, y0 + (x % 5 === 0 ? 0.6 : 0.3), z);
      // faint fill where this level isn't dug yet
      const own = w.strips.get(l);
      const fill = (a: number, b: number) => {
        if (b - a < 0.01) return;
        const g = new THREE.PlaneGeometry(b - a, y1 - y0);
        g.translate((a + b) / 2, (y0 + y1) / 2, z - 0.01);
        const m = new THREE.Mesh(g, this.fillMat);
        m.renderOrder = 7;
        this.guide.add(m);
      };
      if (!own) fill(x0, x1);
      else { fill(x0, Math.max(x0, own.x0 * T)); fill(Math.min(x1, own.x1 * T), x1); }
      const s = new THREE.Sprite(this.label(l));
      s.position.set(x0 - 2.4, (y0 + y1) / 2, z);
      s.scale.set(3.2, 1.6, 1);
      s.renderOrder = 8;
      this.guide.add(s);
      if (!own) break; // can't dig deeper than one level below what exists
    }
    // the edges of your land, and the plots next door you could buy (Build → Land)
    const top = (Math.max(w.floorsAbove, 3) + 2) * F;
    for (const x of [w.lot.x0 * T, w.lot.x1 * T]) dashed.push(x, 0, z, x, top, z);
    for (const side of ['left', 'right'] as const) {
      if (w.plotCost(side) === null) continue;
      this.saleMat ??= new THREE.SpriteMaterial({ map: labelTexture('For sale', 256), depthTest: false, toneMapped: false });
      const s = new THREE.Sprite(this.saleMat);
      const plotW = LAND.PLOT_TILES * T;
      s.position.set(side === 'left' ? w.lot.x0 * T - plotW / 2 : w.lot.x1 * T + plotW / 2, 2.2, z);
      s.scale.set(6.4, 1.6, 1);
      s.renderOrder = 8;
      this.guide.add(s);
    }
    if (dashed.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(dashed, 3));
      const ls = new THREE.LineSegments(g, this.lineMat);
      ls.computeLineDistances();
      ls.renderOrder = 8;
      this.guide.add(ls);
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3));
      const tl = new THREE.LineSegments(tg, this.tickMat);
      tl.renderOrder = 8;
      this.guide.add(tl);
    }
  }

  /** Place the resize handles at the ends of a floor (tiles [x0, x1) on `level`), or hide them. */
  setHandles(level: number | null, x0 = 0, x1 = 0) {
    const on = level !== null;
    this.handleL.visible = on; this.handleR.visible = on;
    if (!on) return;
    const y = level * F + ROOM_H / 2;
    this.handleL.position.set(x0 * T - 1.4, y, WK + 0.3);
    this.handleR.position.set(x1 * T + 1.4, y, WK + 0.3);
  }
}
