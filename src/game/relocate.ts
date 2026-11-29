// Moves content that was built on the small design map out to its real spot in the wide world.
// Each object goes with the region its design position belongs to (see layout.ts).
import * as THREE from 'three';
import { designRegion, POCKET_X, type RegionDef } from './layout';
import type { SolidCollider } from './collision';

function offsetAt(x: number, z: number): { dx: number; dz: number; r: RegionDef } {
  if (x > POCKET_X) return { dx: 0, dz: 0, r: designRegion(0, 0) };
  const r = designRegion(x, z);
  return { dx: r.wx - r.cx, dz: r.wz - r.cz, r };
}

const _m = new THREE.Matrix4();

export interface RelocateReport {
  /** Design positions that sat outside every region (moved with the nearest one) */
  strays: Array<{ what: string; x: number; z: number; region: string }>;
}

function noteStray(rep: RelocateReport, what: string, x: number, z: number): void {
  if (x > POCKET_X) return;
  const r = designRegion(x, z);
  if (Math.hypot(x - r.cx, z - r.cz) > r.r * 1.02) rep.strays.push({ what, x: Math.round(x), z: Math.round(z), region: r.id });
}

/** Move one object (and, for containers sitting at the origin, its children one by one). */
export function relocateNode(o: THREE.Object3D, skip: Set<THREE.Object3D>, rep: RelocateReport): void {
  if (skip.has(o)) return;
  if (o instanceof THREE.InstancedMesh) {
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, _m);
      const e = _m.elements;
      const off = offsetAt(e[12], e[14]);
      if (off.dx === 0 && off.dz === 0) continue;
      e[12] += off.dx;
      e[14] += off.dz;
      o.setMatrixAt(i, _m);
    }
    o.instanceMatrix.needsUpdate = true;
    o.computeBoundingSphere();
    o.computeBoundingBox();
    return;
  }
  const atOrigin = Math.abs(o.position.x) < 1e-6 && Math.abs(o.position.z) < 1e-6;
  const plain = o.rotation.x === 0 && o.rotation.y === 0 && o.rotation.z === 0 && o.scale.x === 1 && o.scale.z === 1;
  if (atOrigin && plain && o.children.length > 0 && !(o instanceof THREE.Mesh)) {
    for (const c of [...o.children]) relocateNode(c, skip, rep);
    return;
  }
  noteStray(rep, o.name || o.type, o.position.x, o.position.z);
  const off = offsetAt(o.position.x, o.position.z);
  o.position.x += off.dx;
  o.position.z += off.dz;
}

type Pt = Record<string, unknown>;
const PAIRS: Array<[string, string]> = [
  ['x', 'z'],
  ['homeX', 'homeZ'],
  ['centerX', 'centerZ'],
];

/** Move a plain data record (prop, sign, NPC...) that stores its position in x/z style fields. */
export function relocateRecord(item: Pt, seen: Set<unknown>, rep: RelocateReport, what = 'record'): void {
  if (seen.has(item)) return;
  seen.add(item);
  let px: number | undefined;
  let pz: number | undefined;
  for (const [a, b] of PAIRS) {
    if (typeof item[a] === 'number' && typeof item[b] === 'number') {
      px = item[a] as number;
      pz = item[b] as number;
      break;
    }
  }
  if (px === undefined || pz === undefined) return;
  noteStray(rep, what, px, pz);
  const off = offsetAt(px, pz);
  if (off.dx === 0 && off.dz === 0) return;
  for (const [a, b] of PAIRS) {
    if (typeof item[a] === 'number' && typeof item[b] === 'number') {
      item[a] = (item[a] as number) + off.dx;
      item[b] = (item[b] as number) + off.dz;
    }
  }
  const col = item.collider as SolidCollider | undefined;
  if (col && typeof col === 'object' && !seen.has(col)) {
    seen.add(col);
    col.x += off.dx;
    col.z += off.dz;
  }
}

export function relocateColliders(cols: SolidCollider[], seen: Set<unknown>, rep: RelocateReport): void {
  for (const c of cols) {
    if (seen.has(c)) continue;
    seen.add(c);
    noteStray(rep, 'collider ' + c.id, c.x, c.z);
    const off = offsetAt(c.x, c.z);
    c.x += off.dx;
    c.z += off.dz;
  }
}
