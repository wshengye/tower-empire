/**
 * Draws many copies of one Model efficiently: one InstancedMesh per material part.
 * Usage each rebuild/frame: begin() → add(matrix, colourFn) … → end().
 */
import * as THREE from 'three';
import type { Model, Part } from './assets';

export type ColorFn = (part: Part, out: THREE.Color) => void;

const WHITE: ColorFn = (_p, out) => { out.setRGB(1, 1, 1); };

export class InstancedModel {
  meshes: THREE.InstancedMesh[] = [];
  private count = 0;
  private capacity: number;
  private tmpColor = new THREE.Color();

  constructor(
    public model: Model,
    private parent: THREE.Object3D,
    initial = 16,
    private opts: { castShadow?: boolean; receiveShadow?: boolean; extraAttr?: { name: string; size: number }; renderOrder?: number } = {},
  ) {
    this.capacity = initial;
    this.build();
  }

  private build() {
    for (const m of this.meshes) { this.parent.remove(m); m.dispose(); }
    this.meshes = this.model.parts.map((p) => {
      const mesh = new THREE.InstancedMesh(p.geometry, p.material, this.capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3).fill(1), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      if (this.opts.extraAttr) {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * this.opts.extraAttr.size), this.opts.extraAttr.size);
        a.setUsage(THREE.DynamicDrawUsage);
        // attribute lives on a per-mesh geometry clone so capacities can differ
        mesh.geometry = p.geometry.clone();
        mesh.geometry.setAttribute(this.opts.extraAttr.name, a);
      }
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = !!this.opts.castShadow;
      mesh.receiveShadow = !!this.opts.receiveShadow;
      if (p.role === 'glass') mesh.renderOrder = 2;
      if (this.opts.renderOrder !== undefined) mesh.renderOrder = this.opts.renderOrder;
      mesh.name = p.name;
      this.parent.add(mesh);
      return mesh;
    });
  }

  setModel(model: Model) {
    this.model = model;
    this.build();
  }

  begin() { this.count = 0; }

  /** How many copies were added since begin(). */
  get size() { return this.count; }

  add(matrix: THREE.Matrix4, color: ColorFn = WHITE, extra?: number[]) {
    if (this.count >= this.capacity) {
      // grow: copy existing data into bigger buffers
      const old = this.meshes.map((m) => ({
        mat: (m.instanceMatrix.array as Float32Array).slice(),
        col: (m.instanceColor!.array as Float32Array).slice(),
        ext: this.opts.extraAttr ? ((m.geometry.getAttribute(this.opts.extraAttr.name) as THREE.InstancedBufferAttribute).array as Float32Array).slice() : null,
      }));
      this.capacity = Math.max(16, this.capacity * 2);
      this.build();
      this.meshes.forEach((m, i) => {
        (m.instanceMatrix.array as Float32Array).set(old[i].mat);
        (m.instanceColor!.array as Float32Array).set(old[i].col);
        if (old[i].ext && this.opts.extraAttr) ((m.geometry.getAttribute(this.opts.extraAttr.name) as THREE.InstancedBufferAttribute).array as Float32Array).set(old[i].ext!);
      });
    }
    const i = this.count++;
    for (let k = 0; k < this.meshes.length; k++) {
      const m = this.meshes[k];
      m.setMatrixAt(i, matrix);
      color(this.model.parts[k], this.tmpColor);
      m.setColorAt(i, this.tmpColor);
      if (extra && this.opts.extraAttr) {
        const a = m.geometry.getAttribute(this.opts.extraAttr.name) as THREE.InstancedBufferAttribute;
        for (let j = 0; j < extra.length; j++) (a.array as Float32Array)[i * this.opts.extraAttr.size + j] = extra[j];
      }
    }
  }

  end() {
    for (const m of this.meshes) {
      m.count = this.count;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (this.opts.extraAttr) (m.geometry.getAttribute(this.opts.extraAttr.name) as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }

  set visible(v: boolean) { for (const m of this.meshes) m.visible = v; }

  dispose() {
    for (const m of this.meshes) { this.parent.remove(m); m.dispose(); }
    this.meshes = [];
  }
}
