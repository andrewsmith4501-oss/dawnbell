// Builds the hamlets, farms, ruins and camps of the wide world when the player comes near, and
// takes them down again when the player is far away.
import * as THREE from 'three';
import { DISTRICT_ZONES, LORE_COUNT, POIS, landNameNear, type Poi } from './poiLayout';
import { RUNE_RIDDLES, TRADER_GOSSIP, TRADER_NAMES, WARDEN_LORE } from './waysideLore';
import type { SagaChoice } from './saga/saga';
import type { PlayerInventory } from './mechanics';
import { LANDMARKS, getTerrainHeight, hash2 } from './math';
import {
  addVoxelBox,
  buildCampfire,
  buildApplePickup,
  buildCottage,
  buildGrandFountain,
  buildMarketStall,
  buildMonsterWatchtower,
  buildNpcVillager,
  buildPastureSheep,
  buildRoadLantern,
  buildSignpost,
  buildTreasureChest,
  buildWell,
  buildWindmill,
  type MaterialLibrary,
} from './voxelBuilder';
import type { SolidCollider } from './collision';
import { mergeStatic } from './mergeStatic';
import type { WorldData, ChestProp, NpcProp, SignProp, CampfireProp, PickupProp, WorldAction } from './world';
import type { EnemyKind, EnemySpawnSpec } from './enemies';
import type { DialogueLine } from './story';

// Hamlets, farms, ruins and camps show on the map and give their names to the region banner
for (const p of POIS) {
  if (p.kind === 'street' || p.kind === 'district' || p.kind === 'wayside') continue;
  LANDMARKS.push({
    id: p.id,
    name: p.name,
    kind: p.kind === 'hamlet' || p.kind === 'farm' ? 'village' : p.kind === 'ruin' ? 'tower' : 'camp',
    x: p.x,
    z: p.z,
    radius: p.kind === 'hamlet' ? 26 : p.kind === 'farm' ? 18 : 13,
    accent: p.kind === 'hamlet' ? '#d8b070' : p.kind === 'farm' ? '#b8c870' : p.kind === 'ruin' ? '#a8a8b4' : '#ef6a58',
  });
}

const CHATTER: string[] = [
  "The King's men came through in the spring and took our chapel bell. Said it was for a museum. What museum needs a bell that size?",
  'Roads are long out here. If you see a lantern after dark, it is probably a hamlet. Probably.',
  'My gran says the princess used to ride past here on a white mare. Nobody has seen her in years.',
  'There are camps of horned beetles in the hills. Clear one out and they usually leave something shiny behind.',
  "Rustcloaks, we call them. Guardsmen who walked out on the King and never went home. They camp in the hills with their weapons stacked by the fire. Get to the stack first and they'll have to fight with their fists.",
  'If one Rustcloak spots you, they all know about it a breath later. They shout like geese.',
  'Strangers rarely come this far from Brackenford. You must have strong boots.',
  'We grow barley, cabbages and a great deal of patience.',
  'The old towers on the ridges were built by the Wardens, back when the bells still rang every morning.',
  'They say the Ashen Wilds were green once. Before the great bell broke.',
  'If you are heading for Highcrown, keep to the road. The Crown Guard does not like people who wander.',
  'Every hamlet on this road used to have its own bell. Now we tell the time by the rooster.',
  'A traveller told me the sea is so wide you cannot see the other side. I told him to stop telling stories.',
  'Mind the slimes by the water. They are friendly until they are not.',
  'The Chancellor writes letters to every village now. Mostly asking for bells.',
  'I found an old coin in the ruins once. Spent it on cheese. No regrets.',
  'When the wind comes down from the Frostrise Peaks, you can hear something like singing.',
  'The forests between here and the next town are thick. Follow the road, or follow the birds.',
];
/** What townsfolk in the outer quarters of each big town talk about */
const TOWN_TALK: Record<string, string[]> = {
  brackenford: [
    'Brackenford used to stop at the old walls. Now the lanes run halfway to the hills, and my walk to the baker takes a quarter hour.',
    'Market day is every day in the square out here. Captain Venn says it keeps the young ones out of trouble.',
    'If you are lost, follow the lamps inward. Every lane leads back to the Keep eventually.',
    'The chapel bell went quiet the week the envoy came. We all noticed. Nobody says so.',
    'My cousin keeps bees behind the cooper\'s. Best honey this side of the river.',
  ],
  highcrown: [
    'Highcrown was built for a king, so everything out here is built for the people who serve him.',
    'Keep your voice down near the Crown Guard. They write things in little books.',
    'They say the princess has been at work on a project in the castle for years. Nobody I know has seen her come out.',
    'The upper lanes have the slate roofs. Down here we make do with what the rain leaves us.',
    'A good cobbler in Highcrown can retire rich. A bad one can retire to the Fen.',
  ],
  coast: [
    'Every house out here has a net drying somewhere. Mind your feet.',
    'When the Light goes dark, the whole quarter goes down to the docks to listen for the boats.',
    'Gulls will steal anything that is not nailed down. They have tried the nails.',
    'Salt gets into everything here. The bread, the beds, the gossip.',
  ],
  desert: [
    'Out here we build thick walls and small windows. The sun is a very patient thief.',
    'The bazaar opens at dusk. Before that, only lizards and fools go walking.',
    'My grandmother says the old pyramid hums at night. My grandmother says a lot of things.',
    'Water is worth more than gold in the outer lanes. Do not tell the merchants I said so.',
  ],
};
const DISTRICT_LOOK: Array<{ walls: string[]; roofs: string[] }> = [
  { walls: ['#efe3c8', '#f2dcc0', '#e8dcc8'], roofs: ['#b8483a', '#3a6a9a', '#5a8a3a', '#8a5a3a', '#a8743a', '#6a4a8a'] },
  { walls: ['#e8d0a0', '#eccc94', '#dcc090'], roofs: ['#c89a5a', '#b8844a', '#d8aa6a'] },
  { walls: ['#d6d0c4', '#c8c4bc', '#ddd6c8'], roofs: ['#4a5868', '#6a3a3a', '#3a4a5a', '#5a5a62'] },
  { walls: ['#f4f2ec', '#e8eef0', '#f0ece2'], roofs: ['#3a6a9a', '#2a5a7a', '#5a8aa8', '#a84a3a'] },
];
const PEOPLE = ['Ada', 'Bram', 'Cora', 'Dunstan', 'Effie', 'Fennick', 'Gwen', 'Hob', 'Ilse', 'Jory', 'Kit', 'Lettie', 'Morwen', 'Ned', 'Orla', 'Pell', 'Quill', 'Rosamund', 'Tam', 'Ulla', 'Vesper', 'Wilf'];

interface Built {
  poi: Poi;
  group: THREE.Group;
  colliders: SolidCollider[];
  signs: SignProp[];
  npcs: NpcProp[];
  chests: ChestProp[];
  fires: CampfireProp[];
  sails: THREE.Group[];
  pickups: PickupProp[];
  actions: WorldAction[];
  /** Meshes that change after building (glowing runes...), kept out of the merge */
  live: THREE.Object3D[];
}

export interface PoiHost {
  scene: THREE.Scene;
  mats: MaterialLibrary;
  world: WorldData;
  chestOpened: (id: string) => boolean;
  spawnEnemy: (spec: EnemySpawnSpec) => void;
  removeEnemies: (tag: string) => void;
  campCleared: (campId: string) => boolean;
  /** Leave a weapon lying in a camp (raiders grab them when the alarm goes up) */
  campWeapon: (id: string, x: number, z: number) => void;
  inv: () => PlayerInventory;
  say: (lines: DialogueLine[], after?: () => void) => void;
  choose: (speaker: string, text: string, options: SagaChoice[]) => void;
  toast: (text: string, dur?: number) => void;
  reward: (r: { marks?: number; arrows?: number; apples?: number; heart?: boolean }) => void;
  particles: (x: number, y: number, z: number, color: number, count: number) => void;
  chime: () => void;
  save: () => void;
}

const WS_KEY = 'dawnbell-wayside-v1';
/** Ambushes wait closer to the road than camps do */
const AMBUSH_SPAWN_R = 70;
const BOUNTY = 50;

const BUILD_R = 430;
const DROP_R = 560;
const CAMP_SPAWN_R = 140;
const CAMP_DESPAWN_R = 260;

export class PoiStreamer {
  private host: PoiHost;
  private built = new Map<string, Built>();
  private campsLive = new Set<string>();
  private clearedCamps = new Set<string>();
  /** Wayside finds that are done: Warden Stones read, rune circles solved */
  private done = new Set<string>();
  private lastCheck = { x: NaN, z: NaN };

  constructor(host: PoiHost) {
    this.host = host;
    try {
      const raw = localStorage.getItem('dawnbell-poi-v1');
      if (raw) for (const id of JSON.parse(raw).cleared ?? []) this.clearedCamps.add(id);
      const ws = localStorage.getItem(WS_KEY);
      if (ws) for (const id of JSON.parse(ws).done ?? []) this.done.add(id);
    } catch {
      // storage unavailable: camps simply refill
    }
  }

  /** Circles the flora should keep out of. */
  static footprints(): Array<{ x: number; z: number; r: number }> {
    const out: Array<{ x: number; z: number; r: number }> = [];
    // No wild trees inside the towns' outer quarters
    for (const z of DISTRICT_ZONES) out.push({ x: z.x, z: z.z, r: z.r1 - 6 });
    for (const p of POIS) {
      if (p.plaza) out.push({ x: p.plaza.x, z: p.plaza.z, r: p.plaza.size * 0.75 });
      if (p.houses) for (const h of p.houses) out.push({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.6 + (p.kind === 'district' ? 4 : 1.5) });
      else out.push({ x: p.x, z: p.z, r: p.r + (p.kind === 'hamlet' ? 4 : 2) });
    }
    return out;
  }

  private saveCleared(): void {
    try {
      localStorage.setItem('dawnbell-poi-v1', JSON.stringify({ cleared: [...this.clearedCamps] }));
    } catch {
      // ignore
    }
  }

  private saveDone(): void {
    try {
      localStorage.setItem(WS_KEY, JSON.stringify({ done: [...this.done] }));
    } catch {
      // ignore
    }
  }

  /** How many Warden Stones have been read, out of how many. */
  stoneStats(): { read: number; total: number } {
    let read = 0;
    for (const id of this.done) if (id.startsWith('stone:')) read++;
    return { read, total: Math.min(LORE_COUNT, POIS.filter((p) => p.ws === 'stone').length) };
  }

  /** New game: camps fill up again. */
  resetProgress(): void {
    this.clearedCamps.clear();
    this.saveCleared();
    this.done.clear();
    this.saveDone();
    for (const id of [...this.built.keys()]) this.drop(id);
  }

  update(px: number, pz: number, dt: number): void {
    for (const b of this.built.values()) for (const s of b.sails) s.rotation.z -= dt * 0.6;
    for (const b of this.built.values())
      for (const f of b.fires) {
        const t = performance.now() * 0.001;
        f.flame1.scale.y = 1 + Math.sin(t * 9 + f.x) * 0.18;
        f.flame2.scale.y = 1 + Math.cos(t * 11 + f.z) * 0.2;
      }
    // Camps: watch for a cleared camp
    for (const campId of this.campsLive) {
      if (this.host.campCleared(campId)) {
        this.campsLive.delete(campId);
        this.clearedCamps.add(campId);
        this.saveCleared();
        const cp = POIS.find((q) => q.id === campId);
        if (cp && cp.kind === 'camp') {
          this.host.reward({ marks: BOUNTY });
          this.host.toast(`${cp.name} cleared! Bounty paid: +${BOUNTY} Marks`, 3);
        } else if (cp) this.host.toast('The ambushers are beaten. Their loot is yours.', 2.6);
        const b = this.built.get(campId);
        if (b) for (const c of b.chests) if (c.sealRing) c.sealRing.visible = false;
      }
    }
    if (!Number.isNaN(this.lastCheck.x) && Math.hypot(px - this.lastCheck.x, pz - this.lastCheck.z) < 6) return;
    this.lastCheck = { x: px, z: pz };
    let builtThisFrame = 0;
    for (const p of POIS) {
      const d = Math.hypot(p.x - px, p.z - pz);
      const has = this.built.has(p.id);
      if (!has && d < BUILD_R && builtThisFrame < 2) {
        this.build(p);
        builtThisFrame++;
      } else if (has && d > DROP_R) this.drop(p.id);
      if (p.kind === 'camp' || p.ws === 'ambush') {
        const live = this.campsLive.has(p.id);
        if (!live && d < (p.kind === 'camp' ? CAMP_SPAWN_R : AMBUSH_SPAWN_R) && !this.clearedCamps.has(p.id) && this.built.has(p.id)) this.spawnCamp(p);
        else if (live && d > CAMP_DESPAWN_R) {
          this.host.removeEnemies('poi_' + p.id);
          this.campsLive.delete(p.id);
        }
      }
    }
    if (builtThisFrame >= 2) this.lastCheck = { x: NaN, z: NaN };
  }

  private spawnCamp(p: Poi): void {
    this.campsLive.add(p.id);
    const kinds: EnemyKind[] =
      p.land === 'swamp' ? ['slime', 'wisp', 'slime'] : p.land === 'canyon' || p.land === 'desert' || p.land === 'hills' ? ['beetle', 'beetle', 'wisp'] : p.land === 'wilds' ? ['beetle', 'wisp', 'wisp'] : ['slime', 'beetle', 'slime'];
    const n = p.kind === 'camp' ? 3 + (p.seed % 3) : 2 + (p.seed % 2);
    // Rustcloak raiders hold most camps outside the swamps: deserters from the King's guard who
    // sit around the fire with their weapons stacked nearby. Only some start armed.
    const raiders = p.land === 'swamp' ? 0 : p.kind === 'camp' ? Math.min(n - 1, 2 + (p.seed % 2)) : p.seed % 2 ? n : 0;
    const arms = ['iron', 'club', 'spear', 'iron', 'long', 'bone', 'club', 'ember'];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + p.rot;
      const raider = i < raiders;
      const r = raider ? 4.2 : 6.5;
      this.host.spawnEnemy({
        kind: raider ? 'beetle' : kinds[i % kinds.length],
        variant: raider ? 'bandit' : undefined,
        weapon: raider && i % 2 === 0 ? arms[(p.seed + i) % arms.length] : undefined,
        x: p.x + Math.cos(a) * r,
        z: p.z + Math.sin(a) * r,
        campId: p.id,
        tag: 'poi_' + p.id,
      });
    }
    if (raiders > 1) {
      // the weapon stack by the fire
      for (let k = 0; k < (p.kind === 'camp' ? 2 : 1); k++) {
        const a = p.rot + Math.PI * 0.5 + k * 0.7;
        this.host.campWeapon(arms[(p.seed * 3 + k + 1) % arms.length], p.x + Math.cos(a) * 2.6, p.z + Math.sin(a) * 2.6);
      }
    }
  }

  private drop(id: string): void {
    const b = this.built.get(id);
    if (!b) return;
    this.host.scene.remove(b.group);
    b.group.traverse((o) => {
      if (o.name === 'merged') (o as THREE.Mesh).geometry.dispose();
    });
    const w = this.host.world;
    const rm = <T>(arr: T[], items: T[]) => {
      for (const it of items) {
        const i = arr.indexOf(it);
        if (i >= 0) arr.splice(i, 1);
      }
    };
    rm(w.colliders, b.colliders);
    rm(w.signs, b.signs);
    rm(w.npcs, b.npcs);
    rm(w.chests, b.chests);
    rm(w.pickups, b.pickups);
    rm(w.actions, b.actions);
    for (const f of b.fires) f.light.dispose();
    this.built.delete(id);
    if (this.campsLive.has(id)) {
      this.host.removeEnemies('poi_' + id);
      this.campsLive.delete(id);
    }
  }

  private build(p: Poi): void {
    const b: Built = { poi: p, group: new THREE.Group(), colliders: [], signs: [], npcs: [], chests: [], fires: [], sails: [], pickups: [], actions: [], live: [] };
    b.group.name = 'poi-' + p.id;
    if (p.kind === 'hamlet') this.buildHamlet(p, b);
    else if (p.kind === 'farm') this.buildFarm(p, b);
    else if (p.kind === 'ruin') this.buildRuin(p, b);
    else if (p.kind === 'street') this.buildStreet(p, b);
    else if (p.kind === 'district') this.buildDistrict(p, b);
    else if (p.kind === 'wayside') this.buildWayside(p, b);
    else this.buildCamp(p, b);
    const keep: THREE.Object3D[] = [...b.sails, ...b.live];
    for (const pk of b.pickups) keep.push(pk.mesh);
    for (const n of b.npcs) keep.push(n.group);
    for (const c of b.chests) keep.push(c.group);
    for (const f of b.fires) keep.push(f.flame1, f.flame2);
    mergeStatic(b.group, keep);
    this.host.scene.add(b.group);
    const w = this.host.world;
    w.colliders.push(...b.colliders);
    w.signs.push(...b.signs);
    w.npcs.push(...b.npcs);
    w.chests.push(...b.chests);
    w.pickups.push(...b.pickups);
    w.actions.push(...b.actions);
    this.built.set(p.id, b);
  }

  // ---- pieces -------------------------------------------------------------------------------

  private place(b: Built, obj: THREE.Object3D, x: number, z: number, rot = 0, y?: number): number {
    const gy = y ?? getTerrainHeight(x, z);
    obj.position.set(x, gy, z);
    obj.rotation.y = rot;
    b.group.add(obj);
    return gy;
  }

  private box(b: Built, x: number, z: number, hx: number, hz: number, rot: number, y: number, h: number, id: string): void {
    b.colliders.push({ id, kind: 'box', x, z, minY: y - 0.4, maxY: y + h, halfX: hx, halfZ: hz, rotY: rot, blocksCamera: true, climbable: true, active: true });
  }

  private cyl(b: Built, x: number, z: number, r: number, y: number, h: number, id: string): void {
    b.colliders.push({ id, kind: 'cylinder', x, z, minY: y - 0.3, maxY: y + h, halfX: r, halfZ: r, blocksCamera: false, climbable: false, active: true });
  }

  private cottage(b: Built, x: number, z: number, rot: number, w: number, d: number, roof: string, wall?: string, tall = false): void {
    const g = buildCottage(this.host.mats, { w, d, roofColor: roof, wallColor: wall, hasChimney: hash2(x | 0, z | 0) > 0.4, tall });
    const y = this.place(b, g, x, z, rot);
    this.box(b, x, z, w * 0.5 + 0.24, d * 0.5 + 0.28, rot, y, tall ? 7.2 : 4.6, `poi_house_${x | 0}_${z | 0}`);
  }

  private villager(b: Built, x: number, z: number, yaw: number, seed: number, special?: string): void {
    const roles = ['herbalist', 'merchant', 'blacksmith', 'prospector'] as const;
    const g = buildNpcVillager(this.host.mats, roles[seed % roles.length]);
    const y = this.place(b, g, x, z, yaw);
    const name = PEOPLE[Math.floor(hash2(seed, 21) * PEOPLE.length)];
    const l1 = CHATTER[Math.floor(hash2(seed, 22) * CHATTER.length)];
    const l2 = CHATTER[Math.floor(hash2(seed, 23) * CHATTER.length)];
    const where = b.poi.name;
    const town = b.poi.kind === 'district';
    const talk = town ? TOWN_TALK[b.poi.townId ?? ''] ?? CHATTER : CHATTER;
    const t1 = special ?? talk[Math.floor(hash2(seed, 22) * talk.length)];
    const t2 = talk[Math.floor(hash2(seed, 23) * talk.length)];
    const lines: DialogueLine[] = [
      { speaker: name, text: town ? `Welcome to the outer lanes of ${where}.` : `Welcome to ${where}, out in ${landNameNear(b.poi.x, b.poi.z)}.` },
      { speaker: name, text: town ? t1 : l1 },
    ];
    if (town ? t2 !== t1 : l2 !== l1) lines.push({ speaker: name, text: town ? t2 : l2 });
    b.npcs.push({ id: `poi_npc_${seed}`, name, role: 'local', x, y, z, baseYaw: yaw, group: g, lines } as NpcProp);
    this.cyl(b, x, z, 0.5, y, 1.9, `poi_npc_${seed}`);
  }

  private field(b: Built, x: number, z: number, rot: number, w: number, d: number, crop: number): void {
    const m = this.host.mats;
    const g = new THREE.Group();
    const soil = m.getMat('#6e4a2c', { roughness: 0.95 });
    const cropMats = [m.getMat('#e8c45a', { roughness: 0.9 }), m.getMat('#5ab04a', { roughness: 0.85 }), m.getMat('#e8862e', { roughness: 0.8 })];
    const rows = Math.floor(d / 1.6);
    for (let r = 0; r < rows; r++) {
      const rz = -d / 2 + 0.8 + r * 1.6;
      addVoxelBox(g, w, 0.16, 0.9, soil, 0, 0.06, rz, false, true);
      const n = Math.floor(w / 1.1);
      for (let i = 0; i < n; i++) {
        const cx = -w / 2 + 0.55 + i * 1.1;
        if (crop === 0) addVoxelBox(g, 0.5, 0.9 + hash2(i, r) * 0.3, 0.5, cropMats[0], cx, 0.55, rz, false, true);
        else if (crop === 1) addVoxelBox(g, 0.62, 0.42, 0.62, cropMats[1], cx, 0.3, rz, false, true);
        else if (i % 2 === 0) addVoxelBox(g, 0.7, 0.55, 0.7, cropMats[2], cx, 0.32, rz, false, true);
      }
    }
    // Split-rail fence around the field
    const wood = m.getMat('#7a4e2a', { bump: 'wood', pattern: 'wood' });
    const hw = w / 2 + 0.8;
    const hd = d / 2 + 0.8;
    for (const [ax, az, bx, bz] of [
      [-hw, -hd, hw, -hd],
      [hw, -hd, hw, hd],
      [hw, hd, -hw, hd],
      [-hw, hd, -hw, -hd],
    ]) {
      const len = Math.hypot(bx - ax, bz - az);
      const posts = Math.max(2, Math.round(len / 2.6));
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        addVoxelBox(g, 0.18, 1.0, 0.18, wood, ax + (bx - ax) * t, 0.45, az + (bz - az) * t);
      }
      const rail = addVoxelBox(g, len, 0.1, 0.1, wood, (ax + bx) / 2, 0.75, (az + bz) / 2);
      rail.rotation.y = Math.atan2(-(bz - az), bx - ax);
    }
    this.place(b, g, x, z, rot, getTerrainHeight(x, z) + 0.02);
  }

  private lantern(b: Built, x: number, z: number): void {
    const l = buildRoadLantern(this.host.mats);
    const y = this.place(b, l.group, x, z);
    this.cyl(b, x, z, 0.25, y, 2.6, `poi_lamp_${x | 0}_${z | 0}`);
  }

  private hay(b: Built, x: number, z: number): void {
    const m = this.host.mats;
    const g = new THREE.Group();
    addVoxelBox(g, 1.4, 1.0, 1.0, m.getMat('#e2c260', { roughness: 0.95 }), 0, 0.5, 0);
    addVoxelBox(g, 0.9, 0.7, 0.9, m.getMat('#d4b04e', { roughness: 0.95 }), 0.6, 0.35, 0.8);
    const y = this.place(b, g, x, z, hash2(x | 0, z | 0) * 3);
    this.cyl(b, x, z, 0.8, y, 1, `poi_hay_${x | 0}_${z | 0}`);
  }

  private chest(b: Built, x: number, z: number, opts: { campId?: string; marks: number; arrows: number; apples: number; heart?: boolean; y?: number; hold?: boolean; sealed?: boolean }): ChestProp {
    const id = `chest_${b.poi.id}`;
    const built = buildTreasureChest(this.host.mats);
    const y = this.place(b, built.group, x, z, b.poi.rot + Math.PI, opts.y);
    let sealRing: THREE.Mesh | undefined;
    if (opts.campId || opts.sealed) {
      sealRing = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.18, 16),
        new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
      );
      sealRing.rotation.x = -Math.PI / 2;
      sealRing.position.y = 0.08;
      sealRing.renderOrder = 3;
      sealRing.visible = opts.campId ? !this.clearedCamps.has(opts.campId) : true;
      built.group.add(sealRing);
    }
    const opened = this.host.chestOpened(id);
    if (opened) {
      built.lid.rotation.x = -1.9;
      built.glow.visible = false;
      if (sealRing) sealRing.visible = false;
    }
    const parts = [`+${opts.marks} Marks`];
    if (opts.arrows) parts.push(`+${opts.arrows} Arrows`);
    if (opts.apples) parts.push(`+${opts.apples} Apples`);
    if (opts.heart) parts.unshift('+1 Heartstone');
    const prop: ChestProp = {
      id,
      x,
      y,
      z,
      campId: opts.campId && !this.clearedCamps.has(opts.campId) ? opts.campId : undefined,
      rewardText: `${b.poi.name}: ${parts.join(' · ')}`,
      arrows: opts.arrows,
      marks: opts.marks,
      apples: opts.apples,
      heartContainer: opts.heart,
      opened,
      openAnim: opened ? 1 : 0,
      group: built.group,
      lid: built.lid,
      glow: built.glow,
      sealRing,
    };
    if (!opts.hold) b.chests.push(prop);
    b.live.push(built.group);
    this.box(b, x, z, 0.62, 0.45, b.poi.rot, y, 0.8, id);
    return prop;
  }

  private buildHamlet(p: Poi, b: Built): void {
    const n = 4 + (p.seed % 3);
    const roofs = ['#b8483a', '#3a6a9a', '#5a8a3a', '#8a5a3a', '#a8743a', '#6a4a8a'];
    const well = buildWell(this.host.mats);
    const wy = this.place(b, well, p.x, p.z);
    this.cyl(b, p.x, p.z, 1.3, wy, 2.6, `poi_well_${p.id}`);
    for (let i = 0; i < n; i++) {
      const a = p.rot + Math.PI * 0.35 + (i / n) * Math.PI * 1.65 + (hash2(p.seed, i) - 0.5) * 0.25;
      const dist = 12.5 + hash2(p.seed, i + 20) * 4;
      const hx = p.x + Math.sin(a) * dist;
      const hz = p.z + Math.cos(a) * dist;
      const w = 5 + hash2(p.seed, i + 40) * 2.2;
      const d = 4 + hash2(p.seed, i + 50) * 1.6;
      this.cottage(b, hx, hz, Math.atan2(p.x - hx, p.z - hz), w, d, roofs[(p.seed + i) % roofs.length]);
    }
    // Lanterns, hay and a market stall around the green
    for (let i = 0; i < 4; i++) {
      const a = p.rot + i * (Math.PI / 2) + 0.4;
      this.lantern(b, p.x + Math.sin(a) * 6.5, p.z + Math.cos(a) * 6.5);
    }
    this.hay(b, p.x + Math.sin(p.rot + 2.2) * 21, p.z + Math.cos(p.rot + 2.2) * 21);
    // A field behind the houses
    const fa = p.rot + Math.PI;
    this.field(b, p.x + Math.sin(fa) * 28, p.z + Math.cos(fa) * 28, fa, 12, 8, p.seed % 3);
    // Signpost by the road with the hamlet's name
    {
      const t = 0.72;
      const sx = p.roadX !== undefined ? p.x + (p.roadX - p.x) * t : p.x + Math.sin(p.rot) * 9.5 + Math.cos(p.rot) * 2;
      const sz = p.roadZ !== undefined ? p.z + (p.roadZ - p.z) * t : p.z + Math.cos(p.rot) * 9.5 - Math.sin(p.rot) * 2;
      const sg = buildSignpost(this.host.mats);
      const sy = this.place(b, sg, sx, sz, p.rot + Math.PI);
      b.signs.push({ id: `poi_sign_${p.id}`, x: sx, y: sy, z: sz, title: p.name, text: `${p.name}. A hamlet of ${n} households in ${landNameNear(p.x, p.z)}. Travellers welcome. Please do not feed the geese.` });
      this.cyl(b, sx, sz, 0.3, sy, 1.8, `poi_sign_${p.id}`);
    }
    // Bounty board: the nearest monster camps, and what the hamlets pay for clearing them
    {
      const camps = POIS.filter((q) => q.kind === 'camp')
        .map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) }))
        .sort((a, c) => a.d - c.d)
        .slice(0, 3);
      const dirName = (dx: number, dz: number) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
      const a = p.rot + Math.PI * 0.18;
      const bx = p.x + Math.sin(a) * 7.5;
      const bz = p.z + Math.cos(a) * 7.5;
      const sg = buildSignpost(this.host.mats);
      const by = this.place(b, sg, bx, bz, a + Math.PI);
      this.cyl(b, bx, bz, 0.3, by, 1.8, `poi_bounty_${p.id}`);
      const list = camps.map(({ q, d }) => `${q.name}, about ${Math.round(d / 50) * 50} m ${dirName(q.x - p.x, q.z - p.z)}`).join('; ');
      b.signs.push({ id: `poi_bounty_${p.id}`, x: bx, y: by, z: bz, title: 'Bounty Board', text: `WANTED: monster camps cleared. ${BOUNTY} Marks paid for each, by the hamlets of the road. Nearest: ${list}.` });
    }
    // Villagers
    this.villager(b, p.x + Math.sin(p.rot) * 4.2, p.z + Math.cos(p.rot) * 4.2, p.rot, p.seed * 3 + 1);
    this.villager(b, p.x + Math.sin(p.rot + 2.4) * 8, p.z + Math.cos(p.rot + 2.4) * 8, p.rot + 2.4 + Math.PI, p.seed * 3 + 2);
  }

  private buildStreet(p: Poi, b: Built): void {
    const roofs = p.variant === 1 ? ['#c89a5a', '#b8844a', '#d8aa6a'] : ['#b8483a', '#3a6a9a', '#5a8a3a', '#8a5a3a', '#a8743a'];
    const wall = p.variant === 1 ? '#e8d0a0' : undefined;
    p.houses!.forEach((h, i) => this.cottage(b, h.x, h.z, h.rot, h.w, h.d, roofs[(p.seed + i) % roofs.length], wall));
    for (const l of p.lamps ?? []) this.lantern(b, l.x, l.z);
    if (p.houses!.length > 3) this.villager(b, p.houses![1].x + Math.sin(p.houses![1].rot) * 4, p.houses![1].z + Math.cos(p.houses![1].rot) * 4, p.houses![1].rot, p.seed * 7);
  }

  private buildDistrict(p: Poi, b: Built): void {
    const m = this.host.mats;
    const look = DISTRICT_LOOK[p.variant] ?? DISTRICT_LOOK[0];
    const wood = m.getMat('#7a4e2a', { bump: 'wood', pattern: 'wood' });
    const woodD = m.getMat('#5a391e', { bump: 'wood', pattern: 'wood' });
    const iron = m.getMat('#3c424e', { roughness: 0.38, metalness: 0.78 });
    const soil = m.getMat('#6e4a2c', { roughness: 0.95 });
    const leaf = m.getMat('#4ca840', { roughness: 0.86 });
    const flowers = ['#f06464', '#ffd854', '#b878f0', '#f0a0c8'].map((c) => m.getMat(c, { roughness: 0.7 }));
    const cloth = ['#f6eedc', '#d8e4f0', '#e8c0b0', '#c8dcb8'].map((c) => m.getMat(c, { roughness: 0.84, pattern: 'cloth' }));
    p.houses!.forEach((h, i) => {
      const hs = (h.x * 13.1 + h.z * 7.7) | 0;
      const wall = look.walls[Math.floor(hash2(hs, 1) * look.walls.length)];
      const roof = look.roofs[Math.floor(hash2(hs, 2) * look.roofs.length)];
      this.cottage(b, h.x, h.z, h.rot, h.w, h.d, roof, wall, h.tall);
      // Things in the yard behind (and beside) each house
      const fx = Math.sin(h.rot);
      const fz = Math.cos(h.rot);
      const rx = Math.cos(h.rot);
      const rz = -Math.sin(h.rot);
      const back = h.d / 2 + 2.6;
      const yx = h.x - fx * back;
      const yz = h.z - fz * back;
      const g = new THREE.Group();
      if (h.yard === 1) {
        // Vegetable beds with a little fence
        for (let r = 0; r < 3; r++) {
          addVoxelBox(g, h.w * 0.7, 0.16, 0.7, soil, 0, 0.06, -0.9 + r * 0.9, false, true);
          for (let k = 0; k < 4; k++) addVoxelBox(g, 0.42, 0.36, 0.42, r === 1 ? flowers[1] : leaf, -h.w * 0.3 + k * (h.w * 0.2), 0.3, -0.9 + r * 0.9, false, true);
        }
        for (const sx of [-1, 1]) addVoxelBox(g, 0.12, 0.7, 3.2, wood, sx * (h.w * 0.42), 0.35, 0);
      } else if (h.yard === 2) {
        // Crates, barrels and a handcart
        addVoxelBox(g, 0.9, 0.9, 0.9, wood, -h.w * 0.25, 0.45, 0);
        addVoxelBox(g, 0.7, 0.7, 0.7, woodD, -h.w * 0.25 + 0.2, 1.25, 0.1);
        addVoxelBox(g, 0.66, 0.9, 0.66, woodD, h.w * 0.1, 0.45, 0.4);
        addVoxelBox(g, 0.7, 0.08, 0.7, iron, h.w * 0.1, 0.7, 0.4);
        addVoxelBox(g, 1.8, 0.5, 1.1, wood, h.w * 0.3, 0.75, -0.3);
        addVoxelBox(g, 0.16, 0.9, 0.9, woodD, h.w * 0.3 - 0.95, 0.45, -0.3);
        addVoxelBox(g, 1.4, 0.1, 0.1, wood, h.w * 0.3 + 1.4, 0.85, -0.3);
      } else if (h.yard === 3) {
        // Washing line and a flower bed
        for (const sx of [-1, 1]) addVoxelBox(g, 0.12, 2.0, 0.12, wood, sx * (h.w * 0.38), 1.0, 0);
        addVoxelBox(g, h.w * 0.76, 0.04, 0.04, iron, 0, 1.9, 0, false);
        for (let k = 0; k < 3; k++) addVoxelBox(g, 0.7, 0.8, 0.05, cloth[(hs + k) % cloth.length], -h.w * 0.22 + k * h.w * 0.22, 1.45, 0, false);
        addVoxelBox(g, h.w * 0.8, 0.2, 0.6, soil, 0, 0.08, 1.0, false, true);
        for (let k = 0; k < 5; k++) addVoxelBox(g, 0.24, 0.3, 0.24, flowers[(hs + k) % flowers.length], -h.w * 0.32 + k * h.w * 0.16, 0.3, 1.0, false);
      }
      if (h.yard) this.place(b, g, yx, yz, h.rot, getTerrainHeight(yx, yz) + 0.02);
      // A planter by some front doors
      if (hash2(hs, 3) < 0.5) {
        const pl = new THREE.Group();
        addVoxelBox(pl, 0.6, 0.45, 0.6, woodD, 0, 0.22, 0);
        addVoxelBox(pl, 0.5, 0.3, 0.5, flowers[hs % flowers.length], 0, 0.55, 0, false);
        this.place(b, pl, h.x + fx * (h.d / 2 + 0.9) + rx * 1.4, h.z + fz * (h.d / 2 + 0.9) + rz * 1.4, h.rot);
      }
      // Now and then someone stands at their door
      if (hash2(hs, 4) < 0.12) this.villager(b, h.x + fx * (h.d / 2 + 2.2) - rx * 1.6, h.z + fz * (h.d / 2 + 2.2) - rz * 1.6, h.rot, hs + i);
    });
    for (const l of p.lamps ?? []) this.lantern(b, l.x, l.z);
    if (p.plaza) this.buildPlaza(p, b);
  }

  /** A paved market square with a fountain, stalls, benches and townsfolk. */
  private buildPlaza(p: Poi, b: Built): void {
    const m = this.host.mats;
    const q = p.plaza!;
    const y = getTerrainHeight(q.x, q.z);
    const stone = m.getMat(p.variant === 1 ? '#d8c090' : '#a8a49a', { roughness: 0.9, bump: 'stone', pattern: 'stone' });
    const stoneL = m.getMat(p.variant === 1 ? '#e6d0a4' : '#bcb8ae', { roughness: 0.9, bump: 'stone', pattern: 'stone' });
    const wood = m.getMat('#7a4e2a', { bump: 'wood', pattern: 'wood' });
    const pave = new THREE.Group();
    const n = 6;
    const tile = q.size / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) addVoxelBox(pave, tile - 0.06, 0.22, tile - 0.06, (i + j) % 2 ? stone : stoneL, -q.size / 2 + tile * (i + 0.5), 0.02, -q.size / 2 + tile * (j + 0.5), false, true);
    this.place(b, pave, q.x, q.z, q.rot, y);
    const fountain = buildGrandFountain(m);
    this.place(b, fountain, q.x, q.z, q.rot, y + 0.1);
    b.colliders.push({ id: `poi_fountain_${p.id}`, kind: 'box', x: q.x, z: q.z, minY: y - 0.3, maxY: y + 1.5, halfX: 2.75, halfZ: 2.75, rotY: q.rot, blocksCamera: false, climbable: false, active: true });
    const ca = Math.cos(q.rot);
    const sa = Math.sin(q.rot);
    const at = (lx: number, lz: number): [number, number] => [q.x + lx * ca + lz * sa, q.z - lx * sa + lz * ca];
    const awnings = ['#d64838', '#3a7ac8', '#e8a030', '#4aa858', '#9a58c8', '#e86890'];
    const r = q.size / 2 - 3.2;
    const spots: Array<[number, number, number]> = [
      [-r * 0.5, -r, 0],
      [r * 0.5, -r, 0],
      [r, -r * 0.3, -Math.PI / 2],
      [r, r * 0.4, -Math.PI / 2],
      [-r, -r * 0.3, Math.PI / 2],
      [-r, r * 0.4, Math.PI / 2],
    ];
    spots.forEach(([lx, lz, rr], i) => {
      const [sx, sz] = at(lx, lz);
      const st = buildMarketStall(m, awnings[(p.seed + i) % awnings.length]);
      this.place(b, st, sx, sz, q.rot + rr, y + 0.12);
      this.box(b, sx, sz, 1.35, 0.7, q.rot + rr, y, 2.4, `poi_stall_${p.id}_${i}`);
    });
    // Benches facing the fountain
    for (const [lx, lz, rr] of [
      [-6, 5.5, Math.PI],
      [6, 5.5, Math.PI],
      [0, -6.5, 0],
    ] as Array<[number, number, number]>) {
      const [bx, bz] = at(lx, lz);
      const g = new THREE.Group();
      addVoxelBox(g, 2.2, 0.14, 0.6, wood, 0, 0.5, 0);
      addVoxelBox(g, 2.2, 0.5, 0.12, wood, 0, 0.82, -0.28);
      for (const s of [-1, 1]) addVoxelBox(g, 0.14, 0.5, 0.5, wood, s * 0.95, 0.25, 0);
      this.place(b, g, bx, bz, q.rot + rr, y + 0.12);
    }
    for (const [lx, lz] of [
      [-q.size / 2 + 1, -q.size / 2 + 1],
      [q.size / 2 - 1, -q.size / 2 + 1],
      [q.size / 2 - 1, q.size / 2 - 1],
      [-q.size / 2 + 1, q.size / 2 - 1],
    ]) {
      const [lmx, lmz] = at(lx, lz);
      this.lantern(b, lmx, lmz);
    }
    // Notice board
    {
      const [sx, sz] = at(0, q.size / 2 - 1.2);
      const sg = buildSignpost(m);
      const sy = this.place(b, sg, sx, sz, q.rot);
      const town = p.name;
      b.signs.push({ id: `poi_sign_${p.id}`, x: sx, y: sy, z: sz, title: `${town} Market`, text: `${town} Market Square. Fair weights, fair prices. By order of the Warden, no bells may be bought or sold.` });
      this.cyl(b, sx, sz, 0.3, sy, 1.8, `poi_sign_${p.id}`);
    }
    // Townsfolk
    const talk = TOWN_TALK[p.townId ?? ''] ?? CHATTER;
    for (let i = 0; i < 5; i++) {
      const [vx, vz] = at(Math.sin(i * 1.7 + 0.3) * 7.5, Math.cos(i * 1.7 + 0.3) * 7.5);
      const seed = p.seed * 11 + i;
      this.villager(b, vx, vz, q.rot + i * 1.3, seed, talk[(p.seed + i) % talk.length]);
    }
  }

  // ---- wayside finds --------------------------------------------------------------------------

  private buildWayside(p: Poi, b: Built): void {
    switch (p.ws) {
      case 'stone':
        return this.buildWardenStone(p, b);
      case 'cache':
        return this.buildCache(p, b);
      case 'runes':
        return this.buildRuneCircle(p, b);
      case 'trader':
        return this.buildTrader(p, b);
      case 'ambush':
        return this.buildAmbush(p, b);
      case 'grove':
        return this.buildGrove(p, b);
      case 'lookout':
        return this.buildLookout(p, b);
    }
  }

  private action(b: Built, id: string, x: number, y: number, z: number, radius: number, label: () => string | null, act: () => void): void {
    b.actions.push({ id, x, y, z, radius, label, act });
  }

  /** A tall standing stone with a glowing rune; reading it gives a page of Warden lore. */
  private buildWardenStone(p: Poi, b: Built): void {
    const m = this.host.mats;
    const stone = m.getMat('#8e939c', { roughness: 0.92, bump: 'stone', pattern: 'stone' });
    const moss = m.getMat('#5a8a3a', { roughness: 0.95 });
    const g = new THREE.Group();
    addVoxelBox(g, 2.2, 0.4, 1.4, stone, 0, 0.2, 0);
    addVoxelBox(g, 1.3, 2.9, 0.6, stone, 0, 1.85, 0);
    addVoxelBox(g, 1.0, 0.5, 0.5, stone, 0, 3.5, 0);
    addVoxelBox(g, 0.5, 0.3, 0.64, moss, -0.4, 3.0, 0);
    addVoxelBox(g, 0.6, 0.25, 1.44, moss, 0.7, 0.42, 0);
    const read = this.done.has('stone:' + p.id);
    const runeMat = m.getMat('#7ef4ff', { roughness: 0.3, emissive: '#3ad8ff', emissiveIntensity: 1.4 }).clone();
    const rune = new THREE.Group();
    addVoxelBox(rune, 0.14, 1.2, 0.08, runeMat, 0, 2.0, 0.32, false);
    addVoxelBox(rune, 0.7, 0.14, 0.08, runeMat, 0, 2.3, 0.32, false);
    addVoxelBox(rune, 0.14, 0.5, 0.08, runeMat, -0.28, 1.6, 0.32, false);
    addVoxelBox(rune, 0.14, 0.5, 0.08, runeMat, 0.28, 1.6, 0.32, false);
    g.add(rune);
    if (read) runeMat.emissiveIntensity = 0.15;
    b.live.push(rune);
    const y = this.place(b, g, p.x, p.z, p.rot);
    this.box(b, p.x, p.z, 0.7, 0.4, p.rot, y, 3.8, `poi_stone_${p.id}`);
    const fx = p.x + Math.sin(p.rot) * 1.4;
    const fz = p.z + Math.cos(p.rot) * 1.4;
    this.action(b, p.id, fx, y, fz, 2.8, () => (this.done.has('stone:' + p.id) ? 'Read the Warden Stone again' : 'Read the Warden Stone'), () => {
      const page = WARDEN_LORE[(p.lore ?? 0) % (WARDEN_LORE.length - 1)];
      const first = !this.done.has('stone:' + p.id);
      const finish = () => {
        if (!first) return;
        this.done.add('stone:' + p.id);
        this.saveDone();
        runeMat.emissiveIntensity = 0.15;
        const st = this.stoneStats();
        const heart = st.read % 10 === 0;
        this.host.reward({ marks: 15, heart });
        this.host.particles(p.x, y + 2.2, p.z, 0x7ef4ff, 16);
        this.host.toast(heart ? `Warden Stones read: ${st.read}/${st.total}. The stones' blessing: +1 Heartstone!` : `Warden Stones read: ${st.read}/${st.total} · +15 Marks`, 3.2);
        this.host.save();
        if (st.read >= st.total) {
          this.host.reward({ marks: 100, heart: !heart });
          this.host.say([
            { speaker: 'The Last Wardens', text: WARDEN_LORE[WARDEN_LORE.length - 1] },
            { speaker: 'Pip', text: "That's every stone, Wren! They left us one last gift." },
          ]);
        }
      };
      this.host.chime();
      this.host.say([{ speaker: `Warden Stone ${(p.lore ?? 0) + 1}`, text: page }], finish);
    });
  }

  /** A cairn with a small chest tucked behind it. */
  private buildCache(p: Poi, b: Built): void {
    const m = this.host.mats;
    const stone = m.getMat('#9a9690', { roughness: 0.92, bump: 'stone', pattern: 'stone' });
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const s = 1.2 - i * 0.2;
      addVoxelBox(g, s, 0.45, s, stone, (hash2(p.seed, i) - 0.5) * 0.2, 0.22 + i * 0.42, (hash2(p.seed, i + 9) - 0.5) * 0.2);
    }
    const fx = Math.sin(p.rot);
    const fz = Math.cos(p.rot);
    const cy = this.place(b, g, p.x - fx * 1.2, p.z - fz * 1.2, p.rot);
    this.cyl(b, p.x - fx * 1.2, p.z - fz * 1.2, 0.7, cy, 2.2, `poi_cairn_${p.id}`);
    this.chest(b, p.x + fx * 0.6, p.z + fz * 0.6, { marks: 20 + (p.seed % 4) * 8, arrows: p.seed % 2 ? 6 : 0, apples: p.seed % 3 === 0 ? 2 : 0 });
  }

  /** Four rune pillars at the compass points around a sealed chest, and a riddle tablet. */
  private buildRuneCircle(p: Poi, b: Built): void {
    const m = this.host.mats;
    const riddle = RUNE_RIDDLES[p.seed % RUNE_RIDDLES.length];
    const solvedKey = 'runes:' + p.id;
    const stone = m.getMat('#7c7f88', { roughness: 0.9, bump: 'stone', pattern: 'stone' });
    const dirs: Record<'N' | 'E' | 'S' | 'W', { dx: number; dz: number; cap: string; name: string }> = {
      N: { dx: 0, dz: -1, cap: '#e8f2ff', name: 'north' },
      E: { dx: 1, dz: 0, cap: '#ffd060', name: 'east' },
      S: { dx: 0, dz: 1, cap: '#78d860', name: 'south' },
      W: { dx: -1, dz: 0, cap: '#f07050', name: 'west' },
    };
    const R = 6.5;
    const pillars: Record<string, { mat: THREE.MeshStandardMaterial; x: number; z: number; y: number }> = {};
    let progress = 0;
    const solved = () => this.done.has(solvedKey);
    const chest = this.chest(b, p.x, p.z, { marks: 70 + (p.seed % 3) * 15, arrows: 10, apples: 1, heart: p.seed % 3 === 0, hold: !solved(), sealed: !solved() });
    if (solved()) {
      if (chest.sealRing) chest.sealRing.visible = false;
    }
    this.action(b, `${p.id}_seal`, p.x, chest.y, p.z, 2.6, () => (solved() ? null : 'Sealed: read the tablet, then touch the 4 pillars in order'), () =>
      this.host.toast('Read the stone tablet just outside the ring, then touch the pillars in the order its riddle gives.', 4)
    );
    for (const key of ['N', 'E', 'S', 'W'] as const) {
      const d = dirs[key];
      const x = p.x + d.dx * R;
      const z = p.z + d.dz * R;
      const g = new THREE.Group();
      addVoxelBox(g, 1.2, 0.4, 1.2, stone, 0, 0.2, 0);
      addVoxelBox(g, 0.8, 2.6, 0.8, stone, 0, 1.6, 0);
      addVoxelBox(g, 1.0, 0.3, 1.0, m.getMat(d.cap, { roughness: 0.6 }), 0, 3.05, 0);
      const mat = m.getMat('#5ae0ff', { roughness: 0.3, emissive: '#36c8ff', emissiveIntensity: solved() ? 1.6 : 0.08 }).clone();
      const glow = new THREE.Group();
      for (const face of [0, 1, 2, 3]) {
        const a = (face * Math.PI) / 2;
        addVoxelBox(glow, 0.36, 0.9, 0.06, mat, Math.sin(a) * 0.42, 1.8, Math.cos(a) * 0.42, false).rotation.y = a;
      }
      g.add(glow);
      b.live.push(glow);
      const y = this.place(b, g, x, z, 0);
      this.box(b, x, z, 0.45, 0.45, 0, y, 3.2, `poi_rune_${p.id}_${key}`);
      pillars[key] = { mat, x, z, y };
      this.action(b, `${p.id}_${key}`, x, y, z, 2.4, () => (solved() ? null : `Touch the ${d.name} rune pillar`), () => {
        if (solved()) return;
        const want = riddle.order[progress];
        if (key === want) {
          progress++;
          mat.emissiveIntensity = 1.6;
          this.host.chime();
          this.host.particles(x, y + 2, z, 0x5ae0ff, 10);
          if (progress === 4) {
            this.done.add(solvedKey);
            this.saveDone();
            if (chest.sealRing) chest.sealRing.visible = false;
            this.host.world.chests.push(chest);
            b.chests.push(chest);
            this.host.particles(p.x, chest.y + 1, p.z, 0xffe478, 24);
            this.host.toast('The rune circle hums. The seal on the chest breaks!', 3);
            this.host.save();
          }
        } else {
          progress = 0;
          for (const k of Object.keys(pillars)) pillars[k].mat.emissiveIntensity = 0.08;
          this.host.toast('The runes flicker and fall silent. Read the tablet and try again.', 2.6);
        }
      });
    }
    // Riddle tablet just outside the ring, facing the road
    const tx = p.x + Math.sin(p.rot) * (R + 2.5);
    const tz = p.z + Math.cos(p.rot) * (R + 2.5);
    const tab = new THREE.Group();
    addVoxelBox(tab, 1.6, 1.2, 0.3, stone, 0, 0.9, 0);
    addVoxelBox(tab, 1.8, 0.2, 0.5, stone, 0, 0.1, 0);
    const ty = this.place(b, tab, tx, tz, p.rot);
    this.box(b, tx, tz, 0.8, 0.2, p.rot, ty, 1.5, `poi_tablet_${p.id}`);
    this.action(b, `${p.id}_tablet`, tx, ty, tz, 2.4, () => 'Read the rune tablet', () => {
      this.host.say([
        { speaker: 'Rune Tablet', text: riddle.text },
        { speaker: 'Pip', text: solved() ? 'We already solved this one, Wren!' : 'The pillars have coloured caps: white for north, gold for east, green for south, red for west. The map shows which way is north.' },
      ]);
    });
  }

  /** A trader with a cart, selling travel supplies and passing on rumours of nearby finds. */
  private buildTrader(p: Poi, b: Built): void {
    const m = this.host.mats;
    const wood = m.getMat('#8a5a30', { roughness: 0.82, bump: 'wood', pattern: 'wood' });
    const woodD = m.getMat('#5a391e', { bump: 'wood', pattern: 'wood' });
    const canvas = m.getMat('#efe6d0', { roughness: 0.85, pattern: 'cloth' });
    const iron = m.getMat('#3c424e', { roughness: 0.38, metalness: 0.78 });
    const g = new THREE.Group();
    addVoxelBox(g, 2.4, 0.5, 3.6, wood, 0, 1.0, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addVoxelBox(g, 0.2, 1.1, 1.1, woodD, sx * 1.3, 0.55, sz * 1.1);
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) addVoxelBox(g, 0.1, 1.6, 0.1, woodD, sx * 1.15, 2.0, sz * 1.6);
    addVoxelBox(g, 2.6, 0.12, 3.6, canvas, 0, 2.85, 0);
    addVoxelBox(g, 0.8, 0.6, 0.8, wood, 0.5, 1.55, 0.9);
    addVoxelBox(g, 0.6, 0.6, 0.6, iron, -0.5, 1.55, 0.6);
    addVoxelBox(g, 0.2, 0.2, 2.4, woodD, 0, 0.9, 2.9);
    const cy = this.place(b, g, p.x, p.z, p.rot + Math.PI / 2);
    this.box(b, p.x, p.z, 1.4, 2.0, p.rot + Math.PI / 2, cy, 3, `poi_cart_${p.id}`);
    const fx = Math.sin(p.rot);
    const fz = Math.cos(p.rot);
    const nx = p.x + fx * 2.4;
    const nz = p.z + fz * 2.4;
    const name = TRADER_NAMES[p.seed % TRADER_NAMES.length] + ' the Peddler';
    const villager = buildNpcVillager(this.host.mats, 'merchant');
    const ny = this.place(b, villager, nx, nz, p.rot);
    b.live.push(villager);
    this.cyl(b, nx, nz, 0.5, ny, 1.9, `poi_trader_${p.id}`);
    this.lantern(b, p.x - fz * 2.2, p.z + fx * 2.2);
    this.action(b, p.id, nx, ny, nz, 2.8, () => `Trade with ${name}`, () => this.trade(p, name, nx, nz));
  }

  private trade(p: Poi, name: string, x: number, z: number): void {
    const inv = this.host.inv();
    const buy = (cost: number, give: () => void, what: string) => () => {
      if (inv.marks < cost) {
        this.host.say([{ speaker: name, text: 'Come back when your purse is heavier, friend.' }]);
        return;
      }
      inv.marks -= cost;
      give();
      this.host.chime();
      this.host.toast(`Bought ${what}`, 2);
      this.host.save();
    };
    const opts: SagaChoice[] = [
      { label: '10 Arrows (15 Marks)', disabled: inv.marks < 15, pick: buy(15, () => (inv.arrows += 10), '10 Arrows') },
      { label: '3 Apples (9 Marks)', disabled: inv.marks < 9, pick: buy(9, () => (inv.apples += 3), '3 Apples') },
      { label: 'Hearty Skewer (14 Marks)', disabled: inv.marks < 14, pick: buy(14, () => (inv.meals += 1), 'a Hearty Skewer. Press H to eat it') },
      { label: 'Any news from the road?', pick: () => this.host.say(this.rumour(p, name, x, z)) },
      { label: 'Goodbye', pick: () => undefined },
    ];
    this.host.choose(name, `Supplies for the long road! You have ${inv.marks} Marks.`, opts);
  }

  /** Point the player at the nearest find they have not done yet. */
  private rumour(p: Poi, name: string, x: number, z: number): DialogueLine[] {
    let best: Poi | null = null;
    let bd = Infinity;
    for (const q of POIS) {
      if (q === p) continue;
      const todo =
        (q.ws === 'stone' && !this.done.has('stone:' + q.id)) ||
        (q.ws === 'runes' && !this.done.has('runes:' + q.id)) ||
        ((q.ws === 'lookout' || q.ws === 'cache') && !this.host.chestOpened('chest_' + q.id)) ||
        (q.kind === 'camp' && !this.clearedCamps.has(q.id));
      if (!todo) continue;
      const d = Math.hypot(q.x - x, q.z - z);
      if (d > 60 && d < bd) {
        bd = d;
        best = q;
      }
    }
    const gossip = TRADER_GOSSIP[p.seed % TRADER_GOSSIP.length];
    if (!best) return [{ speaker: name, text: gossip }];
    const ang = Math.atan2(best.x - x, -(best.z - z));
    const compass = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
    const dist = Math.round(bd / 50) * 50;
    const what =
      best.kind === 'camp'
        ? `a monster camp, ${best.name}. The hamlets pay a bounty when one is cleared`
        : best.ws === 'stone'
          ? 'one of the old Warden Stones. Folk say they tell secrets'
          : best.ws === 'runes'
            ? 'a ring of rune pillars with a sealed chest in the middle'
            : best.ws === 'lookout'
              ? 'an old lookout tower. Something glints at the top'
              : "a traveller's cache under a pile of stones";
    return [
      { speaker: name, text: `About ${dist} metres ${compass} of here there's ${what}.` },
      { speaker: name, text: gossip },
    ];
  }

  /** An overturned cart by the road, with the ambushers' loot sealed until they are beaten. */
  private buildAmbush(p: Poi, b: Built): void {
    const m = this.host.mats;
    const wood = m.getMat('#8a5a30', { roughness: 0.82, bump: 'wood', pattern: 'wood' });
    const woodD = m.getMat('#5a391e', { bump: 'wood', pattern: 'wood' });
    const g = new THREE.Group();
    const bed = addVoxelBox(g, 2.4, 0.5, 3.4, wood, 0, 0.9, 0);
    bed.rotation.z = 1.2;
    addVoxelBox(g, 0.2, 1.1, 1.1, woodD, 1.3, 0.55, 1.1);
    addVoxelBox(g, 0.8, 0.7, 0.8, wood, -1.6, 0.35, 1.4);
    addVoxelBox(g, 0.7, 0.6, 0.7, woodD, -1.2, 0.3, -1.6);
    addVoxelBox(g, 0.6, 0.5, 0.6, wood, 1.8, 0.25, -1.2);
    const y = this.place(b, g, p.x, p.z, p.rot);
    this.box(b, p.x, p.z, 1.4, 1.8, p.rot, y, 1.8, `poi_wreck_${p.id}`);
    const fx = Math.sin(p.rot);
    const fz = Math.cos(p.rot);
    this.chest(b, p.x - fx * 2.6, p.z - fz * 2.6, { campId: p.id, marks: 30 + (p.seed % 4) * 10, arrows: 8, apples: 1 });
  }

  /** A few apple trees with fruit to pick (they grow back while you are away). */
  private buildGrove(p: Poi, b: Built): void {
    const m = this.host.mats;
    const bark = m.getMat('#6a4424', { roughness: 0.9, bump: 'wood', pattern: 'wood' });
    const leaves = [m.getMat('#4f9a3a', { roughness: 0.85 }), m.getMat('#5fae44', { roughness: 0.85 })];
    const red = m.getMat('#e0402e', { roughness: 0.5 });
    for (let i = 0; i < 3; i++) {
      const a = p.rot + (i / 3) * Math.PI * 2;
      const tx = p.x + Math.sin(a) * 4;
      const tz = p.z + Math.cos(a) * 4;
      const g = new THREE.Group();
      addVoxelBox(g, 0.5, 2.2, 0.5, bark, 0, 1.1, 0);
      addVoxelBox(g, 2.6, 1.6, 2.6, leaves[i % 2], 0, 2.8, 0);
      addVoxelBox(g, 1.8, 0.9, 1.8, leaves[(i + 1) % 2], 0, 3.85, 0);
      for (let k = 0; k < 5; k++) addVoxelBox(g, 0.3, 0.3, 0.3, red, Math.sin(k * 1.3) * 1.3, 2.4 + (k % 2) * 0.6, Math.cos(k * 1.3) * 1.3, false);
      const ty = this.place(b, g, tx, tz, a);
      this.cyl(b, tx, tz, 0.35, ty, 2.2, `poi_tree_${p.id}_${i}`);
      // A fallen apple under each tree
      const ax = tx + Math.sin(a + 1) * 1.6;
      const az = tz + Math.cos(a + 1) * 1.6;
      const mesh = buildApplePickup(this.host.mats);
      const ay = getTerrainHeight(ax, az) + 0.16;
      mesh.position.set(ax, ay, az);
      b.group.add(mesh);
      b.pickups.push({ id: `apple_${p.id}_${i}`, kind: 'apple', x: ax, y: ay, z: az, amount: 1, collected: false, mesh, phase: i });
    }
    this.hay(b, p.x, p.z);
  }

  /** A tall timber lookout with a ladder; the Wardens left a chest on the platform. */
  private buildLookout(p: Poi, b: Built): void {
    const m = this.host.mats;
    const wood = m.getMat('#7a4e2a', { bump: 'wood', pattern: 'wood' });
    const woodD = m.getMat('#5a391e', { bump: 'wood', pattern: 'wood' });
    const roof = m.getMat('#8a3a2a', { roughness: 0.8, pattern: 'roof' });
    const H = 8;
    const g = new THREE.Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addVoxelBox(g, 0.4, H + 2.4, 0.4, woodD, sx * 1.7, (H + 2.4) / 2, sz * 1.7);
    for (let lv = 1; lv < 4; lv++) {
      addVoxelBox(g, 3.8, 0.2, 0.2, wood, 0, lv * 2.2, 1.7);
      addVoxelBox(g, 3.8, 0.2, 0.2, wood, 0, lv * 2.2, -1.7);
      addVoxelBox(g, 0.2, 0.2, 3.8, wood, 1.7, lv * 2.2, 0);
      addVoxelBox(g, 0.2, 0.2, 3.8, wood, -1.7, lv * 2.2, 0);
    }
    addVoxelBox(g, 4.4, 0.3, 4.4, wood, 0, H, 0);
    for (const [w, d, x, z] of [
      [4.4, 0.15, 0, 2.15],
      [4.4, 0.15, 0, -2.15],
      [0.15, 4.4, 2.15, 0],
      [0.15, 4.4, -2.15, 0],
    ]) addVoxelBox(g, w, 0.9, d, wood, x, H + 0.6, z);
    addVoxelBox(g, 5.0, 0.3, 5.0, roof, 0, H + 2.5, 0);
    addVoxelBox(g, 3.4, 0.3, 3.4, roof, 0, H + 2.8, 0);
    // Ladder up the front
    for (let r = 0; r < 14; r++) addVoxelBox(g, 1.1, 0.12, 0.12, woodD, 0, 0.5 + r * 0.56, 2.3);
    for (const sx of [-1, 1]) addVoxelBox(g, 0.14, H, 0.14, woodD, sx * 0.55, H / 2, 2.3);
    const y = this.place(b, g, p.x, p.z, p.rot);
    // The tower body is climbable; the platform is a floor you can stand on
    b.colliders.push({ id: `poi_lookout_${p.id}`, kind: 'box', x: p.x, z: p.z, minY: y - 0.4, maxY: y + H + 0.15, halfX: 2.2, halfZ: 2.2, rotY: p.rot, blocksCamera: false, climbable: true, active: true });
    this.chest(b, p.x, p.z, { marks: 60 + (p.seed % 3) * 20, arrows: 12, apples: 2, heart: p.seed % 4 === 1, y: y + H + 0.15 });
  }

  private buildFarm(p: Poi, b: Built): void {
    const rot = p.rot;
    const fx = Math.sin(rot);
    const fz = Math.cos(rot);
    this.cottage(b, p.x - fx * 6, p.z - fz * 6, rot, 6, 4.6, p.variant === 0 ? '#a84a3a' : '#5a7a3a');
    // Barn
    this.cottage(b, p.x + fz * 9, p.z - fx * 9, rot + Math.PI / 2, 8, 6, '#8a2e26', '#b8463a');
    this.field(b, p.x + fx * 10, p.z + fz * 10, rot, 16, 9.6, p.seed % 3);
    this.field(b, p.x - fz * 11 + fx * 4, p.z + fx * 11 + fz * 4, rot + Math.PI / 2, 10, 8, (p.seed + 1) % 3);
    this.hay(b, p.x + fz * 4 - fx * 2, p.z - fx * 4 - fz * 2);
    if (p.variant === 1) {
      const wm = buildWindmill(this.host.mats);
      const x = p.x - fz * 7 - fx * 7;
      const z = p.z + fx * 7 - fz * 7;
      const y = this.place(b, wm.group, x, z, rot);
      b.sails.push(wm.sails);
      this.cyl(b, x, z, 2.4, y, 9, `poi_mill_${p.id}`);
    } else {
      for (let i = 0; i < 4; i++) {
        const sh = buildPastureSheep(this.host.mats);
        const a = rot + 1.2 + i * 0.5;
        this.place(b, sh.group, p.x - Math.sin(a) * 12, p.z - Math.cos(a) * 12, a * 2);
      }
    }
    this.villager(b, p.x - fx * 2.5 + fz * 2, p.z - fz * 2.5 - fx * 2, rot, p.seed * 5);
  }

  private buildRuin(p: Poi, b: Built): void {
    const m = this.host.mats;
    const stone = m.getMat('#8c8e96', { roughness: 0.9, bump: 'stone', pattern: 'stone' });
    const stoneD = m.getMat('#6c6e78', { roughness: 0.92, bump: 'stone', pattern: 'stone' });
    const moss = m.getMat('#4c8a3c', { roughness: 0.9 });
    const g = new THREE.Group();
    const y0 = getTerrainHeight(p.x, p.z);
    const v = p.variant;
    if (v === 0 || v === 3) {
      // A broken round watchtower
      const ringN = 12;
      const R = 3.4;
      for (let i = 0; i < ringN; i++) {
        const a = (i / ringN) * Math.PI * 2;
        const hgt = 3 + hash2(p.seed, i) * (v === 0 ? 9 : 4) * (i > ringN * 0.6 ? 0.4 : 1);
        const bx = Math.cos(a) * R;
        const bz = Math.sin(a) * R;
        const blk = addVoxelBox(g, 1.9, hgt, 1.2, i % 3 ? stone : stoneD, bx, hgt / 2, bz);
        blk.rotation.y = -a;
        addVoxelBox(g, 1.7, 0.2, 1.0, moss, bx, hgt + 0.1, bz).rotation.y = -a;
        this.cyl(b, p.x + Math.cos(p.rot) * bx + Math.sin(p.rot) * bz, p.z - Math.sin(p.rot) * bx + Math.cos(p.rot) * bz, 0.95, y0, hgt, `poi_ruin_${p.id}_${i}`);
      }
      // Fallen blocks
      for (let i = 0; i < 6; i++) {
        const a = hash2(p.seed, i + 30) * Math.PI * 2;
        const r = 5 + hash2(p.seed, i + 31) * 5;
        const blk = addVoxelBox(g, 1.2, 0.8, 1.0, stoneD, Math.cos(a) * r, 0.3, Math.sin(a) * r);
        blk.rotation.set(0.2, a, 0.15);
      }
    } else if (v === 1) {
      // Broken walls of an old hall
      const W = 14;
      const D = 10;
      const walls: Array<[number, number, number, number]> = [
        [-W / 2, -D / 2, W / 2, -D / 2],
        [W / 2, -D / 2, W / 2, D / 2],
        [-W / 2, D / 2, -1.5, D / 2],
        [-W / 2, -D / 2, -W / 2, D / 2],
      ];
      walls.forEach(([ax, az, bx, bz], wi) => {
        const len = Math.hypot(bx - ax, bz - az);
        const segs = Math.round(len / 2);
        for (let i = 0; i < segs; i++) {
          const t = (i + 0.5) / segs;
          const hgt = 1 + hash2(p.seed + wi, i) * 4.5;
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          const blk = addVoxelBox(g, bx === ax ? 0.9 : 2, hgt, bx === ax ? 2 : 0.9, (i + wi) % 3 ? stone : stoneD, x, hgt / 2, z);
          if (hash2(p.seed + wi, i + 9) > 0.5) addVoxelBox(blk.parent!, bx === ax ? 0.8 : 1.8, 0.18, bx === ax ? 1.8 : 0.8, moss, x, hgt + 0.08, z);
          const wx = p.x + Math.cos(p.rot) * x + Math.sin(p.rot) * z;
          const wz = p.z - Math.sin(p.rot) * x + Math.cos(p.rot) * z;
          this.cyl(b, wx, wz, 1.05, y0, hgt, `poi_ruin_${p.id}_${wi}_${i}`);
        }
      });
    } else {
      // A ring of old standing pillars around a cracked altar
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const hgt = 4 + hash2(p.seed, i) * 3;
        const x = Math.cos(a) * 7;
        const z = Math.sin(a) * 7;
        if (hash2(p.seed, i + 3) > 0.25) {
          addVoxelBox(g, 1.3, hgt, 1.3, stone, x, hgt / 2, z);
          addVoxelBox(g, 1.6, 0.4, 1.6, stoneD, x, hgt + 0.2, z);
          const wx = p.x + Math.cos(p.rot) * x + Math.sin(p.rot) * z;
          const wz = p.z - Math.sin(p.rot) * x + Math.cos(p.rot) * z;
          this.cyl(b, wx, wz, 0.9, y0, hgt + 0.4, `poi_ruin_${p.id}_${i}`);
        } else addVoxelBox(g, 1.3, 1.3, hgt, stoneD, x, 0.6, z).rotation.y = a;
      }
      addVoxelBox(g, 3, 0.9, 2, stoneD, 0, 0.45, 0);
      this.box(b, p.x, p.z, 1.5, 1.0, p.rot, y0, 0.9, `poi_altar_${p.id}`);
    }
    this.place(b, g, p.x, p.z, p.rot, y0);
    // Some ruins hide a small cache
    if (hash2(p.seed, 99) > 0.35) {
      const a = p.rot + 0.7;
      this.chest(b, p.x + Math.sin(a) * (v === 1 ? 3 : 1.5), p.z + Math.cos(a) * (v === 1 ? 3 : 1.5), { marks: 20 + (p.seed % 4) * 10, arrows: 6, apples: 1 });
    }
  }

  private buildCamp(p: Poi, b: Built): void {
    const m = this.host.mats;
    const tower = buildMonsterWatchtower(m);
    const tx = p.x + Math.sin(p.rot) * 7;
    const tz = p.z + Math.cos(p.rot) * 7;
    const ty = this.place(b, tower, tx, tz, p.rot);
    this.box(b, tx, tz, 1.6, 1.6, p.rot, ty, 5.5, `poi_tower_${p.id}`);
    const fire = buildCampfire(m, true);
    const fy = this.place(b, fire.group, p.x, p.z);
    b.fires.push({ id: `poi_fire_${p.id}`, x: p.x, y: fy, z: p.z, withPot: true, flame1: fire.flame1, flame2: fire.flame2, light: fire.light });
    this.cyl(b, p.x, p.z, 0.9, fy, 0.8, `poi_fire_${p.id}`);
    // Hide tents
    const hide = m.getMat('#9a6a44', { roughness: 0.9, pattern: 'cloth' });
    const hideD = m.getMat('#7a4a2e', { roughness: 0.9, pattern: 'cloth' });
    for (let i = 0; i < 2; i++) {
      const a = p.rot + Math.PI + (i ? 0.8 : -0.8);
      const x = p.x + Math.sin(a) * 7.5;
      const z = p.z + Math.cos(a) * 7.5;
      const g = new THREE.Group();
      const l = addVoxelBox(g, 2.6, 0.2, 3.4, hide, -0.8, 1.1, 0);
      l.rotation.z = 0.85;
      const r = addVoxelBox(g, 2.6, 0.2, 3.4, hideD, 0.8, 1.1, 0);
      r.rotation.z = -0.85;
      const y = this.place(b, g, x, z, a);
      this.box(b, x, z, 1.5, 1.8, a, y, 2, `poi_tent_${p.id}_${i}`);
    }
    // Bones and spikes around the edge
    const bone = m.getMat('#e8e0cc', { roughness: 0.75 });
    const wood = m.getMat('#5a3a1e', { roughness: 0.85, bump: 'wood' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const g = new THREE.Group();
      addVoxelBox(g, 0.24, 1.6, 0.24, wood, 0, 0.6, 0).rotation.z = 0.3;
      if (i % 3 === 0) addVoxelBox(g, 0.42, 0.32, 0.36, bone, 0.2, 1.45, 0);
      this.place(b, g, p.x + Math.cos(a) * 12, p.z + Math.sin(a) * 12, a);
    }
    this.chest(b, p.x - Math.sin(p.rot) * 3.5, p.z - Math.cos(p.rot) * 3.5, { campId: p.id, marks: 40 + (p.seed % 5) * 12, arrows: 10, apples: 2, heart: p.seed % 4 === 0 });
  }
}
