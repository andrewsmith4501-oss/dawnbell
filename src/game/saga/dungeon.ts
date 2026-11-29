// Shared dungeon pieces: chests, locked doors, crystal switches, grapple posts, room enemies.
import * as THREE from 'three';
import { addVoxelBox, buildTreasureChest } from '../voxelBuilder';
import type { SolidCollider } from '../collision';
import { WATER_Y, designTerrainHeight as getTerrainHeight } from '../math';
import type { EnemyEntity } from '../enemies';
import { L, type SagaEnemySpec, type SagaSystem } from './saga';
import { TILE, WALL_H, type BuiltRoom } from './rooms';

/** Dungeon palettes */
export const DG_STONE = { floor: '#4c5262', wall: '#555b6c', wallTop: '#15131b', fog: '#0e1018' };
export const DG_MIRE = { floor: '#4c625a', wall: '#4f6e64', wallTop: '#0e1816', fog: '#0c1614' };
export const DG_SEA = { floor: '#6a6a72', wall: '#7a7e8a', wallTop: '#1a1e26', fog: '#101620' };

/** A treasure chest on tile (c, r). `flag` remembers it was opened. */
export function addChest(
  saga: SagaSystem,
  room: BuiltRoom,
  c: number,
  r: number,
  opts: { flag: string; shown?: () => boolean; yaw?: number; open: () => void }
): void {
  const F = saga.F;
  const { x, z } = room.tile(c, r);
  const chest = buildTreasureChest(saga.host.mats);
  chest.group.position.set(x, 0, z);
  chest.group.rotation.y = opts.yaw ?? 0;
  const col: SolidCollider = { id: `chest_${opts.flag}`, kind: 'box', x, z, minY: -1, maxY: 0.8, halfX: 0.62, halfZ: 0.44, blocksCamera: false, climbable: false, active: true };
  const shown = opts.shown ?? (() => true);
  saga.addProp(chest.group, shown, [col]);
  saga.onUpdate(() => {
    chest.lid.rotation.x = F[opts.flag] ? -1.9 : 0;
    chest.glow.visible = !F[opts.flag];
  });
  saga.addSpot({
    id: `chest_${opts.flag}`,
    x,
    z,
    y: 0,
    radius: 1.9,
    label: () => 'Open the chest',
    shown: () => shown() && !F[opts.flag],
    act: () => {
      F[opts.flag] = true;
      saga.host.sfx('item');
      saga.host.particles(x, 1.0, z, 0xffe478, 18, 5);
      opts.open();
    },
  });
}

/** Locked door slabs drawn over every tile of door `ch`, shown until `flag` is set. */
export function addDoorSlab(saga: SagaSystem, room: BuiltRoom, ch: string, flag: string, kind: 'wood' | 'bars' | 'big'): void {
  const m = saga.host.mats;
  const F = saga.F;
  const wood = m.getMat('#5a3820', { bump: 'wood', pattern: 'wood' });
  const iron = m.getMat('#3e434c', { roughness: 0.45, metalness: 0.75 });
  const gold = m.getMat('#e8b84a', { roughness: 0.3, metalness: 0.85 });
  for (const t of room.find(ch)) {
    const side = t.c === 0 ? -1 : t.c === room.w - 1 ? 1 : 0;
    const vert = side !== 0;
    const front = vert ? 0 : t.r === 0 ? -1 : 1;
    const g = new THREE.Group();
    const ox = vert ? side * TILE * 0.2 : 0;
    const oz = vert ? 0 : front * TILE * 0.2;
    if (kind === 'bars') {
      for (let i = -2; i <= 2; i++) addVoxelBox(g, 0.12, WALL_H, 0.12, iron, vert ? 0 : i * 0.3, WALL_H / 2, vert ? i * 0.3 : 0);
      addVoxelBox(g, vert ? 0.16 : TILE, 0.16, vert ? TILE : 0.16, iron, 0, WALL_H - 0.3, 0);
    } else {
      addVoxelBox(g, vert ? 0.3 : TILE, WALL_H, vert ? TILE : 0.3, kind === 'big' ? iron : wood, 0, WALL_H / 2, 0);
      addVoxelBox(g, vert ? 0.34 : TILE, 0.14, vert ? TILE : 0.34, iron, 0, 0.8, 0);
      addVoxelBox(g, vert ? 0.34 : TILE, 0.14, vert ? TILE : 0.34, iron, 0, 2.4, 0);
      addVoxelBox(g, 0.4, 0.5, 0.4, kind === 'big' ? gold : iron, 0, 1.5, 0, false);
      if (kind === 'big') addVoxelBox(g, 0.5, 0.5, 0.5, gold, 0, 2.2, 0, false);
    }
    g.position.set(t.x + ox, 0, t.z + oz);
    const col: SolidCollider = {
      id: `slab_${room.def.id}_${ch}_${t.c}_${t.r}`,
      kind: 'box',
      x: t.x + ox * 1.2,
      z: t.z + oz * 1.2,
      minY: -1,
      maxY: WALL_H + 4,
      halfX: vert ? TILE * 0.28 : TILE / 2,
      halfZ: vert ? TILE / 2 : TILE * 0.28,
      blocksCamera: false,
      climbable: false,
      active: true,
    };
    saga.addProp(g, () => !F[flag], [col]);
  }
}

/** A crystal switch: strike it (prompt) to set `flag`. */
export function addCrystal(saga: SagaSystem, room: BuiltRoom, c: number, r: number, flag: string, color = '#62c8ff', onHit?: () => void): void {
  const m = saga.host.mats;
  const F = saga.F;
  const { x, z } = room.tile(c, r);
  const g = new THREE.Group();
  addVoxelBox(g, 0.9, 0.4, 0.9, m.getMat('#3a3e48', { bump: 'stone' }), 0, 0.2, 0);
  const gemOff = m.getMat(color, { emissive: color, emissiveIntensity: 0.5, roughness: 0.15 });
  const gemOn = m.getMat('#ffe070', { emissive: '#ffb030', emissiveIntensity: 1.6, roughness: 0.15 });
  const gem = addVoxelBox(g, 0.5, 0.9, 0.5, gemOff, 0, 0.95, 0);
  gem.rotation.y = Math.PI / 4;
  g.position.set(x, 0, z);
  const col: SolidCollider = { id: `crystal_${flag}`, kind: 'box', x, z, minY: -1, maxY: 1.4, halfX: 0.45, halfZ: 0.45, blocksCamera: false, climbable: false, active: true };
  saga.addProp(g, () => true, [col]);
  let t = 0;
  saga.onUpdate((dt) => {
    t += dt;
    gem.material = F[flag] ? gemOn : gemOff;
    gem.rotation.y = Math.PI / 4 + t * 0.8;
    gem.position.y = 0.95 + Math.sin(t * 2) * 0.06;
  });
  saga.addSpot({
    id: `crystal_${flag}`,
    x,
    z,
    y: 0,
    radius: 2.0,
    label: () => 'Strike the crystal',
    shown: () => !F[flag],
    act: () => {
      F[flag] = true;
      saga.host.sfx('gate');
      saga.host.shake(0.25);
      saga.host.particles(x, 1.2, z, 0xffe070, 20, 6);
      saga.host.save();
      onHit?.();
    },
  });
}

/**
 * Enemies that appear each time Wren walks into a room. With `clearFlag`, they stay gone once
 * beaten, and `onClear` runs the first time.
 */
export function roomEnemies(
  saga: SagaSystem,
  roomId: string,
  specs: (room: BuiltRoom) => SagaEnemySpec[],
  opts: { clearFlag?: string; onClear?: () => void } = {}
): void {
  const F = saga.F;
  const tag = `room_${roomId}`;
  const room = saga.rooms.get(roomId)!;
  saga.onEnterRoom(roomId, () => {
    if (opts.clearFlag && F[opts.clearFlag]) return;
    saga.host.removeEnemies(tag);
    for (const s of specs(room)) saga.host.spawnEnemy({ ...s, tag });
  });
  if (opts.clearFlag) {
    saga.onKill((e: EnemyEntity) => {
      if (e.tag !== tag || F[opts.clearFlag!]) return;
      window.setTimeout(() => {
        if (F[opts.clearFlag!] || saga.host.anyEnemyAlive(tag)) return;
        F[opts.clearFlag!] = true;
        saga.host.save();
        opts.onClear?.();
      }, 500);
    });
  }
}

/** The Grapple Claw: pulls Wren to wooden posts, and stuns monsters (flipping beetles). */
export function setupGrapple(saga: SagaSystem): void {
  const F = saga.F;
  const host = saga.host;
  saga.addPrompt(() => {
    if (!F.hook) return null;
    const p = host.player();
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const room = saga.currentRoom;
    if (room) {
      let best: { x: number; z: number; c: number; r: number } | null = null;
      let bestDot = 0.86;
      for (const v of room.find('v')) {
        const d = Math.hypot(v.x - p.x, v.z - p.z);
        if (d < 2.4 || d > 15.5) continue;
        const dot = ((v.x - p.x) * fx + (v.z - p.z) * fz) / d;
        if (dot > bestDot) {
          bestDot = dot;
          best = v;
        }
      }
      if (best) {
        const post = best;
        return {
          label: 'Throw the Grapple Claw',
          act: () => {
            let land: { x: number; z: number } | null = null;
            let ld = Infinity;
            for (const [dc, dr] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]) {
              const t = room.tile(post.c + dc, post.r + dr);
              if (!room.isFloor(t.x, t.z) || room.isPit(t.x, t.z)) continue;
              const d = Math.hypot(t.x - p.x, t.z - p.z);
              if (d < ld) {
                ld = d;
                land = t;
              }
            }
            if (land) saga.startGrapple(land.x, land.z, post.x, post.z);
          },
        };
      }
    }
    // Posts out in the world (the Gloaming Fen)
    if (!room && saga.worldPosts.length) {
      let best: { x: number; z: number; y: number } | null = null;
      let bestDot = 0.86;
      for (const v of saga.worldPosts) {
        const d = Math.hypot(v.x - p.x, v.z - p.z);
        if (d < 2.4 || d > 15.5 || Math.abs(v.y - p.y) > 4) continue;
        const dot = ((v.x - p.x) * fx + (v.z - p.z) * fz) / d;
        if (dot > bestDot) {
          bestDot = dot;
          best = v;
        }
      }
      if (best) {
        const post = best;
        return {
          label: 'Throw the Grapple Claw',
          act: () => {
            const base = Math.atan2(p.x - post.x, p.z - post.z);
            for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, Math.PI]) {
              const lx = post.x + Math.sin(base + off) * 1.1;
              const lz = post.z + Math.cos(base + off) * 1.1;
              if (getTerrainHeight(lx, lz) > WATER_Y + 0.1) {
                saga.startGrapple(lx, lz, post.x, post.z);
                return;
              }
            }
          },
        };
      }
    }
    // Monsters in front
    let target: EnemyEntity | null = null;
    let bestDot = 0.88;
    for (const e of host.enemiesTagged('*')) {
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < 1.5 || d > 9) continue;
      if (e.state === 'stunned') continue;
      const dot = ((e.x - p.x) * fx + (e.z - p.z) * fz) / d;
      if (dot > bestDot) {
        bestDot = dot;
        target = e;
      }
    }
    if (target) {
      const e = target;
      return {
        label: 'Throw the Grapple Claw',
        act: () => {
          saga.flashChain(e.x, e.y + e.height * 0.5, e.z);
          host.stunEnemy(e, e.kind === 'beetle' ? 3.6 : 2.2);
          host.particles(e.x, e.y + e.height * 0.6, e.z, 0xffe070, 10, 4);
          if (e.armored) host.toast('Flipped! Strike now!', 1.4);
        },
      };
    }
    return null;
  });
}

/** The little line every dungeon uses for a small key. */
export function smallKey(saga: SagaSystem, pool: string, where: string): void {
  saga.F[pool] = Number(saga.F[pool] || 0) + 1;
  saga.gotItem('Small Key', [L('', `It opens one locked door in ${where}.`)]);
}

/** A Warden grapple post standing out in the open world. */
export function addWorldPost(saga: SagaSystem, x: number, z: number): void {
  const m = saga.host.mats;
  const y = getTerrainHeight(x, z);
  const g = new THREE.Group();
  addVoxelBox(g, 0.42, 2.4, 0.42, m.getMat('#5a3820', { bump: 'wood', pattern: 'wood' }), 0, 0.9, 0);
  addVoxelBox(g, 0.5, 0.12, 0.5, m.getMat('#3e434c', { roughness: 0.45, metalness: 0.75 }), 0, 1.9, 0);
  addVoxelBox(g, 0.36, 0.36, 0.08, m.getMat('#d8a640', { metalness: 0.8, roughness: 0.3, emissive: '#5a3a00', emissiveIntensity: 0.4 }), 0, 2.1, 0.22);
  g.position.set(x, y - 0.3, z);
  const col: SolidCollider = { id: `wpost_${x}_${z}`, kind: 'box', x, z, minY: y - 2, maxY: y + 2.1, halfX: 0.24, halfZ: 0.24, blocksCamera: false, climbable: false, active: true };
  saga.addProp(g, () => true, [col]);
  saga.worldPosts.push({ x, z, y });
}

/** Rune blocks ('k') to push onto golden plates ('q'). Solving sets `flag`. */
export function addBlockPuzzle(saga: SagaSystem, room: BuiltRoom, flag: string, text: string): void {
  const F = saga.F;
  const host = saga.host;

    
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
      const col: SolidCollider = { id: `${room.def.id}_block_${i}`, kind: 'box', x: t.x, z: t.z, minY: -1, maxY: 1.3, halfX: TILE * 0.46, halfZ: TILE * 0.46, blocksCamera: false, climbable: true, active: true };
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
      if (F[flag]) {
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
    saga.onEnterRoom(room.def.id, reset);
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
      if (saga.currentRoom !== room || F[flag]) return null;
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
            if (solvedPos() && !F[flag]) {
              F[flag] = true;
              host.sfx('gate');
              host.toast(text, 2.6);
              host.save();
            }
          },
        };
      }
      return null;
    });
  }
