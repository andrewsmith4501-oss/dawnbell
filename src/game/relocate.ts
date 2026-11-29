// Moves content that was built on the small design map out to its real spot in the wide world.
// Each object goes with the region its design position belongs to (see layout.ts).
import * as THREE from 'three';
import { designRegion, POCKET_X, regionScale, regionToWorld, type RegionDef } from './layout';
import type { SolidCollider } from './collision';
import { designTerrainHeight, getTerrainHeight } from './math';

/** The region a design point belongs to, or null for pocket rooms (which never move). */
function regionAt(x: number, z: number): RegionDef | null {
  return x > POCKET_X ? null : designRegion(x, z);
}

/** Where a design point of region r lands in the world. */
function mv(r: RegionDef | null, x: number, z: number): { x: number; z: number } {
  return r ? regionToWorld(r, x, z) : { x, z };
}

const _m = new THREE.Matrix4();

/** How much the ground rises or falls between a design spot and where it lands in the world.
 *  Near a region's edge the land blends into the wild terrain, so the ground there is not the
 *  design height: things built on it (chests, fences, rocks) move up or down with it instead
 *  of ending up half buried or floating. */
function groundDelta(r: RegionDef | null, dx: number, dz: number, w: { x: number; z: number }): number {
  if (!r) return 0;
  const d = getTerrainHeight(w.x, w.z) - designTerrainHeight(dx, dz);
  return Math.abs(d) < 0.02 ? 0 : Math.max(-4, Math.min(4, d));
}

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
      const r = regionAt(e[12], e[14]);
      const w = mv(r, e[12], e[14]);
      e[13] += groundDelta(r, e[12], e[14], w);
      e[12] = w.x;
      e[14] = w.z;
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
  const reg = regionAt(o.position.x, o.position.z);
  if (reg && o.userData.stretchZ) o.scale.z *= regionScale(reg);
  const w = mv(reg, o.position.x, o.position.z);
  o.position.y += groundDelta(reg, o.position.x, o.position.z, w);
  o.position.x = w.x;
  o.position.z = w.z;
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
  const r = regionAt(px, pz);
  if (!r) return;
  const dy = groundDelta(r, px, pz, mv(r, px, pz));
  if (dy && typeof item.y === 'number') item.y = (item.y as number) + dy;
  for (const [a, b] of PAIRS) {
    if (typeof item[a] === 'number' && typeof item[b] === 'number') {
      const w = mv(r, item[a] as number, item[b] as number);
      item[a] = w.x;
      item[b] = w.z;
    }
  }
  const col = item.collider as SolidCollider | undefined;
  if (col && typeof col === 'object' && !seen.has(col)) {
    seen.add(col);
    const w = mv(r, col.x, col.z);
    const cy = groundDelta(r, col.x, col.z, w);
    col.minY += cy;
    col.maxY += cy;
    col.x = w.x;
    col.z = w.z;
  }
}

export function relocateColliders(cols: SolidCollider[], seen: Set<unknown>, rep: RelocateReport): void {
  for (const c of cols) {
    if (seen.has(c)) continue;
    seen.add(c);
    noteStray(rep, 'collider ' + c.id, c.x, c.z);
    const reg = regionAt(c.x, c.z);
    if (reg && c.id.startsWith('fence_')) c.halfZ = (c.halfZ - 0.12) * regionScale(reg) + 0.12;
    const w = mv(reg, c.x, c.z);
    const cy = groundDelta(reg, c.x, c.z, w);
    c.minY += cy;
    c.maxY += cy;
    c.x = w.x;
    c.z = w.z;
  }
}
