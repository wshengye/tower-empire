/**
 * Your land, always on show (not just while building): a soft tint over the ground you own, a painted
 * line and a bollard at each edge, and an estate agent's "For sale" board (with the price) on the plot
 * next door while there's land to buy there (Build → Land). Rebuilt only when the lot or a price changes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALANCE, LAND } from '../data/balance';
import type { World } from '../sim/world';

const T = BALANCE.TILE_M, WK = BALANCE.WALKWAY_M, D = BALANCE.ROOM_DEPTH_M;
/** How far back from the front of the tower the land markings run (metres). */
const BACK = D + 22;
const BOARD_W = 4.4, BOARD_H = 1.5, BOARD_Y = 1.0;
/** The board stands just behind the pavement, in front of the street trees. */
const BOARD_Z = -0.7;

function boardTexture(price: number, wide: number) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 176;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#f8fafc';
  c.beginPath(); c.roundRect(0, 0, 512, 176, 18); c.fill();
  c.fillStyle = '#b91c1c';
  c.beginPath(); c.roundRect(10, 10, 492, 92, 12); c.fill();
  c.fillStyle = '#ffffff';
  c.font = '800 66px system-ui, -apple-system, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('FOR SALE', 256, 58);
  c.fillStyle = '#1f2937';
  c.font = '700 44px system-ui, -apple-system, sans-serif';
  c.fillText(`$${price.toLocaleString()} · ${wide} m`, 256, 140);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The tint fades out towards the back, so it has no hard edge. */
function fadeTexture() {
  const cv = document.createElement('canvas');
  cv.width = 4; cv.height = 128;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#000'); g.addColorStop(0.55, '#fff'); g.addColorStop(1, '#fff');
  c.fillStyle = g; c.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(cv);
}

export class LotFx {
  readonly group = new THREE.Group();
  private key = '';
  private tintMat = new THREE.MeshBasicMaterial({ color: '#fff7e0', alphaMap: fadeTexture(), transparent: true, opacity: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  private lineMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  private postMat = new THREE.MeshStandardMaterial({ color: '#3f4650', roughness: 0.5, metalness: 0.5 });
  private capMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4, metalness: 0.1, emissive: '#facc15', emissiveIntensity: 0.25 });

  constructor(parent: THREE.Group) {
    parent.add(this.group);
  }

  update(w: World) {
    // no board where the plot would run into another tower's land (the site plan)
    const left = w.plotBlocked('left') ? null : w.plotCost('left'), right = w.plotBlocked('right') ? null : w.plotCost('right');
    const key = `${w.lot.x0}:${w.lot.x1}:${left}:${right}`;
    if (key === this.key) return;
    this.key = key;
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.MeshBasicMaterial | undefined;
        if (mat?.map) { mat.map.dispose(); mat.dispose(); }
      });
    }
    const x0 = w.lot.x0 * T, x1 = w.lot.x1 * T;
    // the ground you own: a faint warm tint
    const tint = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, BACK + WK), this.tintMat);
    tint.rotation.x = -Math.PI / 2;
    tint.position.set((x0 + x1) / 2, -0.02, (WK - BACK) / 2);
    tint.renderOrder = -1;
    this.group.add(tint);
    // a painted line across the ground at each edge, and a bollard where it meets the pavement
    const lines: THREE.BufferGeometry[] = [], posts: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [];
    for (const x of [x0, x1]) {
      const g = new THREE.BoxGeometry(0.22, 0.02, BACK + WK);
      g.translate(x, -0.01, (WK - BACK) / 2);
      lines.push(g);
      const p = new THREE.CylinderGeometry(0.13, 0.15, 0.9, 10);
      p.translate(x, 0.45, WK - 0.35);
      posts.push(p);
      const c = new THREE.CylinderGeometry(0.135, 0.135, 0.12, 10);
      c.translate(x, 0.84, WK - 0.35);
      caps.push(c);
    }
    // a "For sale" board on each plot next door that can still be bought
    const plotW = LAND.PLOT_TILES * T;
    for (const [side, price] of [['left', left], ['right', right]] as const) {
      if (price === null) continue;
      const cx = side === 'left' ? x0 - plotW / 2 : x1 + plotW / 2;
      for (const dx of [-BOARD_W / 2 + 0.3, BOARD_W / 2 - 0.3]) {
        const p = new THREE.BoxGeometry(0.12, BOARD_Y + BOARD_H, 0.12);
        p.translate(cx + dx, (BOARD_Y + BOARD_H) / 2, BOARD_Z - 0.06);
        posts.push(p);
      }
      const board = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_H), new THREE.MeshBasicMaterial({ map: boardTexture(price, plotW), toneMapped: false }));
      board.position.set(cx, BOARD_Y + BOARD_H / 2, BOARD_Z);
      this.group.add(board);
    }
    const add = (geos: THREE.BufferGeometry[], mat: THREE.Material) => {
      if (!geos.length) return;
      this.group.add(new THREE.Mesh(mergeGeometries(geos, false)!, mat));
      geos.forEach((g) => g.dispose());
    };
    add(lines, this.lineMat);
    add(posts, this.postMat);
    add(caps, this.capMat);
  }
}
