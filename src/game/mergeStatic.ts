// Joins the many small boxes of a finished, unmoving build (houses, fences, stalls...) into one
// mesh per material, so a whole town costs a few dozen draw calls instead of thousands.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _inv = new THREE.Matrix4();
const _m = new THREE.Matrix4();

/**
 * Merge every plain mesh under `root` (except those inside `keep`) by material.
 * Returns how many meshes were merged away.
 */
export function mergeStatic(root: THREE.Object3D, keep: Iterable<THREE.Object3D>): number {
  const keepSet = new Set(keep);
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean; order: number }>();
  const remove: THREE.Mesh[] = [];
  const visit = (o: THREE.Object3D): void => {
    if (keepSet.has(o) || !o.visible) return;
    const mesh = o as THREE.Mesh;
    if (
      mesh.isMesh &&
      !(o as THREE.InstancedMesh).isInstancedMesh &&
      !(o as THREE.SkinnedMesh).isSkinnedMesh &&
      !Array.isArray(mesh.material) &&
      mesh.geometry.attributes.position &&
      o.children.length === 0
    ) {
      const g = mesh.geometry;
      const mat = mesh.material as THREE.Material;
      const key = `${mat.uuid}|${g.index ? 'i' : 'n'}|${Object.keys(g.attributes).sort().join(',')}|${mesh.renderOrder}`;
      let bk = buckets.get(key);
      if (!bk) {
        bk = { mat, geos: [], cast: false, receive: false, order: mesh.renderOrder };
        buckets.set(key, bk);
      }
      _m.multiplyMatrices(_inv, mesh.matrixWorld);
      const cg = g.clone();
      cg.morphAttributes = {};
      cg.applyMatrix4(_m);
      bk.geos.push(cg);
      bk.cast ||= mesh.castShadow;
      bk.receive ||= mesh.receiveShadow;
      remove.push(mesh);
      return;
    }
    for (const c of o.children) visit(c);
  };
  for (const c of root.children) visit(c);
  let merged = 0;
  for (const bk of buckets.values()) {
    if (bk.geos.length < 2) {
      for (const g of bk.geos) g.dispose();
      continue;
    }
    const geo = mergeGeometries(bk.geos, false);
    for (const g of bk.geos) g.dispose();
    if (!geo) continue;
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, bk.mat);
    m.castShadow = bk.cast;
    m.receiveShadow = bk.receive;
    m.renderOrder = bk.order;
    m.name = 'merged';
    root.add(m);
    merged += bk.geos.length;
  }
  // Only drop the originals whose bucket was actually merged
  const mergedMats = new Set<string>();
  for (const [key, bk] of buckets) if (bk.geos.length >= 2) mergedMats.add(key);
  for (const mesh of remove) {
    const g = mesh.geometry;
    const key = `${(mesh.material as THREE.Material).uuid}|${g.index ? 'i' : 'n'}|${Object.keys(g.attributes).sort().join(',')}|${mesh.renderOrder}`;
    if (mergedMats.has(key)) mesh.parent?.remove(mesh);
  }
  return merged;
}
