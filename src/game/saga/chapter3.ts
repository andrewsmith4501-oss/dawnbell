// Chapter Three: The Gloaming Fen. Old Wick, glowcaps, the Moonlily, Mirewatch Tower,
// the Ember Lantern, the Mire Key and the Bogwraith (Corwin).
import * as THREE from 'three';
import { addVoxelBox } from '../voxelBuilder';
import { MIREWATCH, WATER_Y, getTerrainHeight } from '../math';
import type { SolidCollider } from '../collision';
import { L, type SagaSystem } from './saga';
import { TILE, type BuiltRoom, type RoomDef } from './rooms';
import { DG_MIRE, addChest, addDoorSlab, addWorldPost, roomEnemies, smallKey } from './dungeon';
import { LOOKS } from './people';
import { building, doorOf, sign } from './chapter1';

const WICK_HUT = { x: -86, z: -80, rot: 0, w: 5.4, d: 4.4 };
const TOWER_DOOR = { x: MIREWATCH.towerX + 2.75, z: MIREWATCH.towerZ };
const MW = 'Mirewatch Tower';

const mw = (id: string, name: string, map: string[], doors: RoomDef['doors'], dark = false): RoomDef => ({
  id,
  name,
  map,
  floor: DG_MIRE.floor,
  wall: DG_MIRE.wall,
  wallTop: DG_MIRE.wallTop,
  fog: dark ? '#040706' : DG_MIRE.fog,
  doors,
});

const ROOMS: RoomDef[] = [
  {
    id: 'wickhut',
    name: "Old Wick's Hut",
    floor: '#7a5a3a',
    floor2: '#4a6a3a',
    wall: '#8a6a48',
    map: ['#########', '#BB.RR.T#', '#.......#', '#..,,,..#', '#X..,..X#', '#.......#', '####D####'],
    doors: { D: { to: 'world', label: 'Leave', ...doorOf(WICK_HUT) } },
  },
  mw(
    'mw1',
    'Mirewatch Tower',
    [
      '#########NN#########',
      '#########..#########',
      '#..................#',
      '#..I............I..#',
      '#..................#',
      'W..................E',
      'W..................E',
      '#..................#',
      '#..I............I..#',
      '#..................#',
      '#..B............X..#',
      '#..................#',
      '#########..#########',
      '#########DD#########',
    ],
    {
      D: { to: 'world', label: 'To the fen', x: TOWER_DOOR.x + 1.2, z: TOWER_DOOR.z, yaw: Math.PI / 2 },
      N: { to: 'mw6', door: 'S', label: 'Gallery', needs: 'mw_l1', keyPool: 'mw_keys', lockedText: 'A locked door. You need a small key.' },
      W: { to: 'mw2', door: 'E', label: 'Dark Hall' },
      E: { to: 'mw3', door: 'W', label: 'Block Room' },
    }
  ),
  mw(
    'mw2',
    'Mirewatch: Dark Hall',
    [
      '##################',
      '#................#',
      '#..X..I....I..B..#',
      '#................#',
      '#................E',
      '#.......c........E',
      '#................#',
      '#..B..I....I..X..#',
      '#................#',
      '##################',
    ],
    { E: { to: 'mw1', door: 'W', label: 'Entry' } },
    true
  ),
  mw(
    'mw3',
    'Mirewatch: Block Room',
    [
      '####################',
      '#................c.#',
      '#..k......####.....#',
      '#.........#qq#.....#',
      '#.........#..#.....#',
      'W..............k...#',
      'W..................#',
      '#..........k.......#',
      '#..................#',
      '#..B...............#',
      '#..................#',
      '#########..#########',
      '#########SS#########',
    ],
    {
      W: { to: 'mw1', door: 'E', label: 'Entry' },
      S: { to: 'mw4', door: 'N', label: 'Armory', needs: 'mw_p3', lockedText: 'Iron bars. Two golden plates in the nook must be what opens them.' },
    }
  ),
  mw(
    'mw4',
    'Mirewatch: Armory',
    [
      '#########NN#########',
      '#########..#########',
      '#..................#',
      '#..I............I..#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..I............I..#',
      '#..................#',
      '#..X....c.....B....#',
      '####################',
    ],
    { N: { to: 'mw3', door: 'S', label: 'Block Room', blockedBy: 'mw_fight4', blockedText: 'The way out is sealed!' } }
  ),
  mw(
    'mw5',
    'Mirewatch: Brazier Hall',
    [
      '##################',
      '#................#',
      '#..z..........z..#',
      '#................#',
      '#................E',
      '#................E',
      '#........c.......#',
      '#..z..........z..#',
      '#................#',
      '##################',
    ],
    { E: { to: 'mw6', door: 'W', label: 'Gallery' } },
    true
  ),
  mw(
    'mw6',
    'Mirewatch: Gallery',
    [
      '##########NN##########',
      '##########..##########',
      '#....................#',
      '#..I..............I..#',
      '#.......v....v.......#',
      '#____________________#',
      '#____________________#',
      'W....................#',
      'W....................#',
      '#....v..........v....#',
      '#..I..............I..#',
      '#....................#',
      '##########..##########',
      '##########SS##########',
    ],
    {
      S: { to: 'mw1', door: 'N', label: 'Entry' },
      N: {
        to: 'mw7',
        door: 'S',
        label: 'Bell Loft',
        needs: 'mw_bl',
        bigKey: 'mw_bk',
        bigKeyText: 'The Mire Key turns with a cold, wet clunk.',
        lockedText: 'A great green-bronze lock. You need the Mire Key.',
      },
      W: { to: 'mw5', door: 'E', label: 'Brazier Hall', needs: 'mw_vine', lockedText: 'Black gloomvines choke the doorway. They look like they would burn.' },
    }
  ),
  mw(
    'mw7',
    'Mirewatch: Bell Loft',
    [
      '######################',
      '#....................#',
      '#....................#',
      '#...z............z...#',
      '#....................#',
      '#....................#',
      '#....................#',
      '#....................#',
      '#....................#',
      '#...z............z...#',
      '#....................#',
      '##########..##########',
      '##########SS##########',
    ],
    { S: { to: 'mw6', door: 'N', label: 'Gallery', blockedBy: 'mw_fight', blockedText: 'The way out is sealed!' } },
    true
  ),
];

/* ---------------- small builders ---------------- */
function glowcapMesh(saga: SagaSystem): THREE.Group {
  const m = saga.host.mats;
  const g = new THREE.Group();
  addVoxelBox(g, 0.1, 0.3, 0.1, m.getMat('#e8f0e0'), 0, 0.15, 0);
  addVoxelBox(g, 0.38, 0.14, 0.38, m.getMat('#60f0c0', { emissive: '#30d8a0', emissiveIntensity: 1.6 }), 0, 0.34, 0, false);
  addVoxelBox(g, 0.07, 0.18, 0.07, m.getMat('#e8f0e0'), 0.2, 0.09, 0.1);
  addVoxelBox(g, 0.18, 0.08, 0.18, m.getMat('#60f0c0', { emissive: '#30d8a0', emissiveIntensity: 1.6 }), 0.2, 0.2, 0.1, false);
  return g;
}

function addGlowcap(saga: SagaSystem, flag: string, x: number, z: number, shown: () => boolean = () => true): void {
  const F = saga.F;
  const g = glowcapMesh(saga);
  const y = getTerrainHeight(x, z);
  g.position.set(x, y, z);
  saga.addProp(g, () => shown() && !F[flag]);
  saga.addSpot({
    id: flag,
    x,
    z,
    radius: 1.7,
    label: () => 'Pick the glowcap',
    shown: () => shown() && !F[flag],
    act: () => {
      F[flag] = true;
      F.caps = Number(F.caps || 0) + 1;
      saga.host.sfx('item');
      saga.host.particles(x, y + 0.4, z, 0x60f0c0, 12, 3);
      saga.host.toast(`Glowcap: ${F.caps} of 5${Number(F.caps) >= 5 ? '. Take them to Old Wick!' : ''}`, 2.4);
      saga.host.save();
    },
  });
}

function vineMesh(saga: SagaSystem, w: number, h: number): THREE.Group {
  const m = saga.host.mats;
  const g = new THREE.Group();
  const vine = m.getMat('#1a1420', { roughness: 0.95 });
  const thorn = m.getMat('#3a2a4a', { roughness: 0.8 });
  for (let i = 0; i < 9; i++) {
    const b = addVoxelBox(g, 0.18, h * (0.6 + ((i * 37) % 10) / 25), 0.18, vine, (i / 8 - 0.5) * w, h * 0.4, ((i * 13) % 5) * 0.06);
    b.rotation.z = ((i % 3) - 1) * 0.35;
  }
  for (let i = 0; i < 6; i++) addVoxelBox(g, w * 0.9, 0.14, 0.16, thorn, 0, 0.4 + i * (h / 6), 0.02).rotation.z = (i % 2 ? 1 : -1) * 0.12;
  return g;
}

/** Braziers in a room: each lit with the Ember Lantern, burning for `burn` seconds. */
function addBraziers(
  saga: SagaSystem,
  room: BuiltRoom,
  opts: { id: string; burn: number; onAllLit: () => void; active: () => boolean; keepLit?: () => boolean }
): { reset: () => void } {
  const m = saga.host.mats;
  const F = saga.F;
  const stone = m.getMat('#3a4a44', { bump: 'stone' });
  const flameMat = m.getMat('#ffb040', { emissive: '#ff7a10', emissiveIntensity: 2.2 });
  const list = room.find('z').map((t, i) => {
    const g = new THREE.Group();
    addVoxelBox(g, 0.5, 0.9, 0.5, stone, 0, 0.45, 0);
    addVoxelBox(g, 0.9, 0.24, 0.9, stone, 0, 1.0, 0);
    const flame = addVoxelBox(g, 0.5, 0.6, 0.5, flameMat, 0, 1.4, 0, false);
    g.position.set(t.x, 0, t.z);
    const col: SolidCollider = { id: `braz_${opts.id}_${i}`, kind: 'box', x: t.x, z: t.z, minY: -1, maxY: 1.2, halfX: 0.45, halfZ: 0.45, blocksCamera: false, climbable: false, active: true };
    saga.addProp(g, () => true, [col]);
    return { t, flame, time: 0 };
  });
  let fired = false;
  let clock = 0;
  saga.onUpdate((dt) => {
    clock += dt;
    const keep = opts.keepLit?.() ?? false;
    for (const b of list) {
      if (b.time > 0 && !keep) b.time = Math.max(0, b.time - dt);
      const lit = keep || b.time > 0;
      b.flame.visible = lit;
      if (lit) b.flame.scale.set(1, 0.85 + Math.sin(clock * 12 + b.t.c) * 0.15, 1);
    }
    if (!keep && list.every((b) => b.time > 0) && !fired) {
      fired = true;
      opts.onAllLit();
    }
    if (list.some((b) => b.time <= 0)) fired = false;
  });
  list.forEach((b, i) =>
    saga.addSpot({
      id: `braz_${opts.id}_${i}`,
      x: b.t.x,
      z: b.t.z,
      y: 0,
      radius: 1.9,
      label: () => (F.lantern ? 'Light the brazier' : 'A cold brazier'),
      shown: () => opts.active() && b.time <= 0 && !(opts.keepLit?.() ?? false),
      act: () => {
        if (!F.lantern) {
          saga.host.toast('It needs a flame.', 1.6);
          return;
        }
        b.time = opts.burn;
        saga.host.sfx('gate');
        saga.host.particles(b.t.x, 1.4, b.t.z, 0xffa040, 12, 3);
      },
    })
  );
  return {
    reset: () => {
      for (const b of list) b.time = 0;
      fired = false;
    },
  };
}

/* ---------------- the fen out in the world ---------------- */
function setupFen(saga: SagaSystem): void {
  const F = saga.F;
  const host = saga.host;
  const m = host.mats;

  // Old Wick's stilt hut
  building(saga, 'wickhut', WICK_HUT, {
    roof: '#c8a050',
    wall: '#9a7a52',
    chimney: true,
    extra: (g) => {
      const wood = m.getMat('#5a3820', { bump: 'wood' });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) addVoxelBox(g, 0.3, 1.2, 0.3, wood, sx * (WICK_HUT.w / 2 - 0.2), -0.4, sz * (WICK_HUT.d / 2 - 0.2));
      addVoxelBox(g, 0.3, 0.5, 0.3, m.getMat('#60f0c0', { emissive: '#30d8a0', emissiveIntensity: 1.4 }), 1.4, 2.1, WICK_HUT.d / 2 + 0.3, false);
    },
  });
  const hutDoor = doorOf(WICK_HUT, 0.45);
  saga.addSpot({ id: 'door_wick', x: hutDoor.x, z: hutDoor.z, radius: 0.95, auto: true, label: () => "Old Wick's Hut", shown: () => true, act: () => saga.enterRoom('wickhut', 'D') });

  sign(saga, 'sign_fen', -82, -64, -Math.PI / 4, 'Sign', ['THE GLOAMING FEN. Mind the deep water. Lights over the bog lead travelers astray.']);
  sign(saga, 'sign_mw', -92.6, -83.6, -Math.PI / 2, 'Sign', ['MIREWATCH TOWER. Sunk in the year the great bell broke. The old Warden posts still stand.']);

  // The sunken tower
  {
    const y = getTerrainHeight(MIREWATCH.towerX, MIREWATCH.towerZ);
    const g = new THREE.Group();
    const stone = m.getMat('#5a6e66', { bump: 'stone', pattern: 'stone' });
    const stone2 = m.getMat('#4a5a54', { bump: 'stone', pattern: 'stone' });
    const moss = m.getMat('#3a5a2a', { roughness: 0.95 });
    const dark = m.getMat('#0a0c0a', { roughness: 1 });
    const tower = new THREE.Group();
    addVoxelBox(tower, 5.0, 12, 5.0, stone, 0, 5.4, 0);
    addVoxelBox(tower, 5.6, 0.6, 5.6, stone2, 0, 11.6, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) addVoxelBox(tower, 0.9, 1.0, 0.9, stone2, sx * 2.35, 12.3, sz * 2.35);
    addVoxelBox(tower, 2.4, 2.0, 2.4, stone2, 0, 13.2, 0);
    addVoxelBox(tower, 1.2, 1.0, 1.2, m.getMat('#8a9a62', { metalness: 0.6, roughness: 0.4 }), 0, 13.0, 0, false);
    addVoxelBox(tower, 5.1, 1.4, 5.1, moss, 0, 0.3, 0);
    for (let i = 0; i < 5; i++) addVoxelBox(tower, 0.5, 0.8, 0.12, dark, -1.2 + (i % 2) * 2.4, 3 + i * 1.8, 2.52, false);
    addVoxelBox(tower, 0.12, 2.3, 1.4, dark, 2.52, 1.15, 0, false);
    tower.rotation.z = -0.05;
    tower.rotation.x = 0.04;
    g.add(tower);
    g.position.set(MIREWATCH.towerX, y - 0.8, MIREWATCH.towerZ);
    const col: SolidCollider = {
      id: 'mw_tower',
      kind: 'box',
      x: MIREWATCH.towerX,
      z: MIREWATCH.towerZ,
      minY: y - 2,
      maxY: y + 12,
      halfX: 2.5,
      halfZ: 2.5,
      blocksCamera: true,
      climbable: false,
      active: true,
    };
    saga.addProp(g, () => true, [col]);
    saga.addSpot({ id: 'door_mw', x: TOWER_DOOR.x + 0.35, z: TOWER_DOOR.z, radius: 0.95, auto: true, label: () => MW, shown: () => true, act: () => saga.enterRoom('mw1', 'D') });
  }

  // Warden grapple posts: shore -> islet -> tower island, and the Moonlily pond
  addWorldPost(saga, -94.4, -87.4);
  addWorldPost(saga, MIREWATCH.isletX, MIREWATCH.isletZ + 0.4);
  addWorldPost(saga, MIREWATCH.towerX + 3.5, MIREWATCH.towerZ - 1.6);
  addWorldPost(saga, -86.4, -64.2);
  addWorldPost(saga, MIREWATCH.pondX - 0.3, MIREWATCH.pondZ + 0.6);

  // The cold water: no swimming in the lake or the pond
  let dry = { x: -92, z: -84 };
  saga.onUpdate(() => {
    const p = host.player();
    if (p.x > 500) return;
    const inLake = Math.hypot((p.x - MIREWATCH.lakeX) / 13, (p.z - MIREWATCH.lakeZ) / 10) < 1.02;
    const inPond = Math.hypot(p.x - MIREWATCH.pondX, p.z - MIREWATCH.pondZ) < 6;
    if (!inLake && !inPond) return;
    const gh = getTerrainHeight(p.x, p.z);
    if (gh > WATER_Y + 0.1 && p.y < gh + 0.5) dry = { x: p.x, z: p.z };
    if (gh < WATER_Y - 0.3 && p.y < WATER_Y - 0.05 && !saga.grappling) {
      host.teleport(dry.x, getTerrainHeight(dry.x, dry.z) + 0.1, dry.z, p.yaw + Math.PI);
      host.toast('Brr! The bog water is ice cold. Pip hauls you back out.', 2.4);
    }
  });

  // Pip on arrival
  saga.onUpdate(() => {
    if (F.marsh_seen) return;
    const p = host.player();
    if (Math.hypot(p.x - -100, p.z - -76) < 26) {
      F.marsh_seen = true;
      host.say([
        L('Pip', "The Gloaming Fen... It's always sunset here, isn't it? Spooky."),
        L('Pip', 'See that tower sinking into the lake? That must be Mirewatch.'),
        L('Pip', "The water looks freezing. Maybe someone around here knows the way across."),
      ]);
    }
  });

  // Glowcaps (one behind the gloomvines)
  addGlowcap(saga, 'cap1', -120, -70);
  addGlowcap(saga, 'cap2', -126.2, -63.4);
  addGlowcap(saga, 'cap3', -98, -98);
  addGlowcap(saga, 'cap4', -124, -90);
  addGlowcap(saga, 'cap5', -114, -62);
  // Gloomvine nook around cap2
  {
    const nx = -126.2;
    const nz = -63.4;
    const y = getTerrainHeight(nx, nz);
    const rock = m.getMat('#4a4a44', { bump: 'stone' });
    const g = new THREE.Group();
    addVoxelBox(g, 4.2, 2.6, 0.9, rock, 0, 1.3, -1.6);
    addVoxelBox(g, 0.9, 2.6, 3.6, rock, -1.7, 1.3, 0);
    addVoxelBox(g, 0.9, 2.6, 3.6, rock, 1.7, 1.3, 0);
    g.position.set(nx, y, nz);
    const cols: SolidCollider[] = [
      { id: 'nook_b', kind: 'box', x: nx, z: nz - 1.6, minY: y - 1, maxY: y + 2.6, halfX: 2.1, halfZ: 0.45, blocksCamera: false, climbable: true, active: true },
      { id: 'nook_l', kind: 'box', x: nx - 1.7, z: nz, minY: y - 1, maxY: y + 2.6, halfX: 0.45, halfZ: 1.8, blocksCamera: false, climbable: true, active: true },
      { id: 'nook_r', kind: 'box', x: nx + 1.7, z: nz, minY: y - 1, maxY: y + 2.6, halfX: 0.45, halfZ: 1.8, blocksCamera: false, climbable: true, active: true },
    ];
    saga.addProp(g, () => true, cols);
    const v = vineMesh(saga, 2.6, 2.4);
    v.position.set(nx, y, nz + 1.6);
    const vcol: SolidCollider = { id: 'nook_vine', kind: 'box', x: nx, z: nz + 1.6, minY: y - 1, maxY: y + 2.6, halfX: 1.3, halfZ: 0.3, blocksCamera: false, climbable: false, active: true };
    saga.addProp(v, () => !F.vine_m, [vcol]);
    saga.addSpot({
      id: 'nook_burn',
      x: nx,
      z: nz + 2.4,
      radius: 2.0,
      label: () => (F.lantern ? 'Burn the gloomvines' : 'Black gloomvines'),
      shown: () => !F.vine_m,
      act: () => {
        if (!F.lantern) {
          host.say([L('Pip', 'Black vines, thick as rope. They look like they would burn, if we had a flame.')]);
          return;
        }
        F.vine_m = true;
        host.sfx('gate');
        host.particles(nx, y + 1.2, nz + 1.6, 0xff8a30, 26, 5);
        host.toast('The gloomvines shrivel in the lantern flame!', 2.2);
        host.save();
      },
    });
  }

  // Heart piece on the post islet
  {
    const hx = MIREWATCH.isletX + 0.9;
    const hz = MIREWATCH.isletZ - 0.6;
    const y = getTerrainHeight(hx, hz);
    const g = new THREE.Group();
    addVoxelBox(g, 0.36, 0.3, 0.2, m.getMat('#ff6a80', { emissive: '#d83a5a', emissiveIntensity: 0.9 }), 0, 0.7, 0, false);
    addVoxelBox(g, 0.18, 0.16, 0.2, m.getMat('#ff6a80', { emissive: '#d83a5a', emissiveIntensity: 0.9 }), 0, 0.5, 0, false);
    g.position.set(hx, y, hz);
    saga.addProp(g, () => !F.hp_m);
    saga.onUpdate((dt) => (g.rotation.y += dt * 1.6));
    saga.addSpot({ id: 'hp_m', x: hx, z: hz, radius: 1.5, label: () => 'Take the heart piece', shown: () => !F.hp_m, act: () => {
      F.hp_m = true;
      saga.addHeartPiece();
    } });
  }

  // The Moonlily
  {
    const lx = MIREWATCH.pondX + 0.5;
    const lz = MIREWATCH.pondZ - 0.5;
    const y = getTerrainHeight(lx, lz);
    const g = new THREE.Group();
    const petal = m.getMat('#f0f4ff', { emissive: '#a8c0ff', emissiveIntensity: 1.2 });
    addVoxelBox(g, 0.08, 0.4, 0.08, m.getMat('#3a7a3a'), 0, 0.2, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addVoxelBox(g, 0.18, 0.06, 0.3, petal, Math.sin(a) * 0.16, 0.44, Math.cos(a) * 0.16, false).rotation.y = a;
    }
    addVoxelBox(g, 0.12, 0.12, 0.12, m.getMat('#ffe878', { emissive: '#ffc840', emissiveIntensity: 1.2 }), 0, 0.5, 0, false);
    g.position.set(lx, y, lz);
    const shown = () => Boolean(F.lily_q && !F.lily && !F.lily_done);
    saga.addProp(g, shown);
    saga.addSpot({ id: 'lily', x: lx, z: lz, radius: 1.5, label: () => 'Pick the Moonlily', shown, act: () => {
      F.lily = true;
      saga.gotItem('a Moonlily', [L('', 'Its petals glow softly, like a little moon.'), L('Pip', "Nell needs this. Let's get it back to Brackenford!")]);
    } });
  }
}

/* ---------------- Mirewatch Tower ---------------- */
export function setupChapterThree(saga: SagaSystem): void {
  const F = saga.F;
  const host = saga.host;
  for (const def of ROOMS) saga.addRoom({ def });
  const R = (id: string) => saga.rooms.get(id)!;
  setupFen(saga);

  // Old Wick
  const hut = R('wickhut');
  saga.addNpc({
    id: 'wick',
    name: 'Old Wick',
    look: LOOKS.wick,
    ...hut.tile(5, 3),
    yaw: Math.PI,
    shown: () => true,
    talk: () => {
      if (!F.wick_met)
        return {
          lines: [
            L('Old Wick', "Visitors! Wipe your boots. I'm Wick. I've watched this fen for forty years."),
            L('Old Wick', 'Mirewatch? Sank the night the great bell broke. Lights have danced around it ever since. Not friendly lights.'),
            L('Old Wick', "The water out there would freeze a fish. But the old Wardens drove grapple posts across the lake. A few still stand, if you've got a claw to catch them."),
            L('Old Wick', 'I was a Warden myself, before the King closed the Halls "to save the treasury". My friend Corwin went into that tower to guard something. He never came out.'),
            L('Old Wick', "Now, a favor. My lamp runs on glowcaps, the little shining mushrooms. Bring me five and I'll give you something precious."),
          ],
          after: () => {
            F.wick_met = true;
            F.wick_q = true;
            host.toast('Side quest: find 5 glowcaps for Old Wick', 3);
            host.save();
          },
        };
      if (!F.wick_done && Number(F.caps || 0) >= 5)
        return {
          lines: [
            L('Old Wick', 'Five glowcaps! My lamp will burn till spring.'),
            L('Old Wick', 'Here. I pulled this out of a pike forty years ago. Never knew what it was for. Maybe you will.'),
          ],
          after: () => {
            F.wick_done = true;
            saga.addHeartPiece();
          },
        };
      const tips = [];
      if (F.lily_q && !F.lily && !F.lily_done) tips.push(L('Old Wick', "A Moonlily? They grow on the islet in the pond north of here. There's an old post on it, if you've got the claw."));
      if (F.lantern && !F.vine_m) tips.push(L('Old Wick', "That lantern of yours would burn the gloomvines in the west. I always wondered what's behind them."));
      if (!F.lantern) tips.push(L('Old Wick', 'Gloomvines, the black ones, only fear fire. And the ghosts in the tower only fear light.'));
      tips.push(L('Old Wick', 'Sit on the lake shore and you can see a little islet east of the tower. Something sparkles on it.'));
      const tip = tips[Math.floor(Math.random() * tips.length)];
      if (!F.wick_done)
        return [L('Old Wick', `${Number(F.caps || 0)} glowcap${Number(F.caps || 0) === 1 ? '' : 's'} so far. Look near the water, behind bushes, in the corners nobody visits.`), tip];
      return [L('Old Wick', "My lamp hasn't burned this bright in years."), tip];
    },
  });

  /* ---- doors, keys and plates ---- */
  addDoorSlab(saga, R('mw1'), 'N', 'mw_l1', 'wood');
  addDoorSlab(saga, R('mw3'), 'S', 'mw_p3', 'bars');
  addDoorSlab(saga, R('mw6'), 'N', 'mw_bl', 'big');
  // gloomvines in the gallery's west door
  {
    const g6 = R('mw6');
    for (const t of g6.find('W')) {
      const v = vineMesh(saga, TILE, 3.2);
      v.rotation.y = Math.PI / 2;
      v.position.set(t.x + 0.3, 0, t.z);
      const col: SolidCollider = { id: `mw6_vine_${t.r}`, kind: 'box', x: t.x + 0.1, z: t.z, minY: -1, maxY: 6, halfX: 0.45, halfZ: TILE / 2, blocksCamera: false, climbable: false, active: true };
      saga.addProp(v, () => !F.mw_vine, [col]);
    }
    const t = g6.tile(1, 7);
    saga.addSpot({
      id: 'mw6_burn',
      x: t.x,
      z: t.z + 0.8,
      y: 0,
      radius: 2.2,
      label: () => (F.lantern ? 'Burn the gloomvines' : 'Black gloomvines'),
      shown: () => !F.mw_vine,
      act: () => {
        if (!F.lantern) {
          host.toast('They look like they would burn. If only we had a flame...', 2.2);
          return;
        }
        F.mw_vine = true;
        host.sfx('gate');
        host.particles(t.x, 1.4, t.z + 0.8, 0xff8a30, 26, 5);
        host.save();
      },
    });
  }

  /* ---- block puzzle (mw3) ---- */
  {
    const room = R('mw3');
    const m = host.mats;
    const plates = room.find('q');
    const plateMeshes = plates.map((p) => {
      const mesh = addVoxelBox(saga.group, TILE * 0.8, 0.08, TILE * 0.8, m.getMat('#d8a640', { metalness: 0.8, roughness: 0.3 }), p.x, 0.04, p.z, false, true);
      return mesh;
    });
    void plateMeshes;
    const startPos = room.find('k').map((t) => ({ c: t.c, r: t.r }));
    const blockMat = m.getMat('#5a6a62', { bump: 'stone', pattern: 'stone' });
    const runeMat = m.getMat('#7af0c8', { emissive: '#3ad8a0', emissiveIntensity: 1.0 });
    const blocks = startPos.map((s, i) => {
      const g = new THREE.Group();
      addVoxelBox(g, TILE * 0.92, 1.3, TILE * 0.92, blockMat, 0, 0.65, 0);
      addVoxelBox(g, 0.5, 0.5, 0.04, runeMat, 0, 0.75, TILE * 0.47, false);
      addVoxelBox(g, 0.5, 0.5, 0.04, runeMat, 0, 0.75, -TILE * 0.47, false);
      const t = room.tile(s.c, s.r);
      g.position.set(t.x, 0, t.z);
      const col: SolidCollider = { id: `mw3_block_${i}`, kind: 'box', x: t.x, z: t.z, minY: -1, maxY: 1.3, halfX: TILE * 0.46, halfZ: TILE * 0.46, blocksCamera: false, climbable: true, active: true };
      saga.addProp(g, () => true, [col]);
      return { c: s.c, r: s.r, g, col, anim: 0, fx: t.x, fz: t.z };
    });
    const solvedPos = () => plates.every((p) => blocks.some((b) => b.c === p.c && b.r === p.r));
    const place = (b: (typeof blocks)[number]) => {
      const t = room.tile(b.c, b.r);
      b.col.x = t.x;
      b.col.z = t.z;
    };
    const reset = () => {
      if (F.mw_p3) {
        plates.forEach((p, i) => {
          blocks[i].c = p.c;
          blocks[i].r = p.r;
        });
      } else
        blocks.forEach((b, i) => {
          b.c = startPos[i].c;
          b.r = startPos[i].r;
        });
      for (const b of blocks) {
        const t = room.tile(b.c, b.r);
        b.g.position.set(t.x, 0, t.z);
        b.anim = 0;
        place(b);
      }
    };
    reset();
    saga.onEnterRoom('mw3', reset);
    saga.onUpdate((dt) => {
      for (const b of blocks) {
        const t = room.tile(b.c, b.r);
        b.g.position.x += (t.x - b.g.position.x) * Math.min(1, dt * 12);
        b.g.position.z += (t.z - b.g.position.z) * Math.min(1, dt * 12);
      }
    });
    const free = (c: number, r: number) => {
      const ch = room.def.map[r]?.[c];
      if (!ch || ch === '#' || room.def.doors[ch]) return false;
      return !blocks.some((b) => b.c === c && b.r === r);
    };
    saga.addPrompt(() => {
      if (saga.currentRoom !== room || F.mw_p3) return null;
      const p = host.player();
      for (const b of blocks) {
        const t = room.tile(b.c, b.r);
        const dx = t.x - p.x;
        const dz = t.z - p.z;
        if (Math.hypot(dx, dz) > TILE * 1.05) continue;
        // push direction: the cardinal axis from Wren to the block, if she faces it
        const along = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
        const facing = Math.sin(p.yaw) * along[0] + Math.cos(p.yaw) * along[1];
        if (facing < 0.6) continue;
        const nc = b.c + along[0];
        const nr = b.r + along[1];
        if (!free(nc, nr)) continue;
        return {
          label: 'Push the block',
          act: () => {
            b.c = nc;
            b.r = nr;
            place(b);
            host.sfx('door');
            if (solvedPos() && !F.mw_p3) {
              F.mw_p3 = true;
              host.sfx('gate');
              host.toast('Click! Both plates sink, and the bars grind open.', 2.6);
              host.save();
            }
          },
        };
      }
      return null;
    });
  }

  /* ---- enemies ---- */
  roomEnemies(saga, 'mw1', (r) => [
    { kind: 'beetle', variant: 'knight', ...r.tile(10, 5), name: 'Hollowguard', hp: 60 },
    { kind: 'slime', variant: 'gloom', ...r.tile(5, 9), name: 'Mire Slime' },
    { kind: 'slime', variant: 'gloom', ...r.tile(14, 9), name: 'Mire Slime' },
  ]);
  roomEnemies(
    saga,
    'mw2',
    (r) => [
      { kind: 'slime', variant: 'rat', ...r.tile(4, 3), name: 'Bog Rat', hp: 24 },
      { kind: 'slime', variant: 'rat', ...r.tile(13, 3), name: 'Bog Rat', hp: 24 },
      { kind: 'slime', variant: 'rat', ...r.tile(5, 7), name: 'Bog Rat', hp: 24 },
      { kind: 'wisp', ...r.tile(9, 2), name: 'Mire Wisp', hp: 30 },
      { kind: 'wisp', ...r.tile(12, 7), name: 'Mire Wisp', hp: 30 },
    ],
    { clearFlag: 'mw_t2', onClear: () => host.toast('A chest appears!', 2) }
  );
  roomEnemies(saga, 'mw3', (r) => [{ kind: 'slime', variant: 'gloom', ...r.tile(4, 9), name: 'Mire Slime' }]);
  roomEnemies(saga, 'mw6', (r) => [
    { kind: 'beetle', variant: 'knight', ...r.tile(6, 10), name: 'Hollowguard', hp: 60 },
    { kind: 'beetle', variant: 'knight', ...r.tile(15, 10), name: 'Hollowguard', hp: 60 },
    { kind: 'wisp', ...r.tile(10, 2), name: 'Mire Wisp', hp: 30 },
  ]);

  // Armory: the Hollowguard Captain
  saga.onEnterRoom('mw4', () => {
    if (F.mw_t4 || saga.anyTagged('captain')) return;
    host.say([L('Pip', 'That one has a red plume. It must be their captain!'), L('Pip', "It's guarding something. Wait for it to lunge, then strike! Or try the Whirl.")], () => {
      const t = R('mw4').tile(10, 5);
      host.spawnEnemy({ kind: 'beetle', variant: 'captain', x: t.x, z: t.z, name: 'Hollowguard Captain', hp: 120, scale: 1.3, tag: 'captain', boss: true });
      F.mw_fight4 = true;
      host.sfx('boss');
    });
  });
  saga.onKill((e) => {
    if (e.tag !== 'captain' || F.mw_t4) return;
    F.mw_t4 = true;
    F.mw_fight4 = false;
    host.sfx('gate');
    host.toast('A chest appears!', 2);
    host.save();
  });

  /* ---- chests ---- */
  addChest(saga, R('mw2'), 8, 5, { flag: 'mw_c2', shown: () => Boolean(F.mw_t2), open: () => smallKey(saga, 'mw_keys', MW) });
  addChest(saga, R('mw3'), 17, 1, {
    flag: 'mw_c3',
    open: () => {
      host.inv().marks += 25;
      host.sfx('coin');
      saga.gotItem('25 marks');
    },
  });
  addChest(saga, R('mw4'), 8, 10, {
    flag: 'mw_c4',
    shown: () => Boolean(F.mw_t4),
    open: () => {
      F.lantern = true;
      saga.gotItem('the Ember Lantern', [
        L('', "A Warden's lamp whose flame never goes out."),
        L('Pip', 'Light! Now we can burn those black gloomvines, and light the old braziers.'),
        L('Pip', 'Wick said the ghosts in this tower only fear light. Hold on to it, Wren.'),
      ]);
    },
  });
  addChest(saga, R('mw5'), 9, 6, {
    flag: 'mw_c5',
    shown: () => Boolean(F.mw_br5),
    open: () => {
      F.mw_bk = true;
      saga.gotItem('the Mire Key', [
        L('', 'Green bronze, cold as pond water, with a bell for a handle.'),
        L('Pip', "The great lock in the gallery, across the chasm. Let's go!"),
      ]);
    },
  });

  // Brazier Hall: light all four in time
  roomEnemies(saga, 'mw5', (r) => (F.mw_br5 ? [] : [
    { kind: 'wisp', ...r.tile(5, 5), name: 'Mire Wisp', hp: 30 },
    { kind: 'wisp', ...r.tile(12, 5), name: 'Mire Wisp', hp: 30 },
  ]));
  const braz5 = addBraziers(saga, R('mw5'), {
    id: 'mw5',
    burn: 16,
    active: () => !F.mw_br5,
    keepLit: () => Boolean(F.mw_br5),
    onAllLit: () => {
      F.mw_br5 = true;
      host.sfx('win');
      host.toast('All four braziers blaze! A chest appears.', 2.6);
      host.save();
    },
  });
  saga.onEnterRoom('mw5', () => braz5.reset());

  /* ---- Pip in the tower ---- */
  saga.onEnterRoom('mw1', () => {
    if (F.mw_seen1) return;
    F.mw_seen1 = true;
    host.say([
      L('Pip', 'Water drips everywhere. This whole tower is sinking into the bog.'),
      L('Pip', 'Careful, Wren! That knight has a shield. Hit it after it lunges, or get behind it.'),
      L('Pip', 'Or hold your sword and let go for a Whirl. Captain Venn said that breaks any guard!'),
    ]);
  });
  saga.onEnterRoom('mw2', () => {
    if (F.mw_seen2) return;
    F.mw_seen2 = true;
    host.say([L('Pip', "It's pitch black in here! I'll glow as bright as I can.")]);
  });
  saga.onEnterRoom('mw3', () => {
    if (F.mw_seen3) return;
    F.mw_seen3 = true;
    host.say([
      L('Pip', 'Two golden plates in that nook, and stone blocks with glowing runes...'),
      L('Pip', "Walk up to a block and push it. If one gets stuck, leave the room and come back to reset them."),
    ]);
  });
  saga.onEnterRoom('mw5', () => {
    if (F.mw_br5 || F.mw_seen5) return;
    F.mw_seen5 = true;
    host.say([L('Pip', 'Four cold braziers... Light them all with the lantern, quickly, before they go out!')]);
  });
  saga.onEnterRoom('mw6', () => {
    if (F.mw_seen6) return;
    F.mw_seen6 = true;
    host.say([
      L('Pip', 'A great lock across the chasm, and those black vines are choking the west door.'),
      L('Pip', F.lantern ? 'Your lantern should make short work of them!' : "They look like they'd burn. If only we had a flame..."),
    ]);
  });

  /* ---- the Bogwraith ---- */
  const loft = R('mw7');
  let summoned = false;
  const braz7 = addBraziers(saga, loft, {
    id: 'mw7',
    burn: 12,
    active: () => Boolean(F.mw_fight),
    keepLit: () => Boolean(F.mw_done),
    onAllLit: () => {
      const w = host.enemiesTagged('wraith')[0];
      if (!w) return;
      host.stunEnemy(w, 6);
      host.toast('The light drags the Bogwraith into the open! Strike!', 2.4);
      host.particles(w.x, w.y + 1.4, w.z, 0xffe8a0, 24, 6);
    },
  });
  saga.onEnterRoom('mw7', () => {
    if (F.mw_done || saga.anyTagged('wraith')) return;
    braz7.reset();
    host.say(
      [
        L('Pip', "It's so dark... and so cold. Wren, something is in here with us."),
        L('???', 'Who... comes to ring... the bell?'),
        L('???', 'None shall take it. NONE.'),
      ],
      () => {
        const t = loft.tile(11, 5);
        host.spawnEnemy({ kind: 'wisp', variant: 'wraith', x: t.x, z: t.z, name: 'The Bogwraith', hp: 140, scale: 1.25, tag: 'wraith', armored: true, boss: true });
        F.mw_fight = true;
        summoned = false;
        host.sfx('boss');
        host.shake(0.6);
        host.toast('Light all four braziers to drag it into the open!', 3);
      }
    );
  });
  saga.onUpdate(() => {
    if (!F.mw_fight) return;
    const w = host.enemiesTagged('wraith')[0];
    if (!w) return;
    if (!summoned && w.hp <= w.maxHp / 2) {
      summoned = true;
      host.toast('The Bogwraith calls up wisps from the water!', 2.4);
      for (const s of [-1, 1]) host.spawnEnemy({ kind: 'wisp', x: w.x + s * 3, z: w.z, name: 'Mire Wisp', hp: 26, tag: 'wraith_adds' });
      braz7.reset();
    }
  });
  saga.onKill((e) => {
    if (e.tag !== 'wraith' || F.mw_done) return;
    F.mw_done = true;
    F.mw_fight = false;
    F.shard3 = true;
    F.mw_hc = true;
    host.removeEnemies('wraith_adds');
    host.save();
    window.setTimeout(() => {
      host.say(
        [
          L('Bogwraith', 'The light... I remember the light...'),
          L('Bogwraith', 'I was a Warden once. Corwin, they called me. I swore to guard the shard...'),
          L('Bogwraith', "The King's own men sealed the door behind me. They smiled while they did it. Then the dark made me forget."),
          L('Bogwraith', 'Ring the bell again, little Warden. Ring it...'),
        ],
        () => {
          host.sfx('win');
          host.inv().maxHp += 2;
          host.heal();
          host.say(
            [
              L('', 'You got the third Dawnbell Shard. The three pieces chime together, louder than ever.'),
              L('', 'You found a Heartstone! One more heart for Wren.'),
              L('Pip', "Listen! It's almost a tune now. Three down... but how many are out there?"),
              L('', 'The chime fills your head. For a moment you see a garden full of white roses, and a girl in a silver circlet humming this exact tune.'),
              L('Pip', 'Wren? You went pale. ...The garden by the palace in Hollowmere? You saw it too?'),
              L('Pip', 'But how could a Gallowmark bell know a song from home?'),
              L('Chancellor Morrow', 'Splendid work, little Warden. Truly.'),
              L('Pip', 'Morrow?! Where is that voice coming from?'),
              L('Chancellor Morrow', 'Keep gathering them for me. When the bell is whole, I will come to collect.'),
              L('Pip', "...He's gone. Wren, we need to tell Captain Venn everything."),
            ],
            () => {
              host.toast('Chapter Three complete: The Gloaming Fen. Report to Captain Venn.', 5);
              host.save();
            }
          );
        }
      );
    }, 900);
  });
}
