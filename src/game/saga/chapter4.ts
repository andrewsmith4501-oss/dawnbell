// Chapter Four: The Saltmarrow Coast. Port Gullhaven, the royal crates, Pell and Hobb,
// Gullrock Light, the Mariner's Charm, the Gull Key and Brinemaw, the Lamp Crab.
import * as THREE from 'three';
import { addVoxelBox } from '../voxelBuilder';
import { COAST, coastShoreX, designTerrainHeight as getTerrainHeight } from '../math';
import type { SolidCollider } from '../collision';
import { L, type SagaSystem } from './saga';
import { TILE, WALL_H, type RoomDef } from './rooms';
import { DG_SEA, addBlockPuzzle, addChest, addDoorSlab, roomEnemies, smallKey } from './dungeon';
import { LOOKS } from './people';
import { building, doorOf, sign } from './chapter1';

const PORT = {
  harbor: { x: 146, z: -15, rot: 0, w: 6, d: 5 },
  tavern: { x: 155, z: -16, rot: 0, w: 7, d: 5.6 },
  coralie: { x: 141.5, z: -4, rot: Math.PI / 2, w: 5, d: 4 },
  hobb: { x: 146, z: 2.5, rot: Math.PI, w: 5, d: 4 },
};
const GATE = { x: coastShoreX(COAST.lightZ) - 1.6, z: COAST.lightZ };
const LIGHT_DOOR = { x: COAST.lightX - 2.6, z: COAST.lightZ };
const GL = 'Gullrock Light';

const CRATE_LINES = [
  [L('', 'A crate stamped with a golden crown. ROYAL CARGO: OLD BELLS FOR THE ROYAL MUSEUM, HIGHCROWN.'), L('', 'Something inside clinks when you lean on it.')],
  [L('', 'ROYAL CARGO. OLD BELLS. Somebody has chalked a number on the lid: 31.')],
  [L('', 'A smaller crate: DELICATE INSTRUMENTS. HANDLE WITH CARE. By order of Chancellor Morrow.')],
  [L('', 'ROYAL CARGO. The seal on this one is broken. Inside, packed in straw, is a cracked church bell.')],
  [L('', 'ROYAL CARGO. TO THE CASTLE FORGE.'), L('Pip', 'The forge? I thought these were going to a museum.')],
];
const GL_CRATE = [L('', 'A crate stamped with a golden crown. OLD BELLS. TO HIGHCROWN.'), L('Pip', 'Hundreds of bells, all heading for the castle. Why does the King want them so badly?')];

const gl = (id: string, name: string, map: string[], doors: RoomDef['doors']): RoomDef => ({
  id,
  name,
  map,
  floor: DG_SEA.floor,
  wall: DG_SEA.wall,
  wallTop: DG_SEA.wallTop,
  fog: DG_SEA.fog,
  doors,
});

const ROOMS: Array<{ def: RoomDef; gateFlags?: Record<string, string> }> = [
  {
    def: {
      id: 'harbor',
      name: 'Harbor Office',
      floor: '#8a6a4a',
      wall: '#7a8a9a',
      map: ['############', '#.K......XX#', '#..........#', '#..RRRRRR..#', '#..........#', '#B.......T.#', '#####D######'],
      doors: { D: { to: 'world', label: 'Leave', ...doorOf(PORT.harbor) } },
    },
  },
  {
    def: {
      id: 'gulltav',
      name: 'The Salted Gull',
      floor: '#7a5a40',
      floor2: '#6a3a32',
      wall: '#8a6a58',
      map: ['################', '#BB.B........X.#', '#..............#', '#RRRRR....T....#', '#.........,,,..#', '#.........,T,..#', '#...T.....,,,..#', '#..............#', '#######D########'],
      doors: { D: { to: 'world', label: 'Leave', ...doorOf(PORT.tavern) } },
    },
  },
  {
    def: {
      id: 'hobbhouse',
      name: "The Keeper's Cottage",
      floor: '#8a6a4a',
      wall: '#8a9aa8',
      map: ['##########', '#T.....BX#', '#........#', '#..,,,...#', '#..,,,..T#', '#........#', '####D#####'],
      doors: { D: { to: 'world', label: 'Leave', ...doorOf(PORT.hobb) } },
    },
  },
  {
    def: gl(
      'gl1',
      'Gullrock Light',
      [
        '#########NN#########',
        '#########..#########',
        '#..................#',
        '#..X............B..#',
        '#..................#',
        'W..................E',
        'W..................E',
        '#..................#',
        '#..X,,,,....,,,,B..#',
        '#...,,,,....,,,,...#',
        '#..................#',
        '#########..#########',
        '#########DD#########',
      ],
      {
        D: { to: 'world', label: 'To the causeway', x: LIGHT_DOOR.x - 1.2, z: LIGHT_DOOR.z, yaw: -Math.PI / 2 },
        N: { to: 'gl4', door: 'S', label: 'Cistern', needs: 'gl_l1', keyPool: 'gl_keys', lockedText: 'A locked door. You need a small key.' },
        W: { to: 'gl2', door: 'E', label: 'Bell Store' },
        E: { to: 'gl3', door: 'W', label: "Keeper's Cells" },
      }
    ),
  },
  {
    def: gl(
      'gl2',
      'Gullrock: Bell Store',
      ['##################', '#................#', '#..XX..XX..XX....#', '#................#', '#................E', '#................E', '#........c.......#', '#..XX..XX..XX....#', '#................#', '##################'],
      { E: { to: 'gl1', door: 'W', label: 'Entry' } }
    ),
  },
  {
    def: gl(
      'gl3',
      "Gullrock: Keeper's Cells",
      [
        '####################',
        '#..........#.......#',
        '#..k.......#.......#',
        '#..........#.......#',
        '#.....k....#.......#',
        'W..........###GG####',
        'W..................#',
        '#.......k..........#',
        '#....q.....q.......#',
        '#..................#',
        '#..B............X..#',
        '####################',
      ],
      { W: { to: 'gl1', door: 'E', label: 'Entry' } }
    ),
    gateFlags: { '*': 'gl_p3' },
  },
  {
    def: gl(
      'gl4',
      'Gullrock: Cistern',
      [
        '#########NN#########',
        '#########..#########',
        '#..................E',
        '#..................E',
        '#wwwwwwwwwwwwwwwwww#',
        '#wwwwwwwwwwwwwwwwww#',
        '#wwwwwwwwwwwwwwwwww#',
        '#..................#',
        '#..I............I..#',
        '#..................#',
        '#.........c........#',
        '#..B............X..#',
        '#########..#########',
        '#########SS#########',
      ],
      {
        S: { to: 'gl1', door: 'N', label: 'Entry', blockedBy: 'gl_fight4', blockedText: 'The way out is sealed!' },
        N: {
          to: 'gl6',
          door: 'S',
          label: 'Lamp Room',
          needs: 'gl_bl',
          bigKey: 'gl_bk',
          bigKeyText: 'The Gull Key turns, and the lock lets out a sigh of sea air.',
          lockedText: 'A great lock shaped like a gull. You need its key.',
        },
        E: { to: 'gl5', door: 'W', label: 'Flooded Stair' },
      }
    ),
  },
  {
    def: gl(
      'gl5',
      'Gullrock: Flooded Stair',
      ['##################', '#wwwwwwwwwwwwwwww#', '#wwwwwwwwwwwwwwww#', '#wwww.......wwwww#', 'W..ww...c...wwwww#', 'W..ww.......wwwww#', '#wwwwwwwwwwwwwwww#', '#wwwwwwwwwwwwwwww#', '#wwwwwwwwwwwww...#', '#wwwwwwwwwwwww.c.#', '##################'],
      { W: { to: 'gl4', door: 'E', label: 'Cistern' } }
    ),
  },
  {
    def: gl(
      'gl6',
      'Gullrock: Lamp Room',
      [
        '######################',
        '#....................#',
        '#....................#',
        '#....I..........I....#',
        '#....................#',
        '#....................#',
        '#....................#',
        '#....................#',
        '#....................#',
        '#....I..........I....#',
        '#....................#',
        '##########..##########',
        '##########SS##########',
      ],
      { S: { to: 'gl4', door: 'N', label: 'Cistern', blockedBy: 'gl_fight', blockedText: 'The way out is sealed!' } }
    ),
  },
];

function spotLines(saga: SagaSystem, id: string, x: number, z: number, lines: ReturnType<typeof L>[], label = 'Look', y?: number): void {
  saga.addSpot({ id, x, z, y, radius: 1.9, label: () => label, shown: () => true, act: () => saga.host.say(lines) });
}

function setupCoast(saga: SagaSystem): void {
  const F = saga.F;
  const host = saga.host;
  const m = host.mats;

  building(saga, 'harbor', PORT.harbor, { roof: '#3e6a8a', wall: '#e8e0cc' });
  building(saga, 'tavern', PORT.tavern, {
    roof: '#8a3a3a',
    chimney: true,
    extra: (g) => {
      addVoxelBox(g, 0.12, 0.12, 1.2, m.getMat('#5a3820'), 1.8, 2.6, PORT.tavern.d / 2 + 0.6);
      addVoxelBox(g, 1.0, 0.6, 0.08, m.getMat('#e8e0d0', { pattern: 'wood' }), 1.8, 2.1, PORT.tavern.d / 2 + 1.1);
    },
  });
  building(saga, 'coralie', PORT.coralie, { roof: '#a8743c', wall: '#d8c8a0' });
  building(saga, 'hobb', PORT.hobb, { roof: '#4a6a8a', wall: '#e4dccb' });
  const enter = (id: string, b: (typeof PORT)['harbor'], room: string, name: string, needs?: () => boolean, locked?: string) => {
    const d = doorOf(b, 0.45);
    saga.addSpot({
      id,
      x: d.x,
      z: d.z,
      radius: 0.95,
      auto: true,
      label: () => name,
      shown: () => true,
      act: () => {
        if (needs && !needs()) {
          if (locked) host.toast(locked, 2.6);
          return;
        }
        saga.enterRoom(room, 'D');
      },
    });
  };
  enter('door_harbor', PORT.harbor, 'harbor', 'Harbor Office');
  enter('door_tavern', PORT.tavern, 'gulltav', 'The Salted Gull');
  enter('door_coralie', PORT.coralie, 'none', '', () => false, 'Locked. Coralie is out on the beach.');
  enter('door_hobb', PORT.hobb, 'hobbhouse', "The Keeper's Cottage", () => Boolean(F.hobb_free), 'Locked. A note on the door says: GONE TO THE LIGHT. BACK SOON. HOBB.');

  sign(saga, 'sign_coast', 132, -7, Math.PI / 2, 'Sign', ['SALTMARROW COAST. Port Gullhaven ahead. Beware of crabs, gulls and tax collectors.']);
  sign(saga, 'sign_gull', GATE.x - 2.6, GATE.z - 2, Math.PI / 2, 'Sign', ['GULLROCK LIGHT. Causeway closed by order of the crown.']);

  // The notice board with the Gazette
  {
    const x = 151.5;
    const z = -10.5;
    const y = getTerrainHeight(x, z);
    const g = new THREE.Group();
    addVoxelBox(g, 0.16, 2.0, 0.16, m.getMat('#5a3820'), -0.8, 1.0, 0);
    addVoxelBox(g, 0.16, 2.0, 0.16, m.getMat('#5a3820'), 0.8, 1.0, 0);
    addVoxelBox(g, 1.9, 1.1, 0.12, m.getMat('#8a6a42', { pattern: 'wood' }), 0, 1.4, 0);
    addVoxelBox(g, 0.6, 0.7, 0.02, m.getMat('#ece4d0'), -0.4, 1.45, 0.08, false);
    addVoxelBox(g, 0.5, 0.5, 0.02, m.getMat('#e0d4b8'), 0.45, 1.35, 0.08, false);
    g.position.set(x, y, z);
    saga.addProp(g);
    spotLines(
      saga,
      'gazette_coast',
      x,
      z + 0.6,
      [
        L('Gazette', 'THE GALLOWMARK GAZETTE, Summer 1903. His Majesty announces a Royal Bell Museum at Highcrown. Loyal citizens are thanked for their old bells.'),
        L('Notice', 'The Gullrock Light is closed for repairs. Its keeper has retired, with the thanks of the crown.'),
        L('', "Under the notice, in a child's crooked letters: HE DID NOT RETIRE."),
      ],
      'Read the notice board'
    );
  }

  // Royal crates
  {
    const cx = 157.5;
    const cz = -5.5;
    const y = getTerrainHeight(cx, cz);
    const wood = m.getMat('#9a6a3a', { bump: 'wood', pattern: 'wood' });
    const gold = m.getMat('#e8b84a', { metalness: 0.8, roughness: 0.3 });
    const spots: Array<[number, number, number]> = [
      [0, 0, 0],
      [1.3, 0, 0],
      [0, 1.4, 0],
      [1.3, 1.4, 0],
      [2.6, 1.4, 0],
    ];
    const cols: SolidCollider[] = [];
    spots.forEach(([dx, dz], i) => {
      const g = new THREE.Group();
      addVoxelBox(g, 1.2, 1.0, 1.2, wood, 0, 0.5, 0);
      addVoxelBox(g, 0.4, 0.4, 0.04, gold, 0, 0.6, 0.62, false);
      g.position.set(cx + dx, y, cz + dz);
      saga.addProp(g);
      cols.push({ id: `crate_${i}`, kind: 'box', x: cx + dx, z: cz + dz, minY: y - 1, maxY: y + 1, halfX: 0.6, halfZ: 0.6, blocksCamera: false, climbable: true, active: true });
      spotLines(saga, `crate_${i}`, cx + dx, cz + dz + (dz > 0 ? 1.1 : -1.1), CRATE_LINES[i], 'Read the crate');
    });
    saga.addProp(new THREE.Group(), () => true, cols);
  }

  // The causeway gate
  {
    const y = getTerrainHeight(GATE.x, GATE.z);
    const iron = m.getMat('#3e434c', { roughness: 0.45, metalness: 0.75 });
    const stone = m.getMat('#8a8478', { bump: 'stone' });
    const post = new THREE.Group();
    addVoxelBox(post, 0.8, 2.6, 0.8, stone, 0, 1.3, -1.9);
    addVoxelBox(post, 0.8, 2.6, 0.8, stone, 0, 1.3, 1.9);
    post.position.set(GATE.x, y, GATE.z);
    saga.addProp(post);
    const bars = new THREE.Group();
    for (let i = -3; i <= 3; i++) addVoxelBox(bars, 0.12, 2.2, 0.12, iron, 0, 1.1, i * 0.48);
    addVoxelBox(bars, 0.16, 0.16, 3.2, iron, 0, 2.0, 0);
    addVoxelBox(bars, 0.16, 0.16, 3.2, iron, 0, 0.5, 0);
    bars.position.set(GATE.x, y, GATE.z);
    const col: SolidCollider = { id: 'gl_gate', kind: 'box', x: GATE.x, z: GATE.z, minY: y - 3, maxY: y + 3, halfX: 0.3, halfZ: 1.6, blocksCamera: false, climbable: false, active: true };
    saga.addProp(bars, () => !F.gl_open, [col]);
  }

  // The lighthouse
  {
    const y = getTerrainHeight(COAST.lightX, COAST.lightZ);
    const g = new THREE.Group();
    const white = m.getMat('#ece6da', { bump: 'stone', pattern: 'stone' });
    const red = m.getMat('#b83a32', { roughness: 0.7 });
    const dark = m.getMat('#0a0c10', { roughness: 1 });
    for (let i = 0; i < 6; i++) addVoxelBox(g, 4.4 - i * 0.3, 2.2, 4.4 - i * 0.3, i % 2 ? red : white, 0, 1.1 + i * 2.2, 0);
    addVoxelBox(g, 3.4, 0.3, 3.4, m.getMat('#3a3e46', { metalness: 0.6 }), 0, 13.4, 0);
    const lampMat = m.getMat('#fff2c0', { emissive: '#ffd070', emissiveIntensity: 2.4 });
    const lampDark = m.getMat('#3a4048', { roughness: 0.3, metalness: 0.4 });
    const lamp = addVoxelBox(g, 2.0, 1.6, 2.0, lampDark, 0, 14.4, 0);
    addVoxelBox(g, 2.6, 0.8, 2.6, red, 0, 15.6, 0);
    addVoxelBox(g, 0.1, 2.0, 1.4, dark, -2.22, 1.0, 0, false);
    g.position.set(COAST.lightX, y - 0.2, COAST.lightZ);
    const col: SolidCollider = { id: 'gl_tower', kind: 'box', x: COAST.lightX, z: COAST.lightZ, minY: y - 2, maxY: y + 16, halfX: 2.2, halfZ: 2.2, blocksCamera: true, climbable: false, active: true };
    saga.addProp(g, () => true, [col]);
    saga.onUpdate(() => {
      lamp.material = F.gl_done ? lampMat : lampDark;
    });
    saga.addSpot({ id: 'door_gl', x: LIGHT_DOOR.x - 0.3, z: LIGHT_DOOR.z, radius: 0.95, auto: true, label: () => GL, shown: () => true, act: () => saga.enterRoom('gl1', 'D') });
  }

  // The long pier (planks over the terrain strip)
  {
    const sx = coastShoreX(COAST.pierZ) - 2;
    const len = COAST.pierEndX - sx;
    const g = new THREE.Group();
    const plank = m.getMat('#8a6a48', { bump: 'wood', pattern: 'wood' });
    const postM = m.getMat('#5a3820', { bump: 'wood' });
    addVoxelBox(g, len, 0.16, 2.6, plank, len / 2, 0.5, 0);
    for (let i = 0; i <= len; i += 3) for (const sd of [-1, 1]) addVoxelBox(g, 0.26, 3.2, 0.26, postM, i, -1.0, sd * 1.25);
    g.position.set(sx, 0, COAST.pierZ);
    saga.addProp(g);
  }

  // Sea glass and the islet's heart piece
  const glass: Array<[string, number, number]> = [
    ['glass1', coastShoreX(8) - 3, 8],
    ['glass2', coastShoreX(-24) - 2.5, -24],
    ['glass3', COAST.lightX + 1.5, COAST.lightZ + 4],
    ['glass4', coastShoreX(32) - 3, 32],
    ['glass5', coastShoreX(-36) - 3, -36],
  ];
  const glassMats = ['#5ad8a0', '#62b8f0', '#a8f0e0', '#5ad8a0', '#62b8f0'].map((c) => m.getMat(c, { emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
  glass.forEach(([flag, x, z], i) => {
    const y = getTerrainHeight(x, z);
    const g = new THREE.Group();
    addVoxelBox(g, 0.26, 0.12, 0.18, glassMats[i], 0, 0.1, 0, false).rotation.y = i;
    g.position.set(x, y, z);
    saga.addProp(g, () => !F[flag]);
    saga.addSpot({
      id: flag,
      x,
      z,
      radius: 1.6,
      label: () => 'Pick up the sea glass',
      shown: () => !F[flag],
      act: () => {
        F[flag] = true;
        F.glass = Number(F.glass || 0) + 1;
        host.sfx('item');
        host.particles(x, y + 0.3, z, 0x8ae8f0, 10, 3);
        host.toast(`Sea glass: ${F.glass} of 5${Number(F.glass) >= 5 ? '. Take it to Coralie!' : ''}`, 2.4);
        host.save();
      },
    });
  });
  {
    const x = COAST.isletX;
    const z = COAST.isletZ;
    const y = getTerrainHeight(x, z);
    const g = new THREE.Group();
    const heart = m.getMat('#ff6a80', { emissive: '#d83a5a', emissiveIntensity: 0.9 });
    addVoxelBox(g, 0.36, 0.3, 0.2, heart, 0, 0.7, 0, false);
    addVoxelBox(g, 0.18, 0.16, 0.2, heart, 0, 0.5, 0, false);
    addVoxelBox(g, 0.8, 0.6, 0.7, m.getMat('#7a7468', { bump: 'stone' }), 0.9, 0.3, -0.4);
    g.position.set(x, y, z);
    saga.addProp(g, () => true);
    saga.onUpdate((dt) => (g.children[0].rotation.y += dt * 1.6));
    saga.addSpot({ id: 'hp_c', x, z, radius: 1.5, label: () => 'Take the heart piece', shown: () => !F.hp_c, act: () => {
      F.hp_c = true;
      g.children[0].visible = false;
      g.children[1].visible = false;
      saga.addHeartPiece();
    } });
  }

  // Beach crabs (they come back when Wren is far away)
  const crabSpots = [
    [coastShoreX(-14) - 5, -14],
    [coastShoreX(6) - 4, 6],
    [coastShoreX(26) - 5, 26],
    [coastShoreX(-30) - 4, -30],
  ];
  saga.onUpdate(() => {
    const p = host.player();
    const near = Math.hypot(p.x - 160, p.z - -4) < 70;
    if (near && !saga.anyTagged('coast_crabs') && !F.crabs_out) {
      F.crabs_out = true;
      for (const [x, z] of crabSpots) host.spawnEnemy({ kind: 'beetle', variant: 'crab', x, z, name: 'Shore Crab', hp: 34, tag: 'coast_crabs' });
    }
    if (!near && F.crabs_out && Math.hypot(p.x - 160, p.z + 4) > 110) {
      host.removeEnemies('coast_crabs');
      F.crabs_out = false;
    }
  });

  // Pip on arrival
  saga.onUpdate(() => {
    if (F.coast_seen) return;
    const p = host.player();
    if (Math.hypot(p.x - COAST.townX, p.z - COAST.townZ) < 22) {
      F.coast_seen = true;
      host.say([
        L('Pip', 'The sea! Smell that salt!'),
        L('Pip', 'That must be Port Gullhaven. And look, a lighthouse out on the rocks.'),
        L('Pip', "...Why isn't it lit? It's nearly evening."),
      ]);
    }
  });

  /* ---- people outside ---- */
  saga.addNpc({
    id: 'coralie',
    name: 'Coralie',
    look: LOOKS.coralie,
    x: coastShoreX(-8) - 6,
    z: -10,
    yaw: Math.PI / 2,
    shown: () => true,
    talk: () => {
      const n = Math.min(5, Number(F.glass || 0));
      if (F.glass_done) return [L('Coralie', 'The tide brings everything back in the end, dearie. Everything.')];
      if (!F.glass_q)
        return {
          lines: [
            L('Coralie', "Sea glass, dearie. The tide brings it in, smooth as boiled sweets. I've collected it for sixty years."),
            L('Coralie', "My eyes aren't what they were. Find me five pieces along the beach, and I'll give you something special."),
          ],
          after: () => {
            F.glass_q = true;
            host.toast('Side quest: find 5 pieces of sea glass for Coralie', 2.8);
            host.save();
          },
        };
      if (n < 5) return [L('Coralie', `You've found ${n} of 5. Look along the sand, and out on the rocks by the light.`)];
      return {
        lines: [
          L('Coralie', "Oh, they're lovely. Green as a wave, blue as a gull's egg. Here, I've kept this tucked away for a hero."),
          L('Coralie', "Funny thing. Last spring the envoy's men paid every fisher a silver mark for each old bell we dragged up."),
          L('Coralie', 'One bell came up cracked, and the crack glowed blue. They took that one away in a terrible hurry.'),
          L('Pip', 'Glowed blue... like a shard! Wren, the King might already have one of his own.'),
        ],
        after: () => {
          F.glass_done = true;
          saga.addHeartPiece();
        },
      };
    },
  });
  saga.addNpc({
    id: 'holt',
    name: 'Private Holt',
    look: LOOKS.holt,
    x: 156.2,
    z: -7.6,
    yaw: Math.PI,
    shown: () => true,
    talk: () =>
      F.shard4
        ? [
            L('Private Holt', "Ten years a soldier. Lately the orders feel... wrong. Loading crying girls onto ships isn't what I signed up for."),
            L('Private Holt', "If you see Captain Venn, tell him Private Holt asked after him. He'll know what I mean."),
          ]
        : [L('Private Holt', 'Halt! Royal cargo. No touching, no peeking, no asking.'), L('Private Holt', '...Off the record? These museum bells go straight to the castle forge. Funny sort of museum.')],
  });
  saga.addNpc({
    id: 'pell',
    name: 'Pell',
    look: LOOKS.pell,
    x: GATE.x - 1.8,
    z: GATE.z + 2.2,
    yaw: Math.PI / 2,
    shown: () => !F.hobb_free,
    talk: () => {
      if (F.gl_open) return [L('Pell', "The gate's open. Please find my dad. He's tall, and he smells like lamp oil.")];
      return {
        lines: [
          L('Pell', 'Are you a real Warden? With a real sword?'),
          L('Pell', "My dad keeps the Gullrock Light. He hasn't come home since the night the green star fell."),
          L('Pell', "The soldiers say he retired. Dad would never leave the light. And now it's gone dark, and nobody's allowed on the causeway."),
          L('Pell', "I took his spare key off the hook. I'm too scared to go out there alone..."),
          L('Pell', 'Will you find him? Please?'),
          L('', 'Pell unlocks the causeway gate with a shaky hand.'),
        ],
        after: () => {
          F.gl_open = true;
          host.sfx('gate');
          host.particles(GATE.x, getTerrainHeight(GATE.x, GATE.z) + 1, GATE.z, 0xf0c65a, 14, 4);
          host.toast('New goal: cross the causeway to Gullrock Light', 3);
          host.save();
        },
      };
    },
  });

  /* ---- people inside ---- */
  const harbor = saga.rooms.get('harbor')!;
  saga.addNpc({
    id: 'brine',
    name: 'Harbormaster Brine',
    look: LOOKS.brine,
    ...harbor.tile(6, 2),
    yaw: 0,
    shown: () => true,
    talk: () =>
      F.shard4
        ? [L('Harbormaster Brine', 'The Gilded Swan sailed at dawn without even signing my book! Most irregular.'), L('Harbormaster Brine', "Still, the King knows best. ...Doesn't he?")]
        : [
            L('Harbormaster Brine', 'Harbormaster Brine, at your service! Port Gullhaven, finest little harbor in Gallowmark.'),
            L('Harbormaster Brine', "Those crates? Royal cargo, very important. Old bells for His Majesty's new Bell Museum. Isn't that a lovely idea?"),
            L('Harbormaster Brine', "Mind you, I've never known a museum to need three hundred bells. But the King knows best!"),
          ],
  });
  {
    const t = harbor.tile(2, 1);
    spotLines(
      saga,
      'ledger',
      t.x,
      t.z + 1.2,
      [
        L('Ledger', 'SHIPPING LEDGER. The Gilded Swan, royal charter. Cargo for Highcrown: 31 old bells, 2 crates marked INSTRUMENTS.'),
        L('Ledger', 'Night of the green star: 1 passenger. Name: left blank.'),
        L('', 'The entry is signed with a single letter: M.'),
      ],
      'Read the shipping ledger',
      0
    );
  }
  const tav = saga.rooms.get('gulltav')!;
  saga.addNpc({
    id: 'wenna',
    name: 'Wenna',
    look: LOOKS.wenna,
    ...tav.tile(3, 2),
    yaw: 0,
    shown: () => true,
    talk: () =>
      F.maddox
        ? [L('Wenna', "Old Maddox talked your ear off, did he? Don't repeat any of it outside. Soldiers drink here.")]
        : [
            L('Wenna', 'Welcome to the Salted Gull! Soldiers drink free, by order of the crown. Everyone else pays double, by order of me.'),
            L('Wenna', 'Old Maddox in the corner tells tall tales. Some of them are even true.'),
          ],
  });
  saga.addNpc({
    id: 'maddox',
    name: 'Old Maddox',
    look: LOOKS.maddox,
    ...tav.tile(12, 4),
    yaw: -Math.PI / 2,
    shown: () => true,
    talk: () => {
      if (F.maddox) return [L('Old Maddox', 'Gold as wheat, I tell you. Not black. I know what I saw.')];
      return {
        lines: [
          L('Old Maddox', 'Sit, sit. You have the look of someone who asks questions. Dangerous habit round here.'),
          L('Old Maddox', "Night of the green star, I was mending nets on the long pier. The King's own ship, the Gilded Swan, came in with no lamps lit."),
          L('Old Maddox', 'They carried a girl aboard. Wrapped in a sea-soaked cloak, with a silver circlet on her brow. And she was humming a little tune, sweet as a lullaby.'),
          L('Pip', 'Wren... a silver circlet. Like the girl in your dream.'),
          L('Old Maddox', "The soldiers said it was Princess Rosalind, home from a voyage. But I crewed the royal yacht when Rosalind was small. Her hair was black as a crow's wing."),
          L('Old Maddox', "This girl's hair was gold as wheat. I told Hobb the lamp keeper, and Hobb wrote it down. Now Hobb's gone."),
          L('Old Maddox', "You didn't hear any of this from me."),
        ],
        after: () => {
          F.maddox = true;
          host.save();
        },
      };
    },
  });
  saga.addNpc({
    id: 'fisher',
    name: 'Fisher',
    look: LOOKS.fisher,
    ...tav.tile(4, 7),
    yaw: Math.PI / 2,
    shown: () => true,
    talk: () =>
      F.shard4
        ? [L('Fisher', 'A ship with no lamps went out at dawn. Bad luck, sailing dark.')]
        : [L('Fisher', "Crabs are the size of cartwheels this year. Something's stirring them up out by the light.")],
  });
  const home = saga.rooms.get('hobbhouse')!;
  saga.addNpc({
    id: 'hobb_home',
    name: 'Hobb',
    look: LOOKS.hobb,
    ...home.tile(3, 3),
    yaw: 0,
    shown: () => Boolean(F.hobb_free),
    talk: () => {
      if (!F.hobb_reward)
        return {
          lines: [
            L('Hobb', "Home, and Pell safe. I owe you more than I can pay, Warden. But take this, for a start."),
            L('', 'Hobb gives you 30 marks and three meat pies.'),
            L('Hobb', "I've kept that light for twenty years. Before me, the Wardens kept it. The King closed their Hall, and the very next week his men came asking about my lamp."),
            L('Hobb', 'I never knew why. Now I think I do.'),
          ],
          after: () => {
            F.hobb_reward = true;
            host.inv().marks += 30;
            host.inv().meals += 3;
            host.sfx('coin');
            host.save();
          },
        };
      if (F.shard4)
        return [
          L('Hobb', "The lamp's lit again, with plain oil this time. The sea doesn't know the difference."),
          L('Hobb', 'Watch yourself in Highcrown, Warden. Whatever they fished out of my sea, they wanted it badly.'),
        ];
      return [L('Hobb', "Go careful up in the lamp room. That crab didn't like me one bit.")];
    },
  });
  saga.addNpc({
    id: 'pell_home',
    name: 'Pell',
    look: LOOKS.pell,
    ...home.tile(6, 2),
    yaw: 0,
    shown: () => Boolean(F.hobb_free),
    talk: () =>
      F.shard4
        ? [L('Pell', 'Dad says the lamp is lit again. You can see it from my window!')]
        : [L('Pell', 'You found him! You really, really found him!'), L('Pell', "When I grow up, I'm going to be a Warden too.")],
  });
}

export function setupChapterFour(saga: SagaSystem): void {
  const F = saga.F;
  const host = saga.host;
  for (const r of ROOMS) saga.addRoom(r);
  const R = (id: string) => saga.rooms.get(id)!;
  setupCoast(saga);

  addDoorSlab(saga, R('gl1'), 'N', 'gl_l1', 'wood');
  addDoorSlab(saga, R('gl4'), 'N', 'gl_bl', 'big');
  addBlockPuzzle(saga, R('gl3'), 'gl_p3', 'Click! The plates sink, and the cell bars grind open.');

  // crate lore inside
  for (const [rid, c, r, lines] of [
    ['gl1', 3, 3, GL_CRATE],
    ['gl1', 3, 8, GL_CRATE],
    ['gl2', 3, 2, GL_CRATE],
    ['gl2', 7, 2, [L('', 'This crate is open. It is full of little brass handbells, every one with its clapper pulled out.')]],
    ['gl2', 11, 7, [L('', 'DELICATE INSTRUMENTS. By order of Chancellor Morrow.'), L('', 'Inside there is nothing but a velvet cushion, with a hollow pressed into it the shape of a broken shard.')]],
  ] as Array<[string, number, number, ReturnType<typeof L>[]]>) {
    const t = R(rid).tile(c, r);
    spotLines(saga, `glcrate_${rid}_${c}_${r}`, t.x, t.z + (r > 5 ? -1.2 : 1.2), lines, 'Read the crate', 0);
  }

  /* ---- enemies ---- */
  roomEnemies(saga, 'gl1', (r) => [
    { kind: 'beetle', variant: 'crab', ...r.tile(5, 5), name: 'Shore Crab', hp: 34 },
    { kind: 'beetle', variant: 'crab', ...r.tile(14, 6), name: 'Shore Crab', hp: 34 },
    { kind: 'slime', variant: 'rat', ...r.tile(10, 3), name: 'Dock Rat', hp: 24 },
  ]);
  roomEnemies(
    saga,
    'gl2',
    (r) => [
      { kind: 'beetle', variant: 'crab', ...r.tile(5, 4), name: 'Shore Crab', hp: 34 },
      { kind: 'beetle', variant: 'crab', ...r.tile(12, 5), name: 'Shore Crab', hp: 34 },
      { kind: 'slime', variant: 'rat', ...r.tile(4, 8), name: 'Dock Rat', hp: 24 },
      { kind: 'slime', variant: 'rat', ...r.tile(13, 8), name: 'Dock Rat', hp: 24 },
    ],
    { clearFlag: 'gl_t2', onClear: () => host.toast('A chest appears!', 2) }
  );
  roomEnemies(saga, 'gl3', (r) => [
    { kind: 'beetle', variant: 'crab', ...r.tile(4, 9), name: 'Shore Crab', hp: 34 },
    { kind: 'beetle', variant: 'knight', ...r.tile(15, 8), name: 'Hollowguard', hp: 60 },
  ]);
  roomEnemies(saga, 'gl5', (r) => [
    { kind: 'beetle', variant: 'crab', ...r.tile(6, 3), name: 'Shore Crab', hp: 34 },
    { kind: 'beetle', variant: 'crab', ...r.tile(10, 5), name: 'Shore Crab', hp: 34 },
  ]);

  /* ---- Hobb in his cell ---- */
  const cells = R('gl3');
  saga.addNpc({
    id: 'hobb_cell',
    name: 'Hobb',
    look: LOOKS.hobb,
    ...cells.tile(15, 2),
    yaw: Math.PI,
    shown: () => !F.hobb_free,
    talk: () => {
      if (!F.gl_p3) return [L('Hobb', 'The bars! The golden plates on the floor work them. Push those blocks onto the plates!')];
      return {
        lines: [
          L('Hobb', 'A boy with a sword? And a... glowing bug?'),
          L('Pip', 'Sprite!'),
          L('Hobb', "Bless you both. I'm Hobb, keeper of the Gullrock Light. Did my Pell send you?"),
          L('Hobb', 'Weeks back, on the night the green star fell, I was up in the lamp room. I watched it come down in the sea past Gullrock.'),
          L('Hobb', 'And there was a royal boat already waiting under the cliffs, with no lamps lit. As if they knew exactly where it would fall.'),
          L('Hobb', 'They pulled something out of the water and rowed it to the Gilded Swan. I wrote it all in my logbook like a fool, and told old Maddox at the Salted Gull.'),
          L('Hobb', "Next morning the Chancellor's men took my log and locked me in here with their bells. Then that great crab moved into my lamp room and the light went out."),
          L('Hobb', 'The brutes hung the key to the cistern stair right outside my cell. Take it.'),
          L('Hobb', "And Warden? The first keepers said a relic sleeps in the cistern. A charm that lets a body swim like a seal. You'll need it to reach the lamp."),
          L('Hobb', "I'll find my own way home. Go!"),
        ],
        after: () => {
          F.hobb_free = true;
          smallKey(saga, 'gl_keys', GL);
        },
      };
    },
  });
  saga.onEnterRoom('gl1', () => {
    if (F.gl_seen1) return;
    F.gl_seen1 = true;
    host.say([
      L('Pip', 'Listen to the waves booming under the floor. The sea gets right inside this rock.'),
      L('Pip', 'And look at all these crates. Someone has been using the lighthouse as a storeroom.'),
      L('Pip', "Hobb has to be in here somewhere. Let's look around."),
    ]);
  });
  saga.onEnterRoom('gl3', () => {
    if (F.gl_seen3 || F.hobb_free) return;
    F.gl_seen3 = true;
    host.say([L('???', 'Hello? Is somebody out there? Please!'), L('Pip', 'That voice came from behind those bars! Maybe the golden plates open them.')]);
  });
  saga.onEnterRoom('gl5', () => {
    if (F.gl_seen5) return;
    F.gl_seen5 = true;
    host.say([L('Pip', 'The stair is completely flooded. Good thing you can swim now!'), L('Pip', "There's a chest on that little island.")]);
  });

  /* ---- the Captain of the Crown Guard ---- */
  saga.onEnterRoom('gl4', () => {
    if (F.gl_t4) {
      if (!F.charm) host.say([L('Pip', 'The chest! Whatever the first keepers left behind is in there.')]);
      return;
    }
    if (saga.anyTagged('royal')) return;
    host.say([L('Pip', 'A whole lake inside the lighthouse! And something big is guarding it.'), L('Pip', "That's no Hollowguard. It wears the King's colors.")], () => {
      const t = R('gl4').tile(10, 9);
      host.spawnEnemy({ kind: 'beetle', variant: 'royal', x: t.x, z: t.z, name: 'Captain of the Crown Guard', hp: 140, scale: 1.3, tag: 'royal', boss: true });
      F.gl_fight4 = true;
      host.sfx('boss');
    });
  });
  saga.onKill((e) => {
    if (e.tag !== 'royal' || F.gl_t4) return;
    F.gl_t4 = true;
    F.gl_fight4 = false;
    host.sfx('gate');
    host.toast('A chest appears!', 2);
    host.save();
  });

  /* ---- chests ---- */
  addChest(saga, R('gl2'), 9, 6, { flag: 'gl_c2', shown: () => Boolean(F.gl_t2), open: () => smallKey(saga, 'gl_keys', GL) });
  addChest(saga, R('gl4'), 10, 10, {
    flag: 'gl_c4',
    shown: () => Boolean(F.gl_t4),
    open: () => {
      F.charm = true;
      saga.gotItem("the Mariner's Charm", [
        L('', 'A shell on a cord, warm as summer sand. With it, deep water holds no fear.'),
        L('Pip', 'Now you can swim across that cistern! Let me guess where the key is... on the other side.'),
      ]);
    },
  });
  addChest(saga, R('gl5'), 8, 4, {
    flag: 'gl_c5',
    open: () => {
      F.gl_bk = true;
      saga.gotItem('the Gull Key', [L('', 'Silver, salt-crusted, shaped like a gull with its wings spread.'), L('Pip', 'The great lock in the cistern. To the lamp room!')]);
    },
  });
  addChest(saga, R('gl5'), 15, 9, {
    flag: 'gl_c5b',
    open: () => {
      host.inv().marks += 30;
      host.sfx('coin');
      saga.gotItem('30 marks');
    },
  });

  /* ---- Brinemaw, the Lamp Crab ---- */
  const lampRoom = R('gl6');
  {
    const m = host.mats;
    const c = lampRoom.tile(10, 6);
    const g = new THREE.Group();
    addVoxelBox(g, 2.4, 1.0, 2.4, m.getMat('#3a3e46', { metalness: 0.6, roughness: 0.4 }), 0.8, 0.5, 0.8);
    const lens = addVoxelBox(g, 1.6, 1.6, 1.6, m.getMat('#5a6068', { roughness: 0.2, metalness: 0.3 }), 0.8, 1.8, 0.8);
    const lit = m.getMat('#fff2c0', { emissive: '#ffd070', emissiveIntensity: 2.6 });
    const unlit = lens.material;
    g.position.set(c.x, 0, c.z);
    const col: SolidCollider = { id: 'gl6_lamp', kind: 'box', x: c.x + 0.8, z: c.z + 0.8, minY: -1, maxY: 2.6, halfX: 1.2, halfZ: 1.2, blocksCamera: false, climbable: false, active: true };
    saga.addProp(g, () => true, [col]);
    saga.onUpdate(() => (lens.material = F.gl_done ? lit : unlit));
    void WALL_H;
    void TILE;
  }
  saga.onEnterRoom('gl6', () => {
    if (F.gl_done || saga.anyTagged('brinemaw')) return;
    host.say(
      [
        L('Pip', 'The lamp room. The great lamp is dark...'),
        L('Pip', 'Wait. Something is curled around it. Something with claws.'),
        L('', 'The floor shakes. A crab as big as a cart heaves itself off the lamp, barnacles rattling.'),
        L('Pip', "Its shell is like armor! Make it charge into a pillar, then hit it while it's dazed!"),
      ],
      () => {
        const t = lampRoom.tile(11, 3);
        host.spawnEnemy({ kind: 'beetle', variant: 'crab', x: t.x, z: t.z, name: 'Brinemaw, the Lamp Crab', hp: 160, scale: 2.5, tag: 'brinemaw', armored: true, boss: true });
        F.gl_fight = true;
        host.sfx('boss');
        host.shake(0.6);
        host.toast('Brinemaw, the Lamp Crab!', 2.4);
      }
    );
  });
  const pillars = lampRoom.find('I');
  let pillarCd = 0;
  saga.onUpdate((dt) => {
    if (!F.gl_fight) return;
    pillarCd = Math.max(0, pillarCd - dt);
    const b = host.enemiesTagged('brinemaw')[0];
    if (!b || pillarCd > 0) return;
    if (b.state === 'attack' && pillars.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 2.6)) {
      pillarCd = 5;
      host.stunEnemy(b, 4);
      host.shake(0.5);
      host.particles(b.x, 1.4, b.z, 0xd8d0c0, 24, 6);
      host.toast('CRUNCH! Brinemaw is dazed. Strike now!', 2);
    }
  });
  saga.onKill((e) => {
    if (e.tag !== 'brinemaw' || F.gl_done) return;
    F.gl_done = true;
    F.gl_fight = false;
    F.shard4 = true;
    F.gl_hc = true;
    host.save();
    window.setTimeout(() => {
      host.sfx('win');
      host.inv().maxHp += 2;
      host.heal();
      host.say(
        [
          L('Pip', "It's scuttling off into the sea! And look what it was guarding..."),
          L('', 'You got the fourth Dawnbell Shard. It sat at the heart of the great lamp, and every night it shone out over the sea.'),
          L('', 'You found a Heartstone! One more heart for Wren.'),
          L('Pip', 'The first Wardens hid a shard inside a lighthouse! Right where every ship could see it, and nobody would guess.'),
          L('', 'The four shards chime together. You see the garden of white roses again. The girl in the silver circlet looks up, as if she can hear you.'),
          L('', 'Her hair is gold as wheat.'),
          L('Pip', 'Gold hair... Wren, Maddox said the girl they carried onto that ship had gold hair.'),
          L('Pip', "And the green star fell into the sea right here, the same night we fell through the forest pool. You don't think..."),
          L('Chancellor Morrow', 'Four shards. You do make this easy, little Warden.'),
          L('Chancellor Morrow', 'The Gilded Swan sails for Highcrown at dawn. Do enjoy the view.'),
          L('Pip', "Out there! A ship with no lamps, sliding out of the harbor. That has to be it."),
          L('Pip', "Wherever that ship is going, we're going too. But first, Captain Venn needs to hear about this."),
        ],
        () => {
          host.toast('Chapter Four complete: Saltmarrow Coast. Report to Captain Venn.', 5);
          host.save();
        }
      );
    }, 900);
  });
}
