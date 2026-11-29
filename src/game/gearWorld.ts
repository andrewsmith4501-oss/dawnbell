// Things lying in the world for the satchel: weapons dropped by foes and wild ingredients
// that grow by biome around the player. Uses the Blender models in wren.glb (W_*, F_*).
import * as THREE from 'three';
import { loadedModel } from './models';
import { WATER_Y, getTerrainHeight, hash2, sampleWorldPoint, type WorldPoint } from './math';
import { INGREDIENTS, WEAPONS, forageFor, type GearState, type IngredientId, type WeaponId } from './gear';

interface Pickup {
  kind: 'weapon' | 'food';
  id: WeaponId | IngredientId;
  x: number;
  y: number;
  z: number;
  obj: THREE.Object3D;
  phase: number;
  key?: string;
  cell?: string;
}

const CELL = 22;
const RANGE = 3;
const _wp: WorldPoint = { h: 0, biome: 'meadow', road: 0, forest: 0, kind: 'meadow', region: 0, dx: 0, dz: 0 };

function modelClone(name: string): THREE.Object3D | null {
  const src = loadedModel('wren')?.scene.getObjectByName(name);
  if (!src) return null;
  const c = src.clone(true);
  c.position.set(0, 0, 0);
  c.rotation.set(0, 0, 0);
  c.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat && !mat.vertexColors && m.geometry.getAttribute('color')) {
        m.material = mat.clone();
        (m.material as THREE.MeshStandardMaterial).vertexColors = true;
      }
    }
  });
  return c;
}

const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
const beamGeo = new THREE.CylinderGeometry(0.05, 0.22, 2.4, 10, 1, true);
const ringGeo = new THREE.RingGeometry(0.28, 0.4, 24);

export class GearWorld {
  readonly group = new THREE.Group();
  private pickups: Pickup[] = [];
  private cells = new Set<string>();
  private lastCell = '';

  constructor(private blocked: (x: number, z: number) => boolean) {
    this.group.name = 'gear-world';
  }

  /** A weapon left on the ground (dropped by a foe, or thrown out of a full pack). */
  dropWeapon(id: WeaponId, x: number, y: number, z: number): void {
    const g = new THREE.Group();
    const m = modelClone(WEAPONS[id].model);
    if (m) {
      m.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI);
      m.position.y = 0.06;
      g.add(m);
    }
    const beam = new THREE.Mesh(beamGeo, glowMat);
    beam.position.y = 1.2;
    g.add(beam);
    g.position.set(x, y, z);
    this.group.add(g);
    this.pickups.push({ kind: 'weapon', id, x, y, z, obj: g, phase: 0 });
  }

  private spawnFood(id: IngredientId, x: number, y: number, z: number, key: string, cell: string): void {
    const model = INGREDIENTS[id].model;
    const g = new THREE.Group();
    const m = model ? modelClone(model) : null;
    if (m) {
      m.scale.setScalar(2.2);
      g.add(m);
    }
    const ring = new THREE.Mesh(ringGeo, glowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);
    g.position.set(x, y, z);
    this.group.add(g);
    this.pickups.push({ kind: 'food', id, x, y, z, obj: g, phase: hash2(x | 0, z | 0) * 6, key, cell });
  }

  /** Grow ingredients in the cells around the player and drop the ones far away. */
  private stream(px: number, pz: number, gear: GearState): void {
    const cx = Math.floor(px / CELL);
    const cz = Math.floor(pz / CELL);
    const sig = cx + ',' + cz;
    if (sig === this.lastCell) return;
    this.lastCell = sig;
    if (!loadedModel('wren')) {
      this.lastCell = '';
      return;
    }
    const want = new Set<string>();
    const picked = new Set(gear.picked);
    for (let j = cz - RANGE; j <= cz + RANGE; j++)
      for (let i = cx - RANGE; i <= cx + RANGE; i++) {
        const key = i + ',' + j;
        want.add(key);
        if (this.cells.has(key)) continue;
        this.cells.add(key);
        for (let k = 0; k < 2; k++) {
          const fk = `f${key},${k}`;
          if (picked.has(fk)) continue;
          const x = (i + 0.1 + hash2(i * 3 + k, j * 7 + 1) * 0.8) * CELL;
          const z = (j + 0.1 + hash2(i * 5 + 2, j * 3 + k + 4) * 0.8) * CELL;
          const p = sampleWorldPoint(x, z, _wp);
          if (p.h < WATER_Y + 0.4 || p.road > 0.08) continue;
          const id = forageFor(p.biome, p.h, hash2(i * 11 + k * 5, j * 13 + 3));
          if (!id || this.blocked(x, z)) continue;
          this.spawnFood(id, x, getTerrainHeight(x, z), z, fk, key);
        }
      }
    for (const key of [...this.cells]) {
      if (want.has(key)) continue;
      this.cells.delete(key);
      this.pickups = this.pickups.filter((p) => {
        if (p.cell !== key) return true;
        p.obj.removeFromParent();
        return false;
      });
    }
  }

  /** Bob the pickups and collect what the player walks over. */
  update(dt: number, px: number, py: number, pz: number, gear: GearState, onTake: (p: { kind: 'weapon' | 'food'; id: string; x: number; y: number; z: number }) => boolean): void {
    this.stream(px, pz, gear);
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.phase += dt;
      if (p.kind === 'food') {
        const c = p.obj.children[0];
        if (c) c.rotation.y = p.phase * 0.6;
      }
      if (Math.hypot(p.x - px, p.z - pz) < 1.4 && Math.abs(p.y - py) < 2) {
        if (!onTake(p)) continue;
        if (p.key) gear.picked.push(p.key);
        if (gear.picked.length > 400) gear.picked.splice(0, gear.picked.length - 400);
        p.obj.removeFromParent();
        this.pickups.splice(i, 1);
      }
    }
  }

  /** Nearest weapon lying within r of (x, z), so raiders can arm themselves. */
  findWeapon(x: number, z: number, r: number): { x: number; z: number; id: string; ref: unknown } | null {
    let best: Pickup | null = null;
    let bd = r;
    for (const p of this.pickups) {
      if (p.kind !== 'weapon') continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= bd) {
        bd = d;
        best = p;
      }
    }
    return best ? { x: best.x, z: best.z, id: best.id, ref: best } : null;
  }

  /** A raider picks a weapon up off the ground. */
  takeWeapon(ref: unknown): boolean {
    const i = this.pickups.indexOf(ref as Pickup);
    if (i < 0) return false;
    this.pickups[i].obj.removeFromParent();
    this.pickups.splice(i, 1);
    return true;
  }

  /** A weapon model on its own (for a raider's hand). */
  weaponModel(id: WeaponId): THREE.Object3D | null {
    return modelClone(WEAPONS[id].model);
  }

    /** Clear everything (new game). */
  reset(): void {
    for (const p of this.pickups) p.obj.removeFromParent();
    this.pickups = [];
    this.cells.clear();
    this.lastCell = '';
  }
}
