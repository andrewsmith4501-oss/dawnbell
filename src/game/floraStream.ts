// Trees, bushes, rocks, flowers and grass for the wide world, grown chunk by chunk around the
// player. Close trees use the full storybook tree; distant ones use a two-block stand-in so
// forests still show on the hills far away.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadModel } from './models';
import { WATER_Y, fbm2, getTerrainHeight, hash2, sampleWorldPoint, smoothstep, type WorldPoint } from './math';
import type { MaterialLibrary } from './voxelBuilder';
import type { SolidCollider } from './collision';
import { CHUNK } from './terrainStream';
import { GRASS_FIELD_TIERS, GrassField, type GrassFieldSettings } from './grassField';

export interface FloraSettings {
  detailRadius: number;
  liteRadius: number;
  grassRadius: number;
  maxDetailTrees: number;
  maxLiteTrees: number;
  /** Multiplier on how many trees grow */
  density: number;
  /** Use the denser Blender meshes for crowns, bushes and rocks */
  hiPoly?: boolean;
  /** Thick wind-swept grass right around the player */
  field: GrassFieldSettings;
}

export const FLORA_TIERS: Record<'low' | 'medium' | 'high', FloraSettings> = {
  low: { detailRadius: 110, liteRadius: 420, grassRadius: 46, maxDetailTrees: 1500, maxLiteTrees: 6000, density: 0.75, field: GRASS_FIELD_TIERS.low },
  medium: { detailRadius: 150, liteRadius: 620, grassRadius: 60, maxDetailTrees: 2600, maxLiteTrees: 11000, density: 0.9, field: GRASS_FIELD_TIERS.medium },
  high: { detailRadius: 200, liteRadius: 880, grassRadius: 78, maxDetailTrees: 4200, maxLiteTrees: 20000, density: 1, hiPoly: true, field: GRASS_FIELD_TIERS.high },
};

type TreeKind = 'oak' | 'blossom' | 'birch' | 'willow' | 'snowpine' | 'pine' | 'palm' | 'ashen';

const PALETTES: Record<TreeKind, string[]> = {
  oak: ['#348230', '#48a03c', '#58b448', '#74cc58'],
  blossom: ['#e688b2', '#f8b2d0', '#ffc4de', '#ffd8e8'],
  birch: ['#d49228', '#ebb038', '#f6c446', '#ffe072'],
  willow: ['#367a52', '#4a9662', '#5ca870', '#76be82'],
  snowpine: ['#2a5c4c', '#3c7462', '#d2e4f0', '#eff7fc'],
  pine: ['#21523a', '#2b6244', '#357050', '#41805a'],
  palm: ['#4e8e38', '#68ab46', '#7ec254', '#94d464'],
  ashen: ['#3a363c', '#4a4244', '#5c4b48', '#7c4c3a'],
};

// Which instanced parts each kind of plant is made of
const PART_NAMES = [
  'trunk', 'roots', 'branchL', 'branchR', 'lowC', 'sideCA', 'sideCB', 'topC', // detailed tree 0-7
  'liteTrunk', 'liteCrown', 'liteTop', // distant tree 8-10
  'bushBase', 'bushTop', 'berry', // 11-13
  'rockMain', 'rockSub', 'rockMoss', // 14-16
  'flowerStem', 'flowerHead', // 17-18
  'grassA', 'grassB', // 19-20
] as const;
const P = Object.fromEntries(PART_NAMES.map((n, i) => [n, i])) as Record<(typeof PART_NAMES)[number], number>;
const DETAIL_TREE = [0, 1, 2, 3, 4, 5, 6, 7];
const LITE_TREE = [8, 9, 10];
const SMALL = [11, 12, 13, 14, 15, 16, 17, 18];
const GRASS = [19, 20];

class PartBuf {
  m: number[] = [];
  c: number[] = [];
  push(mat: THREE.Matrix4, col: THREE.Color): void {
    for (let i = 0; i < 16; i++) this.m.push(mat.elements[i]);
    this.c.push(col.r, col.g, col.b);
  }
  get count(): number {
    return this.c.length / 3;
  }
}

interface FloraChunk {
  key: string;
  cx: number;
  cz: number;
  parts: Array<{ m: Float32Array; c: Float32Array; n: number }>;
  trees: Array<{ x: number; z: number; y: number; s: number }>;
  rocks: Array<{ x: number; z: number; y: number; s: number }>;
  colliders: SolidCollider[] | null;
}

const _d = new THREE.Object3D();

/* ---------- Blender flora geometry, shared with the hand-placed instanced flora in world.ts ---------- */
const CROWNS = new Set(['lowC', 'sideCA', 'sideCB', 'topC', 'liteCrown', 'liteTop', 'bushBase', 'bushTop']);
const boxToPart = new Map<string, string>();
const geoCache = new Map<string, THREE.BufferGeometry>();
const boxKey = (w: number, h: number, d: number) => `${w.toFixed(2)},${h.toFixed(2)},${d.toFixed(2)}`;

export function floraGeometry(g: GLTF, name: string, hi: boolean): THREE.BufferGeometry | null {
  const ck = name + (hi ? '_hi' : '');
  const cached = geoCache.get(ck);
  if (cached) return cached;
  const src = ((hi && g.scene.getObjectByName(name + '_hi')) || g.scene.getObjectByName(name)) as THREE.Mesh | undefined;
  if (!src?.isMesh) return null;
  const geo = src.geometry.clone();
  const pos = geo.getAttribute('position');
  if (!geo.getAttribute('uv')) {
    const uv = new Float32Array(pos.count * 2);
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      uv[k * 2] = x * 0.9 + z * 0.6;
      uv[k * 2 + 1] = y + (x - z) * 0.3;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  if (CROWNS.has(name)) {
    // soft, rounded light on foliage: bend normals towards the clump's centre-out direction
    const nrm = geo.getAttribute('normal');
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.set(pos.getX(k), pos.getY(k) * 1.4, pos.getZ(k)).normalize();
      n.set(nrm.getX(k), nrm.getY(k), nrm.getZ(k)).lerp(v, 0.75).normalize();
      nrm.setXYZ(k, n.x, n.y, n.z);
    }
  }
  geoCache.set(ck, geo);
  return geo;
}

const vcMats = new Map<THREE.Material, THREE.Material>();
function withVertexColors(m: THREE.Material): THREE.Material {
  let c = vcMats.get(m);
  if (!c) {
    c = m.clone();
    (c as THREE.MeshStandardMaterial).vertexColors = true;
    c.onBeforeCompile = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    c.customProgramCacheKey = () => key + '-vc';
    vcMats.set(m, c);
  }
  return c;
}

/** Swap box-shaped instanced flora anywhere under root for the Blender shapes. */
export function swapBoxFlora(root: THREE.Object3D, g: GLTF, hi: boolean): number {
  let n = 0;
  root.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || im.geometry.type !== 'BoxGeometry') return;
    const p = (im.geometry as THREE.BoxGeometry).parameters;
    const part = boxToPart.get(boxKey(p.width, p.height, p.depth));
    if (!part) return;
    const geo = floraGeometry(g, part, hi);
    if (!geo) return;
    im.geometry = geo;
    im.material = Array.isArray(im.material) ? im.material.map(withVertexColors) : withVertexColors(im.material);
    n++;
  });
  return n;
}
const _c = new THREE.Color();
const _wp: WorldPoint = { h: 0, biome: 'meadow', road: 0, forest: 0, kind: 'meadow', region: 0, dx: 0, dz: 0 };

export class FloraStreamer {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private chunks = new Map<string, FloraChunk>();
  private settings: FloraSettings;
  private colliders: SolidCollider[];
  private exclusions: Array<{ x: number; z: number; r: number }> = [];
  private shownSig = '';
  private lastPx = NaN;
  private lastPz = NaN;
  private dirty = true;
  readonly field: GrassField;

  constructor(mats: MaterialLibrary, settings: FloraSettings, colliders: SolidCollider[], grassUniforms: { uTime: { value: number } }) {
    this.settings = settings;
    this.colliders = colliders;
    this.group.name = 'flora-stream';
    this.field = new GrassField(settings.field, grassUniforms.uTime, (x, z, pad) => this.underBuilding(x, z, pad));
    this.group.add(this.field.mesh);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mats.texWood, roughness: 0.88, bumpMap: mats.bumpWood, bumpScale: 0.045 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mats.texCloth, roughness: 0.82 });
    const plainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mats.texStone ?? null, roughness: 0.9 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float tip = clamp((position.y + 0.21) / 0.42, 0.0, 1.0);
         tip *= tip;
         #ifdef USE_INSTANCING
           vec3 instPos = instanceMatrix[3].xyz;
           transformed.x += sin(uTime * 2.4 + instPos.x * 0.38 + instPos.z * 0.32) * 0.14 * tip;
         #endif`
      );
    };
    grassMat.customProgramCacheKey = () => 'dawnbell-grass-stream';
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    const defs: Array<[THREE.BufferGeometry, THREE.Material, boolean]> = [
      [box(0.76, 3.35, 0.76), trunkMat, true],
      [box(1.42, 0.65, 1.42), trunkMat, false],
      [box(0.38, 1.55, 0.38), trunkMat, true],
      [box(0.38, 1.55, 0.38), trunkMat, true],
      [box(2.7, 1.45, 2.7), leafMat, true],
      [box(2.15, 1.35, 2.15), leafMat, true],
      [box(1.95, 1.25, 1.95), leafMat, true],
      [box(1.65, 1.05, 1.65), leafMat, true],
      [box(0.8, 3.6, 0.8), plainMat, false],
      [box(3.3, 2.3, 3.3), plainMat, false],
      [box(2.0, 1.4, 2.0), plainMat, false],
      [box(1.15, 0.76, 1.15), leafMat, true],
      [box(0.76, 0.48, 0.76), leafMat, false],
      [box(0.18, 0.18, 0.18), plainMat, false],
      [box(1.35, 0.9, 1.15), rockMat, true],
      [box(0.85, 0.62, 0.85), rockMat, false],
      [box(0.92, 0.16, 0.78), leafMat, false],
      [box(0.08, 0.28, 0.08), plainMat, false],
      [box(0.24, 0.14, 0.24), plainMat, false],
      [box(0.08, 0.42, 0.18), grassMat, false],
      [box(0.18, 0.34, 0.08), grassMat, false],
    ];
    defs.forEach(([geo], i) => {
      const p = (geo as THREE.BoxGeometry).parameters;
      boxToPart.set(boxKey(p.width, p.height, p.depth), PART_NAMES[i]);
    });
    const caps = this.capacities();
    defs.forEach(([geo, mat, shadow], i) => {
      const im = new THREE.InstancedMesh(geo, mat, caps[i]);
      im.count = 0;
      im.castShadow = shadow;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, _c.set('#ffffff'));
      im.name = 'flora-' + PART_NAMES[i];
      this.meshes.push(im);
      this.group.add(im);
    });
    // Swap the boxes for Blender-made organic shapes once they arrive
    this.floraMats = [trunkMat, leafMat, plainMat, rockMat, grassMat];
    leafMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 lp = instanceMatrix[3].xyz;
           float sway = (position.y + 1.0) * 0.045;
           transformed.x += sin(uTime * 1.1 + lp.x * 0.13 + lp.z * 0.07) * sway;
           transformed.z += cos(uTime * 0.9 + lp.z * 0.11) * sway * 0.6;
         #endif`
      );
    };
    leafMat.customProgramCacheKey = () => 'dawnbell-leaf-sway';
    loadModel('flora')
      .then((g) => {
        this.useModels(g);
        this.onModels?.(g);
      })
      .catch((e) => console.warn('Flora models failed to load; keeping block flora', e));
  }

  private floraMats: THREE.MeshStandardMaterial[] = [];
  /** Called once the Blender flora has loaded */
  onModels?: (g: GLTF) => void;

  private models: GLTF | null = null;

  private useModels(g: GLTF): void {
    this.models = g;
    this.meshes.forEach((im, i) => {
      const geo = floraGeometry(g, PART_NAMES[i], !!this.settings.hiPoly);
      if (geo) im.geometry = geo;
    });
    for (const m of this.floraMats) {
      m.vertexColors = true;
      m.needsUpdate = true;
    }
  }

  private capacities(): number[] {
    const s = this.settings;
    return PART_NAMES.map((_, i) => {
      if (DETAIL_TREE.includes(i)) return s.maxDetailTrees;
      if (LITE_TREE.includes(i)) return s.maxLiteTrees;
      if (GRASS.includes(i)) return 9000;
      return 5000;
    });
  }

  /** Keep flora out of a circle (buildings, camps, plazas). */
  addExclusion(x: number, z: number, r: number): void {
    this.exclusions.push({ x, z, r });
    this.field.reset();
    // Regrow chunks that overlap it
    for (const [key, ch] of this.chunks) {
      const cx = (ch.cx + 0.5) * CHUNK;
      const cz = (ch.cz + 0.5) * CHUNK;
      if (Math.abs(cx - x) < CHUNK * 0.5 + r && Math.abs(cz - z) < CHUNK * 0.5 + r) {
        this.dropColliders(ch);
        this.chunks.delete(key);
      }
    }
    this.dirty = true;
  }

  /** Inside a house, plaza or camp footprint (ignores the towns' big outer-quarter zones). */
  underBuilding(x: number, z: number, pad = 0): boolean {
    for (const e of this.exclusions) {
      if (e.r > 24) continue;
      const dx = x - e.x;
      const dz = z - e.z;
      const rr = e.r + pad - 2;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  }

  private excluded(x: number, z: number, pad: number): boolean {
    for (let i = 0; i < this.exclusions.length; i++) {
      const e = this.exclusions[i];
      const dx = x - e.x;
      const dz = z - e.z;
      const rr = e.r + pad;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  }

  private grow(cx: number, cz: number): FloraChunk {
    const bufs = PART_NAMES.map(() => new PartBuf());
    const trees: FloraChunk['trees'] = [];
    const rocks: FloraChunk['rocks'] = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    const sp = 4.6;
    const n = Math.floor(CHUNK / sp);
    const dens = this.settings.density;
    const near = this.exclusions.filter((e) => e.x > x0 - e.r - 4 && e.x < x0 + CHUNK + e.r + 4 && e.z > z0 - e.r - 4 && e.z < z0 + CHUNK + e.r + 4);
    const blocked = (x: number, z: number, pad: number) => {
      for (const e of near) if (Math.hypot(x - e.x, z - e.z) < e.r + pad) return true;
      return false;
    };
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const hx = cx * 64 + i;
        const hz = cz * 64 + j;
        const x = x0 + (i + 0.15 + hash2(hx, hz * 3 + 1) * 0.7) * sp;
        const z = z0 + (j + 0.15 + hash2(hx * 5 + 2, hz) * 0.7) * sp;
        const p = sampleWorldPoint(x, z, _wp);
        if (p.region > 0.96) continue;
        if (p.h < WATER_Y + 0.7 || p.road > 0.12) continue;
        const h1 = getTerrainHeight(x + 1.4, z);
        const h2 = getTerrainHeight(x, z + 1.4);
        const slope = Math.max(Math.abs(h1 - p.h), Math.abs(h2 - p.h)) / 1.4;
        if (slope > 0.62) continue;
        if (blocked(x, z, 2.4)) continue;
        const roll = hash2(hx * 7 + 3, hz * 11 + 5);
        const patch = smoothstep(0.32, 0.64, fbm2(x * 0.011 + 3.3, z * 0.011 - 1.7, 2));
        const treeChance = p.forest * (0.15 + 0.85 * patch) * 0.48 * dens;
        const biome = p.biome;
        if (roll < treeChance && slope < 0.5) {
          let kind: TreeKind = 'oak';
          const r2 = hash2(hx * 13 + 7, hz * 3 + 9);
          if (biome === 'snow' || (biome === 'peak' && p.h > 34)) kind = 'snowpine';
          else if (p.kind === 'alpine' || biome === 'peak') kind = 'pine';
          else if (biome === 'desert') kind = 'palm';
          else if (biome === 'wilds') kind = 'ashen';
          else if (biome === 'swamp') kind = 'willow';
          else if (biome === 'highland') kind = r2 < 0.55 ? 'birch' : r2 < 0.8 ? 'pine' : 'oak';
          else if (p.kind === 'forest') kind = r2 < 0.58 ? 'oak' : r2 < 0.8 ? 'birch' : 'pine';
          else kind = r2 < 0.17 ? 'blossom' : 'oak';
          const s = 0.85 + hash2(hx * 17 + 1, hz * 19 + 2) * 0.5 + (p.kind === 'forest' ? 0.1 : 0);
          const rot = hash2(hx * 5 + 11, hz * 13 + 3) * Math.PI * 2;
          this.addTree(bufs, kind, x, p.h, z, s, rot, hx * 31 + hz);
          trees.push({ x, z, y: p.h, s });
          continue;
        }
        const green = biome === 'meadow' || biome === 'highland' || biome === 'village';
        const rocky = biome === 'peak' || biome === 'snow' || biome === 'canyon' || biome === 'wilds' || p.kind === 'hills';
        const r3 = hash2(hx * 3 + 17, hz * 7 + 23);
        if (r3 < (rocky ? 0.07 : 0.025) && !blocked(x, z, 1.6)) {
          const rs = 0.78 + hash2(hx, hz * 9) * (rocky ? 1.6 : 0.85);
          this.addRock(bufs, x, p.h, z, rs, hash2(hx * 9, hz) * Math.PI, biome);
          rocks.push({ x, z, y: p.h, s: rs });
        } else if (green && r3 < 0.08 && p.forest > 0.2) {
          this.addBush(bufs, x, p.h, z, 0.8 + hash2(hx, hz * 2 + 9) * 0.45, hx + hz);
        } else if ((green || biome === 'swamp') && r3 < 0.3) {
          const fc = ['#fff6e0', '#ffd84a', '#f59ac0', '#a8d4ff', '#ff8a5a'][(hx + hz * 3) % 5];
          if (r3 < 0.17) this.addFlower(bufs, x, p.h, z, fc);
          else this.addGrass(bufs, x, p.h, z, 0.78 + hash2(hx, hz + 61) * 0.65, hash2(hx + 62, hz) * Math.PI, biome === 'swamp');
          // A second tuft nearby makes the meadows read as grassy
          if (r3 > 0.2) this.addGrass(bufs, x + 1.3, getTerrainHeight(x + 1.3, z + 0.7), z + 0.7, 0.7, r3 * 9, biome === 'swamp');
        }
      }
    }
    return {
      key: `${cx},${cz}`,
      cx,
      cz,
      parts: bufs.map((b) => ({ m: new Float32Array(b.m), c: new Float32Array(b.c), n: b.count })),
      trees,
      rocks,
      colliders: null,
    };
  }

  private put(bufs: PartBuf[], part: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number, hex: string, light = 0): void {
    _d.position.set(x, y, z);
    _d.rotation.set(rx, ry, rz);
    _d.scale.set(sx, sy, sz);
    _d.updateMatrix();
    _c.set(hex);
    if (light) _c.offsetHSL(0, 0, light);
    bufs[part].push(_d.matrix, _c);
  }

  private addTree(bufs: PartBuf[], kind: TreeKind, x: number, y: number, z: number, s: number, rot: number, seed: number): void {
    const bark = kind === 'birch' ? '#e0d8c8' : kind === 'ashen' ? '#3a3034' : '#6c492a';
    const pal = PALETTES[kind];
    const j = (k: number) => (hash2(seed, k) - 0.5) * 0.06;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const tall = kind === 'pine' || kind === 'snowpine' ? 1.18 : kind === 'palm' ? 1.25 : 1;
    this.put(bufs, P.trunk, x, y + 1.45 * s * tall, z, 0, rot, 0, s, s * tall, s, bark, j(1));
    this.put(bufs, P.roots, x, y + 0.12 * s, z, 0, rot + Math.PI / 4, 0, s, s, s, bark, j(1));
    this.put(bufs, P.branchL, x + cosR * 0.62 * s, y + 2.75 * s * tall, z + sinR * 0.62 * s, 0, rot, -0.58, s, s, s, bark, j(1));
    this.put(bufs, P.branchR, x - cosR * 0.55 * s, y + 2.95 * s * tall, z - sinR * 0.55 * s, 0, rot, 0.54, s, s, s, bark, j(1));
    if (kind === 'pine' || kind === 'snowpine') {
      // Stacked tiers narrowing to a point
      const ty = y + 2.6 * s * tall;
      this.put(bufs, P.lowC, x, ty, z, 0, rot, 0, s * 1.05, s * 0.9, s * 1.05, pal[0], j(2));
      this.put(bufs, P.sideCA, x, ty + 1.25 * s, z, 0, rot + 0.4, 0, s * 0.95, s, s * 0.95, pal[1], j(3));
      this.put(bufs, P.sideCB, x, ty + 2.35 * s, z, 0, rot + 0.8, 0, s * 0.72, s, s * 0.72, pal[2], j(4));
      this.put(bufs, P.topC, x, ty + 3.3 * s, z, 0, rot + 0.2, 0, s * 0.55, s, s * 0.55, pal[3], j(5));
      return;
    }
    this.put(bufs, P.lowC, x, y + 3.55 * s * tall, z, 0, rot, 0, s, s, s, pal[0], j(2));
    this.put(bufs, P.sideCA, x + cosR * 0.95 * s, y + 4.15 * s * tall, z + sinR * 0.95 * s, 0, rot + 0.35, 0, s, s, s, pal[1], j(3));
    this.put(bufs, P.sideCB, x - cosR * 0.85 * s + sinR * 0.45 * s, y + 4.45 * s * tall, z - sinR * 0.85 * s - cosR * 0.45 * s, 0, rot - 0.42, 0, s, s, s, pal[2], j(4));
    this.put(bufs, P.topC, x + sinR * 0.2 * s, y + 5.25 * s * tall, z - cosR * 0.2 * s, 0, rot + 0.2, 0, s, s, s, pal[3], j(5));
    // Distant stand-in
  }

  private addLite(bufs: PartBuf[], kind: TreeKind, x: number, y: number, z: number, s: number, rot: number): void {
    const pal = PALETTES[kind];
    const bark = kind === 'birch' ? '#cfc6b4' : '#5e4026';
    const pine = kind === 'pine' || kind === 'snowpine';
    this.put(bufs, P.liteTrunk, x, y + 1.6 * s, z, 0, rot, 0, s, s, s, bark);
    this.put(bufs, P.liteCrown, x, y + (pine ? 3.4 : 3.9) * s, z, 0, rot, 0, s * (pine ? 0.95 : 1), s * (pine ? 1.25 : 1), s * (pine ? 0.95 : 1), pal[1]);
    this.put(bufs, P.liteTop, x, y + (pine ? 5.6 : 5.2) * s, z, 0, rot, 0, s * (pine ? 0.7 : 1), s, s * (pine ? 0.7 : 1), pal[pine ? 2 : 3]);
  }

  private addRock(bufs: PartBuf[], x: number, y: number, z: number, s: number, rot: number, biome: string): void {
    const hex = biome === 'canyon' ? '#9a6a48' : biome === 'desert' ? '#c8a670' : biome === 'wilds' ? '#4a4248' : biome === 'snow' ? '#a8b2c0' : '#8a8a8a';
    this.put(bufs, P.rockMain, x, y + 0.3 * s, z, 0, rot, 0, s, s, s, hex);
    this.put(bufs, P.rockSub, x + 0.55 * s, y + 0.2 * s, z - 0.3 * s, 0, rot + 0.6, 0, s, s, s, hex, -0.05);
    this.put(bufs, P.rockMoss, x, y + 0.78 * s, z, 0, rot, 0, s, s, s, biome === 'snow' ? '#f0f6fc' : '#4c8a3c');
  }

  private addBush(bufs: PartBuf[], x: number, y: number, z: number, s: number, seed: number): void {
    const rot = hash2(seed, 3) * 3;
    this.put(bufs, P.bushBase, x, y + 0.3 * s, z, 0, rot, 0, s, s, s, '#3a9236', (hash2(seed, 5) - 0.5) * 0.08);
    this.put(bufs, P.bushTop, x, y + 0.7 * s, z, 0, rot, 0, s, s, s, '#58b848', (hash2(seed, 6) - 0.5) * 0.08);
    this.put(bufs, P.berry, x + 0.32 * s, y + 0.54 * s, z + 0.28 * s, 0, rot, 0, s, s, s, '#e8423a');
  }

  private addFlower(bufs: PartBuf[], x: number, y: number, z: number, hex: string): void {
    this.put(bufs, P.flowerStem, x, y + 0.14, z, 0, 0, 0, 1, 1, 1, '#4a9a3a');
    this.put(bufs, P.flowerHead, x, y + 0.32, z, 0, x * 3, 0, 1, 1, 1, hex);
  }

  private addGrass(bufs: PartBuf[], x: number, y: number, z: number, s: number, rot: number, swamp: boolean): void {
    this.put(bufs, P.grassA, x, y + 0.18 * s, z, 0.14, rot, 0.1, s, s, s, swamp ? '#567a46' : '#4ea63c', (hash2(x | 0, z | 0) - 0.5) * 0.1);
    this.put(bufs, P.grassB, x + 0.06, y + 0.14 * s, z - 0.05, -0.12, rot + 0.85, -0.1, s, s, s, swamp ? '#6a8a52' : '#68c04e');
  }

  /** Distant trees reuse the detailed tree's spots (so forests don't shift as you walk up). */
  private liteFor(ch: FloraChunk): { m: Float32Array; c: Float32Array; n: number }[] {
    const cached = (ch as FloraChunk & { lite?: { m: Float32Array; c: Float32Array; n: number }[] }).lite;
    if (cached) return cached;
    const bufs = PART_NAMES.map(() => new PartBuf());
    for (const t of ch.trees) {
      const p = sampleWorldPoint(t.x, t.z, _wp);
      const biome = p.biome;
      const kind: TreeKind =
        biome === 'snow' ? 'snowpine' : p.kind === 'alpine' || biome === 'peak' ? 'pine' : biome === 'desert' ? 'palm' : biome === 'wilds' ? 'ashen' : biome === 'swamp' ? 'willow' : biome === 'highland' ? 'birch' : 'oak';
      this.addLite(bufs, kind, t.x, t.y, t.z, t.s, (t.x * 7.1) % 6.28);
    }
    const lite = bufs.map((b) => ({ m: new Float32Array(b.m), c: new Float32Array(b.c), n: b.count }));
    (ch as FloraChunk & { lite?: unknown }).lite = lite;
    return lite;
  }

  private addColliders(ch: FloraChunk): void {
    if (ch.colliders) return;
    ch.colliders = [];
    ch.trees.forEach((t, i) => {
      ch.colliders!.push({ id: `wtree_${ch.key}_${i}`, kind: 'cylinder', x: t.x, z: t.z, minY: t.y - 0.5, maxY: t.y + 3.5 * t.s, halfX: 0.58 * t.s, halfZ: 0.58 * t.s, blocksCamera: false, climbable: true, active: true });
    });
    ch.rocks.forEach((r, i) => {
      ch.colliders!.push({ id: `wrock_${ch.key}_${i}`, kind: 'cylinder', x: r.x, z: r.z, minY: r.y - 0.35, maxY: r.y + 0.88 * r.s, halfX: 0.72 * r.s, halfZ: 0.72 * r.s, stepUp: true, blocksCamera: false, climbable: false, active: true });
    });
    this.colliders.push(...ch.colliders);
  }

  private dropColliders(ch: FloraChunk): void {
    if (!ch.colliders) return;
    const set = new Set(ch.colliders);
    for (let i = this.colliders.length - 1; i >= 0; i--) if (set.has(this.colliders[i])) this.colliders.splice(i, 1);
    ch.colliders = null;
  }

  /** Grow and show flora around the player, spending at most budgetMs growing new chunks. */
  update(px: number, pz: number, budgetMs: number): void {
    this.field.update(px, pz, Math.max(0.5, budgetMs * 0.35));
    const moved = Number.isNaN(this.lastPx) || Math.hypot(px - this.lastPx, pz - this.lastPz) > 10;
    if (!moved && !this.dirty) return;
    const s = this.settings;
    const R = s.liteRadius;
    const pcx = Math.floor(px / CHUNK);
    const pcz = Math.floor(pz / CHUNK);
    const cr = Math.ceil(R / CHUNK);
    const wanted: Array<{ key: string; cx: number; cz: number; d: number }> = [];
    for (let cz = pcz - cr; cz <= pcz + cr; cz++)
      for (let cx = pcx - cr; cx <= pcx + cr; cx++) {
        const d = Math.hypot((cx + 0.5) * CHUNK - px, (cz + 0.5) * CHUNK - pz);
        if (d > R + CHUNK * 0.71) continue;
        wanted.push({ key: `${cx},${cz}`, cx, cz, d });
      }
    wanted.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    let pending = false;
    for (const w of wanted) {
      if (this.chunks.has(w.key)) continue;
      if (performance.now() - t0 > budgetMs) {
        pending = true;
        break;
      }
      this.chunks.set(w.key, this.grow(w.cx, w.cz));
    }
    const wantKeys = new Set(wanted.map((w) => w.key));
    for (const [key, ch] of this.chunks) {
      if (!wantKeys.has(key)) {
        this.dropColliders(ch);
        this.chunks.delete(key);
      }
    }
    // Which chunks show what
    const detail: FloraChunk[] = [];
    const grass: FloraChunk[] = [];
    const lite: FloraChunk[] = [];
    for (const w of wanted) {
      const ch = this.chunks.get(w.key);
      if (!ch) continue;
      // Measure to the chunk's nearest edge so the switch happens outside the view of the player
      const ex = Math.max(0, Math.abs((ch.cx + 0.5) * CHUNK - px) - CHUNK / 2);
      const ez = Math.max(0, Math.abs((ch.cz + 0.5) * CHUNK - pz) - CHUNK / 2);
      const de = Math.hypot(ex, ez);
      if (de < s.detailRadius) {
        detail.push(ch);
        if (de < s.grassRadius) grass.push(ch);
      } else lite.push(ch);
      if (de < 40) this.addColliders(ch);
      else if (de > 90) this.dropColliders(ch);
    }
    const sig = detail.map((c) => c.key).join('|') + '#' + grass.map((c) => c.key).join('|') + '#' + lite.length + ':' + lite.map((c) => c.key).join('|');
    if (moved) {
      this.lastPx = px;
      this.lastPz = pz;
    }
    this.dirty = pending;
    if (sig === this.shownSig) return;
    this.shownSig = sig;
    const counts = new Array(PART_NAMES.length).fill(0);
    const fill = (part: number, src: { m: Float32Array; c: Float32Array; n: number }) => {
      const im = this.meshes[part];
      const cap = im.instanceMatrix.count;
      const n = Math.min(src.n, cap - counts[part]);
      if (n <= 0) return;
      (im.instanceMatrix.array as Float32Array).set(n === src.n ? src.m : src.m.subarray(0, n * 16), counts[part] * 16);
      (im.instanceColor!.array as Float32Array).set(n === src.n ? src.c : src.c.subarray(0, n * 3), counts[part] * 3);
      counts[part] += n;
    };
    for (const ch of detail) {
      for (const p of DETAIL_TREE) fill(p, ch.parts[p]);
      for (const p of SMALL) fill(p, ch.parts[p]);
    }
    for (const ch of grass) for (const p of GRASS) fill(p, ch.parts[p]);
    for (const ch of lite) {
      const l = this.liteFor(ch);
      for (const p of LITE_TREE) fill(p, l[p]);
    }
    for (let i = 0; i < this.meshes.length; i++) {
      const im = this.meshes[i];
      im.count = counts[i];
      im.instanceMatrix.clearUpdateRanges();
      im.instanceMatrix.addUpdateRange(0, counts[i] * 16);
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) {
        im.instanceColor.clearUpdateRanges();
        im.instanceColor.addUpdateRange(0, counts[i] * 3);
        im.instanceColor.needsUpdate = true;
      }
    }
  }

  /** Forget everything (e.g. after changing graphics quality). */
  reset(settings?: FloraSettings): void {
    for (const ch of this.chunks.values()) this.dropColliders(ch);
    this.chunks.clear();
    this.field.reset(settings?.field);
    this.shownSig = '';
    this.dirty = true;
    if (settings) {
      const swap = !!settings.hiPoly !== !!this.settings.hiPoly;
      this.settings = settings;
      if (swap && this.models) this.useModels(this.models);
    }
  }

  get treeCount(): number {
    return this.meshes[0].count + this.meshes[8].count;
  }
}
