/**
 * The tutorial coach's marks on the tower:
 *  - the outline: a pulsing gold box where the coach suggests building next (drawn through
 *    everything, like the build preview, so it can't hide behind a room)
 *  - the grand opening: a red ribbon between two gold posts at the front of the lobby, which
 *    falls away when it's cut, and a burst of confetti
 */
import * as THREE from 'three';
import { BALANCE } from '../data/balance';

const WK = BALANCE.WALKWAY_M, D = BALANCE.ROOM_DEPTH_M;
const GOLD = '#fbbf24';
const CONFETTI = ['#fbbf24', '#ef4444', '#3b82f6', '#22c55e', '#ec4899', '#f8fafc', '#a855f7'];
const PIECES = 320;
/** The ribbon stands on the pavement just in front of the lobby, so its front panels don't hide it. */
const FRONT_Z = WK + 0.9;
/** Seconds the confetti keeps falling. */
const CONFETTI_S = 7;
const RIBBON_W = 4.4, POST_H = 1.15;
/** How far each cut half swings down: until its end touches the ground. */
const DROOP = Math.asin(Math.min(1, (POST_H - 0.17) / (RIBBON_W / 2)));

export class CoachFx {
  readonly group = new THREE.Group();
  private box: THREE.Mesh;
  private edges: THREE.LineSegments;
  private outlineKey = '';
  // the grand opening
  private ribbon = new THREE.Group();
  private halves: THREE.Group[] = [];
  private cutT = -1;
  private confetti: THREE.InstancedMesh;
  private vel: THREE.Vector3[] = [];
  private pos: THREE.Vector3[] = [];
  private spin: THREE.Vector3[] = [];
  private rot: THREE.Euler[] = [];
  private confettiT = -1;

  constructor(parent: THREE.Group) {
    parent.add(this.group);
    const gg = new THREE.BoxGeometry(1, 1, 1);
    gg.translate(0.5, 0.5, -0.5);
    this.box = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.16, depthWrite: false, depthTest: false }));
    this.edges = new THREE.LineSegments(new THREE.EdgesGeometry(gg), new THREE.LineBasicMaterial({ color: GOLD, transparent: true, depthTest: false }));
    this.box.add(this.edges);
    this.box.renderOrder = this.edges.renderOrder = 7;
    this.box.visible = false;
    this.group.add(this.box);

    // ribbon: two posts, and a ribbon in two halves (each hinged at its post) with a bow in the middle
    const gold = new THREE.MeshStandardMaterial({ color: '#d4a017', metalness: 0.7, roughness: 0.3 });
    const red = new THREE.MeshStandardMaterial({ color: '#d61f2c', roughness: 0.55, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, POST_H, 10), gold);
      post.position.set((side * RIBBON_W) / 2, POST_H / 2, 0);
      this.ribbon.add(post);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), gold);
      knob.position.set((side * RIBBON_W) / 2, POST_H + 0.05, 0);
      this.ribbon.add(knob);
      const half = new THREE.Group();
      half.position.set((side * RIBBON_W) / 2, POST_H - 0.12, 0);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(RIBBON_W / 2, 0.16, 0.02), red);
      strip.position.set((-side * RIBBON_W) / 4, 0, 0);
      half.add(strip);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 12), red);
      loop.position.set((-side * RIBBON_W) / 2 + side * 0.13, 0.02, 0.02);
      loop.scale.set(1.2, 0.7, 1);
      half.add(loop);
      this.halves.push(half);
      this.ribbon.add(half);
    }
    this.ribbon.visible = false;
    this.group.add(this.ribbon);

    const piece = new THREE.PlaneGeometry(0.24, 0.15);
    this.confetti = new THREE.InstancedMesh(piece, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), PIECES);
    this.confetti.frustumCulled = false;
    this.confetti.visible = false;
    const c = new THREE.Color();
    for (let i = 0; i < PIECES; i++) {
      this.confetti.setColorAt(i, c.set(CONFETTI[i % CONFETTI.length]));
      this.vel.push(new THREE.Vector3()); this.pos.push(new THREE.Vector3()); this.spin.push(new THREE.Vector3()); this.rot.push(new THREE.Euler());
    }
    this.group.add(this.confetti);
  }

  /** Outline this box (metres: left x, floor y, width, height), or hide it with null. */
  setOutline(b: { x: number; y: number; w: number; h: number } | null) {
    const key = b ? `${b.x}|${b.y}|${b.w}|${b.h}` : '';
    if (key === this.outlineKey) return;
    this.outlineKey = key;
    this.box.visible = !!b;
    if (!b) return;
    this.box.position.set(b.x, b.y, WK + 0.05);
    this.box.scale.set(b.w, b.h, D + WK + 0.1);
  }

  /** Stand the ribbon at the front of the lobby (metres), or take it away with null. */
  setRibbon(at: { x: number; y: number } | null) {
    if (!at) { if (this.cutT < 0) this.ribbon.visible = false; return; }
    if (this.cutT >= 0) return;
    this.ribbon.visible = true;
    this.ribbon.position.set(at.x, at.y, FRONT_Z);
  }

  /** Snip: the ribbon falls away and the confetti flies. */
  cut(at: { x: number; y: number }) {
    this.ribbon.visible = true;
    this.ribbon.position.set(at.x, at.y, FRONT_Z);
    this.cutT = 0;
    this.confettiT = 0;
    this.confetti.visible = true;
    for (let i = 0; i < PIECES; i++) {
      // half from each post, shot up and out over the doorway
      const side = i % 2 ? 1 : -1;
      this.pos[i].set(at.x + (side * RIBBON_W) / 2, at.y + POST_H + 0.1, FRONT_Z + 0.2 + Math.random() * 0.5);
      this.vel[i].set(side * (1 + Math.random() * 5) - side * Math.random() * 6, 7 + Math.random() * 7, 0.4 + Math.random() * 1.6);
      this.spin[i].set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      this.rot[i].set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    }
  }

  update(dt: number, t: number) {
    if (this.box.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      (this.box.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.14 * pulse;
      (this.edges.material as THREE.LineBasicMaterial).opacity = 0.55 + 0.45 * pulse;
    }
    if (this.cutT >= 0) {
      this.cutT += dt;
      // each half swings down from its post, then the whole thing is gone
      const f = Math.min(1, this.cutT / 0.7);
      const ease = 1 - (1 - f) * (1 - f);
      this.halves.forEach((h, i) => { h.rotation.z = (i === 0 ? -1 : 1) * ease * DROOP; });
      if (this.cutT > 3.5) {
        this.ribbon.visible = false;
        this.cutT = -1;
        this.halves.forEach((h) => { h.rotation.z = 0; });
      }
    }
    if (this.confettiT >= 0) {
      this.confettiT += dt;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
      for (let i = 0; i < PIECES; i++) {
        const v = this.vel[i], p = this.pos[i];
        v.y -= 6 * dt;
        v.multiplyScalar(1 - Math.min(0.9, 0.9 * dt)); // air drag: it flutters down
        v.y = Math.max(v.y, -1.4);
        p.addScaledVector(v, dt);
        p.x += Math.sin(t * 3 + i) * 0.3 * dt;
        if (p.y < 0.03) { p.y = 0.03; v.set(0, 0, 0); }
        const r = this.rot[i];
        if (p.y > 0.03) r.set(r.x + this.spin[i].x * dt, r.y + this.spin[i].y * dt, r.z + this.spin[i].z * dt);
        q.setFromEuler(r);
        m.compose(p, q, one);
        this.confetti.setMatrixAt(i, m);
      }
      this.confetti.instanceMatrix.needsUpdate = true;
      if (this.confettiT > CONFETTI_S) { this.confetti.visible = false; this.confettiT = -1; }
    }
  }
}
