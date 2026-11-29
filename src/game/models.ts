// Blender-made models (built by tools/blender/*.py into public/models/*.glb).
// The game keeps animating its own rig groups; skinned meshes follow those groups bone by
// bone, so all existing moves work and the voxel model stays as an instant fallback.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { HeroRig } from './voxelBuilder';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();
const loaded = new Map<string, GLTF>();
// Test-build hosts that only serve common web types can ship the .glb files renamed (VITE_MODEL_EXT=.wasm)
const MODEL_EXT: string = (import.meta.env.VITE_MODEL_EXT as string | undefined) || '.glb';

export const MODEL_NAMES = ['wren', 'enemies', 'flora', 'npcs', 'people', 'town', 'stag'] as const;

export function loadModel(name: string): Promise<GLTF> {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}${MODEL_EXT}`).then((g) => {
      loaded.set(name, g);
      return g;
    });
    cache.set(name, p);
  }
  return p;
}

/** A model that has already finished loading (null while still loading or if it failed). */
export function loadedModel(name: string): GLTF | null {
  return loaded.get(name) ?? null;
}

/** Start every download and wait (up to timeoutMs) so the world is built with the new models. */
export function preloadModels(timeoutMs = 8000): Promise<void> {
  const all = Promise.allSettled(MODEL_NAMES.map((n) => loadModel(n))).then(() => undefined);
  return Promise.race([all, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}

/** A townsperson model for a trade, or null to fall back to the block version. */
export function npcModel(role: string): THREE.Group | null {
  const g = loadedModel('npcs');
  const src = g?.scene.getObjectByName(`N_${role}`);
  if (!src) return null;
  const c = src.clone(true) as THREE.Group;
  c.position.set(0, 0, 0);
  c.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return c;
}

/** Record each group's rest transform (call once right after building a rig). */
export function markRest(root: THREE.Object3D): void {
  root.traverse((o) => {
    o.updateMatrix();
    o.userData.rest = o.matrix.clone();
  });
}

function restRel(g: THREE.Object3D, top: THREE.Object3D): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const chain: THREE.Object3D[] = [];
  for (let o: THREE.Object3D | null = g; o && o !== top; o = o.parent) chain.unshift(o);
  for (const o of chain) m.multiply((o.userData.rest as THREE.Matrix4) ?? o.matrix);
  return m;
}

function liveRel(g: THREE.Object3D, top: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
  out.identity();
  const chain: THREE.Object3D[] = [];
  for (let o: THREE.Object3D | null = g; o && o !== top; o = o.parent) chain.unshift(o);
  for (const o of chain) {
    o.updateMatrix();
    out.multiply(o.matrix);
  }
  return out;
}

export interface BoneLink {
  sync(): void;
}

/**
 * Make the bones of a skinned glTF follow same-named rig groups.
 * `groups` maps bone name -> rig group; `top` is the rig object the model is added under.
 */
export function linkBones(model: THREE.Object3D, top: THREE.Object3D, groups: Record<string, THREE.Object3D>): BoneLink {
  model.updateMatrixWorld(true);
  const modelInv = model.matrixWorld.clone().invert();
  const links: { bone: THREE.Bone; group: THREE.Object3D; offset: THREE.Matrix4; parentRestRel: THREE.Matrix4 | null; parentBone: THREE.Bone | null; cur: THREE.Matrix4 }[] = [];
  const byBone = new Map<THREE.Bone, (typeof links)[number]>();
  model.traverse((o) => {
    const b = o as THREE.Bone;
    if (!b.isBone || !groups[b.name]) return;
    const boneRest = modelInv.clone().multiply(b.matrixWorld);
    const offset = restRel(groups[b.name], top).invert().multiply(boneRest);
    const parentRestRel = b.parent && !(b.parent as THREE.Bone).isBone ? modelInv.clone().multiply(b.parent.matrixWorld) : null;
    const l = { bone: b, group: groups[b.name], offset, parentRestRel, parentBone: (b.parent as THREE.Bone).isBone ? (b.parent as THREE.Bone) : null, cur: new THREE.Matrix4() };
    links.push(l);
    byBone.set(b, l);
  });
  const tmp = new THREE.Matrix4();
  const inv = new THREE.Matrix4();
  return {
    sync() {
      for (const l of links) liveRel(l.group, top, l.cur).multiply(l.offset);
      for (const l of links) {
        const parent = l.parentBone ? byBone.get(l.parentBone) : null;
        if (parent) inv.copy(parent.cur).invert();
        else if (l.parentRestRel) inv.copy(l.parentRestRel).invert();
        else inv.identity();
        tmp.multiplyMatrices(inv, l.cur);
        tmp.decompose(l.bone.position, l.bone.quaternion, l.bone.scale);
      }
    },
  };
}

/** Polish loaded materials so they sit well in the game's lighting. */
export function prepareModel(root: THREE.Object3D, opts: { shadows?: boolean } = {}): THREE.MeshStandardMaterial[] {
  const mats: THREE.MeshStandardMaterial[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = opts.shadows !== false;
    m.receiveShadow = true;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
    const list = Array.isArray(m.material) ? m.material : [m.material];
    for (const mm of list as THREE.MeshStandardMaterial[]) {
      if (!mm.isMeshStandardMaterial || mats.includes(mm)) continue;
      const n = mm.name;
      if (n.startsWith('cloth') || n === 'skin' || n.startsWith('hair')) mm.envMapIntensity = 0.55;
      if (n.startsWith('metal')) mm.envMapIntensity = 1.3;
      mats.push(mm);
    }
  });
  return mats;
}

function hideVoxels(g: THREE.Object3D, keep: THREE.Object3D[] = []): void {
  for (const c of g.children) {
    if (keep.includes(c)) continue;
    if ((c as THREE.Mesh).isMesh) c.visible = false;
  }
}

function placeProp(gltf: GLTF, name: string, into: THREE.Object3D, keep: THREE.Object3D[] = []): THREE.Object3D | null {
  const src = gltf.scene.getObjectByName(name);
  if (!src) return null;
  hideVoxels(into, keep);
  const c = src.clone(true);
  c.position.set(0, 0, 0);
  c.rotation.set(0, 0, 0);
  c.scale.set(1, 1, 1);
  prepareModel(c);
  into.add(c);
  return c;
}

/** Swap Wren's voxel body for the Blender model. Returns a per-frame sync. */
export function applyWrenModel(rig: HeroRig, gltf: GLTF): BoneLink | null {
  const rigObj = gltf.scene.getObjectByName('WrenRig');
  const skinned = gltf.scene.getObjectByName('WrenBody');
  if (!rigObj || !skinned) return null;
  const model = new THREE.Group();
  model.name = 'WrenModel';
  model.add(rigObj);
  const groups: Record<string, THREE.Object3D> = {
    body: rig.body, legL: rig.legL, legR: rig.legR, shinL: rig.shinL, shinR: rig.shinR,
    armL: rig.armL, armR: rig.armR, elL: rig.elL, elR: rig.elR, head: rig.head, hoodTail: rig.hoodTail,
  };
  // Hide the voxel body parts (keep equipment groups, the lamp and effects)
  const equipment: THREE.Object3D[] = [rig.dawnLampGroup, rig.shieldBack, rig.gliderGroup, rig.sword, rig.shieldHand, rig.bowGroup];
  for (const g of Object.values(groups)) {
    hideVoxels(g);
    for (const c of g.children) {
      if (!(c as THREE.Mesh).isMesh && !equipment.includes(c) && !Object.values(groups).includes(c) && !(c as THREE.Light).isLight) c.visible = false; // quiver
    }
  }
  placeProp(gltf, 'Sword', rig.sword, [rig.swordGlow]);
  placeProp(gltf, 'Bow', rig.bowGroup);
  placeProp(gltf, 'Arrow', rig.bowArrow);
  placeProp(gltf, 'Glider', rig.gliderGroup);
  for (const s of [rig.shieldHand, rig.shieldBack, rig.shieldSurf]) placeProp(gltf, 'Shield', s);

  rig.root.add(model);
  const mats = prepareModel(model);
  // hit flash: everything except glowing gems
  rig.flashMats.length = 0;
  for (const m of mats) if (m.emissiveIntensity === 0 || m.emissive.getHex() === 0) rig.flashMats.push(m);
  const link = linkBones(model, rig.root, groups);
  link.sync();
  return link;
}

export interface EnemyVisualLike {
  body: THREE.Group;
  armL?: THREE.Group;
  armR?: THREE.Group;
  coreMesh?: THREE.Mesh;
  flashMats: THREE.MeshStandardMaterial[];
}

/** Swap an enemy's voxel visual for its Blender model (materials cloned per enemy for hit flashes). */
export function applyEnemyModel(gltf: GLTF, vis: EnemyVisualLike, key: string): boolean {
  const tpl = gltf.scene.getObjectByName(`E_${key}`);
  if (!tpl || vis.body.userData.modelKey === key) return false;
  vis.body.userData.modelKey = key;
  const matMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const newFlash: THREE.MeshStandardMaterial[] = [];
  let core: THREE.Mesh | undefined;
  const attach = (part: string, into: THREE.Object3D | undefined) => {
    const src = tpl.getObjectByName(`E_${key}_${part}`);
    if (!src || !into) return;
    const c = src.clone(true) as THREE.Mesh;
    // template parts are authored in body space; arms pivot at their group position
    c.position.set(0, 0, 0);
    if (into !== vis.body) c.position.copy(into.position).negate();
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const swap = (mm: THREE.Material) => {
        let n = matMap.get(mm);
        if (!n) {
          n = (mm as THREE.MeshStandardMaterial).clone();
          matMap.set(mm, n);
          const glows = n.emissive.getHex() !== 0 && n.emissiveIntensity > 0;
          if (!glows || part === 'core') newFlash.push(n);
        }
        return n;
      };
      m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    });
    into.add(c);
    if (part === 'core') core = c;
  };
  hideVoxels(vis.body, vis.coreMesh ? [] : []);
  if (vis.armL) hideVoxels(vis.armL);
  if (vis.armR) hideVoxels(vis.armR);
  attach('body', vis.body);
  attach('core', vis.body);
  attach('armL', vis.armL);
  attach('armR', vis.armR);
  for (const m of vis.flashMats) m.dispose();
  vis.flashMats.length = 0;
  vis.flashMats.push(...newFlash);
  if (core) vis.coreMesh = core;
  return true;
}

export function enemyModelKey(kind: string, variant?: string): string {
  if (variant) return variant;
  return kind;
}

/* ---------------- Story cast: assembled from the Blender body-part kit ---------------- */
const slotMats = new Map<string, THREE.MeshStandardMaterial>();
function slotMat(tpl: THREE.MeshStandardMaterial, color: string | undefined): THREE.MeshStandardMaterial {
  if (!color) return tpl;
  const key = tpl.name + color;
  let m = slotMats.get(key);
  if (!m) {
    m = tpl.clone();
    m.color.set(color);
    slotMats.set(key, m);
  }
  return m;
}

/**
 * Build a person from named parts, tinting slot materials: colors maps slot name
 * (skin, hair, tunic, ...) to a CSS colour. Returns null until the kit has loaded.
 */
export function assemblePerson(parts: string[], colors: Record<string, string | undefined>): THREE.Group | null {
  const g = loadedModel('people');
  if (!g) return null;
  const out = new THREE.Group();
  for (const p of parts) {
    const src = g.scene.getObjectByName(`P_${p}`);
    if (!src) continue;
    const c = src.clone(true);
    c.position.set(0, 0, 0);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const mm = m.material as THREE.MeshStandardMaterial;
      if (mm.name.startsWith('slot_')) m.material = slotMat(mm, colors[mm.name.slice(5)]);
    });
    out.add(c);
  }
  return out;
}

/* ---------------- Town pieces (tools/blender/buildings.py) ---------------- */
const aoMats = new WeakMap<THREE.Material, THREE.Material>();
function withAO(m: THREE.Material): THREE.Material {
  let c = aoMats.get(m);
  if (!c) {
    c = m.clone();
    (c as THREE.MeshStandardMaterial).vertexColors = true;
    const key = m.customProgramCacheKey?.();
    if (key) c.customProgramCacheKey = () => key + '|vc';
    if (m.onBeforeCompile) c.onBeforeCompile = m.onBeforeCompile;
    aoMats.set(m, c);
  }
  return c;
}

const uvDone = new WeakSet<THREE.BufferGeometry>();
/** Box-projected UVs (1 unit = 1 texture repeat) so the game's detail textures show on Blender pieces. */
function ensureUVs(geo: THREE.BufferGeometry): void {
  if (uvDone.has(geo) || geo.getAttribute('uv')) return;
  uvDone.add(geo);
  const pos = geo.getAttribute('position');
  const nrm = geo.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ny >= nx && ny >= nz) uv.set([x, z], i * 2);
    else if (nx >= nz) uv.set([z, y], i * 2);
    else uv.set([x, y], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

let townPieces = true;
/** Turn the Blender town pieces off (Fast tier keeps the light block houses). */
export function setTownPieces(on: boolean): void {
  townPieces = on;
}

/**
 * A Blender town piece (roof, gable, window, door, barrel, well, ...). matFor maps the piece's
 * material slots (roof, wall, beam, ...) to the game's own materials. Null until loaded.
 */
export function townPiece(name: string, matFor: (slot: string) => THREE.Material | null | undefined): THREE.Object3D | null {
  if (!townPieces) return null;
  const g = loadedModel('town');
  const src = g?.scene.getObjectByName(`H_${name}`);
  if (!src) return null;
  const c = src.clone(true);
  c.position.set(0, 0, 0);
  c.rotation.set(0, 0, 0);
  c.scale.set(1, 1, 1);
  c.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    const slot = (m.material as THREE.Material).name.replace(/^m_/, '');
    const gm = matFor(slot);
    if (gm) {
      ensureUVs(m.geometry);
      m.material = withAO(gm);
    }
  });
  return c;
}
