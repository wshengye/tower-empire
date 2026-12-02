/**
 * Loads Blender-made .glb models and prepares them for instancing.
 * Material name prefixes (see docs/ASSET_SPEC.md):
 *   EMIT_  glowing surfaces (dimmed per instance for vacant rooms)
 *   GLASS_ transparent glass
 *   TINT_  takes a per-instance colour (clothes, car paint)
 * If a model is missing, a placeholder box of the right size is used instead.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type PartRole = 'solid' | 'emit' | 'glass' | 'tint';

export interface Part {
  name: string;
  role: PartRole;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export interface Model {
  name: string;
  parts: Part[];
  size: THREE.Vector3;
  placeholder: boolean;
}

const loader = new GLTFLoader();
const cache = new Map<string, Promise<Model>>();

/** Shared uniform: overall brightness of emissive surfaces (raised at night). */
export const glow = { value: 1 };

function roleOf(name: string): PartRole {
  if (name.startsWith('EMIT_')) return 'emit';
  if (name.startsWith('GLASS_')) return 'glass';
  if (name.startsWith('TINT_')) return 'tint';
  return 'solid';
}

/** Make emissive light respect the per-instance colour (so vacant rooms go dark). */
export function patchEmissive(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = glow;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )
  totalEmissiveRadiance *= vColor.rgb * uGlow;
#else
  totalEmissiveRadiance *= uGlow;
#endif`,
      );
  };
  m.customProgramCacheKey = () => 'emit-v1';
}

function prepMaterial(src: THREE.Material, role: PartRole): THREE.Material {
  const m = (src as THREE.MeshStandardMaterial).clone();
  m.vertexColors = false;
  switch (role) {
    case 'glass':
      m.transparent = true;
      m.depthWrite = false;
      m.opacity = Math.min(m.opacity, 0.32);
      m.roughness = Math.max(0.12, Math.min(m.roughness, 0.2));
      m.envMapIntensity = 0.55; // strong reflections made partitions glare white
      m.side = THREE.DoubleSide;
      break;
    case 'emit':
      if (m.emissive.getHex() === 0) m.emissive.copy(m.color);
      m.emissiveIntensity = Math.max(0.45, Math.min(m.emissiveIntensity * 0.6, 1.1)); // lights glow without blowing out
      patchEmissive(m);
      break;
    case 'tint':
      m.color.setRGB(1, 1, 1);
      break;
    default:
      m.side = THREE.FrontSide;
  }
  m.name = src.name;
  return m;
}

function placeholder(name: string, size: THREE.Vector3, color: string): Model {
  const g = new THREE.BoxGeometry(size.x * 0.96, size.y * 0.92, size.z * 0.9);
  g.translate(size.x / 2, size.y * 0.46, -size.z / 2 - 0.1);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05 });
  return { name, parts: [{ name: 'placeholder', role: 'solid', geometry: g, material: m }], size, placeholder: true };
}

/**
 * Load a model. `fallback` gives the placeholder size (metres, x,y,z) and colour if the file is missing.
 */
export function loadModel(name: string, fallback: { size: [number, number, number]; color: string }): Promise<Model> {
  let p = cache.get(name);
  if (p) return p;
  p = new Promise<Model>((resolve) => {
    loader.load(
      `${import.meta.env.BASE_URL}assets/models/${name}.glb`,
      (gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const byMat = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const geo = mesh.geometry.clone();
          geo.applyMatrix4(mesh.matrixWorld);
          // keep only attributes we need so merges line up
          for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
          if (!geo.attributes.normal) geo.computeVertexNormals();
          if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((geo.attributes.position.count) * 2), 2));
          if (mats.length > 1 && geo.groups.length) {
            for (const grp of geo.groups) {
              const sub = geo.clone();
              const idx = geo.index;
              if (idx) sub.setIndex(Array.from(idx.array).slice(grp.start, grp.start + grp.count));
              sub.clearGroups();
              const mat = mats[grp.materialIndex ?? 0];
              const e = byMat.get(mat.name) ?? { mat, geos: [] };
              e.geos.push(sub); byMat.set(mat.name, e);
            }
          } else {
            const mat = mats[0];
            const e = byMat.get(mat.name) ?? { mat, geos: [] };
            e.geos.push(geo); byMat.set(mat.name, e);
          }
        });
        const parts: Part[] = [];
        for (const [mname, { mat, geos }] of byMat) {
          const nonIndexed = geos.some((g) => !g.index);
          const list = nonIndexed ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
          const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
          if (!merged) continue;
          merged.computeBoundingSphere();
          const role = roleOf(mname);
          parts.push({ name: mname, role, geometry: merged, material: prepMaterial(mat, role) });
        }
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = box.getSize(new THREE.Vector3());
        resolve({ name, parts, size, placeholder: false });
      },
      undefined,
      () => resolve(placeholder(name, new THREE.Vector3(...fallback.size), fallback.color)),
    );
  });
  cache.set(name, p);
  return p;
}
