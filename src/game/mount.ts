// The Hearthstag: an original rideable mount (tools/blender/mount.py). Wild ones graze in the
// meadows; calm one by holding on while it bucks, and it becomes Wren's own (Bramble), who
// comes running when whistled for.
import * as THREE from 'three';
import { loadedModel } from './models';
import { WATER_Y, getTerrainHeight, getTerrainNormal } from './math';

const HIPS: Record<string, [number, number, number]> = {
  FL: [0.2, 1.08, 0.6],
  FR: [-0.2, 1.08, 0.6],
  BL: [0.21, 1.12, -0.64],
  BR: [-0.21, 1.12, -0.64],
};

/** Height of Wren's root (feet) above the stag's hooves when seated. */
export const SEAT_Y = 0.66;

export class Hearthstag {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private legs: Record<string, THREE.Group> = {};
  private tail = new THREE.Group();
  x: number;
  y: number;
  z: number;
  yaw = 0;
  speed = 0;
  vy = 0;
  tamed = false;
  ridden = false;
  /** Running to Wren after a whistle */
  coming = false;
  private phase = 0;
  private wanderT = 0;
  private wanderYaw = 0;
  private graze = 0;
  private bump = 0;
  private pitch = 0;
  /** How far the model is raised off its root to keep hooves out of rising ground */
  lift = 0;
  /** Body pitch from the slope (the rider leans with it) */
  get slopePitch(): number {
    return this.pitch;
  }
  homeX: number;
  homeZ: number;

  constructor(x: number, z: number) {
    this.x = this.homeX = x;
    this.z = this.homeZ = z;
    this.y = getTerrainHeight(x, z);
    this.root.name = 'hearthstag';
    this.root.add(this.body);
    this.build();
  }

  get ready(): boolean {
    return this.body.children.length > 0;
  }

  /** (Re)build from the Blender model once it has loaded. */
  build(): void {
    if (this.ready) return;
    const g = loadedModel('stag');
    if (!g) return;
    const prep = (src: THREE.Object3D): THREE.Object3D => {
      const c = src.clone(true);
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (!mat.vertexColors && m.geometry.getAttribute('color')) {
          m.material = mat.clone();
          (m.material as THREE.MeshStandardMaterial).vertexColors = true;
        }
      });
      return c;
    };
    const bodySrc = g.scene.getObjectByName('S_body');
    if (!bodySrc) return;
    this.body.add(prep(bodySrc));
    for (const [k, hip] of Object.entries(HIPS)) {
      const src = g.scene.getObjectByName('S_leg' + k);
      if (!src) continue;
      const pivot = new THREE.Group();
      pivot.position.set(hip[0], hip[1], hip[2]);
      const m = prep(src);
      m.position.set(-hip[0], -hip[1], -hip[2]);
      pivot.add(m);
      this.root.add(pivot);
      this.legs[k] = pivot;
    }
    const tailSrc = g.scene.getObjectByName('S_tail');
    if (tailSrc) {
      this.tail.position.set(0, 1.42, -0.92);
      const m = prep(tailSrc);
      m.position.set(0, -1.42, 0.92);
      this.tail.add(m);
      this.body.add(this.tail);
    }
  }

  /** Move with a wanted speed and turn; handles ground, slopes and water. Returns false if blocked. */
  drive(dt: number, wantSpeed: number, wantYaw: number | null, turnRate: number, solid: (x: number, z: number) => { x: number; z: number }): boolean {
    this.speed += (wantSpeed - this.speed) * Math.min(1, dt * (wantSpeed > this.speed ? 2.2 : 3.5));
    if (wantYaw !== null) {
      let d = wantYaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const maxTurn = turnRate * dt;
      this.yaw += Math.max(-maxTurn, Math.min(maxTurn, d));
    }
    const nx = this.x + Math.sin(this.yaw) * this.speed * dt;
    const nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    const h = getTerrainHeight(nx, nz);
    const n = getTerrainNormal(nx, nz);
    let ok = true;
    if (h < WATER_Y - 0.55 || (n.y < 0.62 && h > this.y + 0.2)) {
      ok = false;
      this.speed *= 0.3;
    } else {
      const r = solid(nx, nz);
      if (Math.hypot(r.x - nx, r.z - nz) > 0.02) this.speed *= 0.6;
      this.x = r.x;
      this.z = r.z;
    }
    // ground follow with a little jump physics
    const gy = Math.max(getTerrainHeight(this.x, this.z), WATER_Y - 0.55);
    this.vy -= 22 * dt;
    this.y += this.vy * dt;
    if (this.y <= gy) {
      this.y = gy;
      this.vy = 0;
    }
    return ok;
  }

  get grounded(): boolean {
    return this.y <= Math.max(getTerrainHeight(this.x, this.z), WATER_Y - 0.55) + 0.02;
  }

  jump(): void {
    if (this.grounded) this.vy = 7.2;
  }

  /** Wander and graze while nobody rides; run to (tx, tz) when coming. */
  idle(dt: number, tx: number, tz: number, solid: (x: number, z: number) => { x: number; z: number }): void {
    if (this.coming) {
      const d = Math.hypot(tx - this.x, tz - this.z);
      if (d < 3.2) {
        this.coming = false;
        this.drive(dt, 0, null, 3, solid);
      } else this.drive(dt, d > 12 ? 13 : 6, Math.atan2(tx - this.x, tz - this.z), 3.2, solid);
      return;
    }
    this.wanderT -= dt;
    if (this.wanderT <= 0) {
      this.wanderT = 4 + Math.random() * 6;
      const home = Math.hypot(this.homeX - this.x, this.homeZ - this.z);
      this.wanderYaw = home > 14 && !this.tamed ? Math.atan2(this.homeX - this.x, this.homeZ - this.z) : this.yaw + (Math.random() - 0.5) * 2.4;
      this.graze = Math.random() < 0.55 ? 1 : 0;
    }
    const walk = this.graze ? 0 : 1.6;
    this.drive(dt, walk, this.wanderYaw, 1.2, solid);
  }

  /** Bucking while being calmed. */
  buck(t: number): void {
    this.bump = Math.sin(t * 9) * 0.22;
    this.yaw += Math.sin(t * 3.1) * 0.03;
  }

  /** Pose the model: legs swing with the gait, head dips to graze. */
  animate(dt: number, time: number): void {
    const sp = this.speed;
    this.phase += dt * (2.2 + sp * 0.72);
    const amp = Math.min(0.75, sp * 0.085);
    const gallop = sp > 11;
    const s = Math.sin(this.phase);
    const c = Math.sin(this.phase + (gallop ? 0.6 : Math.PI));
    if (this.legs.FL) {
      this.legs.FL.rotation.x = s * amp;
      this.legs.BR.rotation.x = (gallop ? c : s) * amp;
      this.legs.FR.rotation.x = (gallop ? Math.sin(this.phase + 0.3) : -s) * amp;
      this.legs.BL.rotation.x = (gallop ? Math.sin(this.phase + 0.9) : -s) * amp;
    }
    const bob = Math.abs(Math.sin(this.phase)) * Math.min(0.12, sp * 0.008);
    const grazeDip = !this.ridden && this.speed < 0.3 && this.graze ? 0.32 + Math.sin(time * 1.3) * 0.05 : 0;
    this.body.position.y = bob;
    this.body.rotation.x = (gallop ? Math.sin(this.phase * 2) * 0.05 : 0) + grazeDip * 0.35 + this.bump;
    this.tail.rotation.x = 0.3 + Math.sin(time * 4) * 0.15 + sp * 0.03;
    this.bump *= 0.9;
    // follow the slope: pitch with the ground between fore and hind hooves, and lift so that no
    // hoof sinks where the ground rises to the side
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const hf = getTerrainHeight(this.x + fx * 0.62, this.z + fz * 0.62);
    const hb = getTerrainHeight(this.x - fx * 0.64, this.z - fz * 0.64);
    const hl = getTerrainHeight(this.x + fz * 0.21, this.z - fx * 0.21);
    const hr = getTerrainHeight(this.x - fz * 0.21, this.z + fx * 0.21);
    const onGround = this.grounded;
    const wantPitch = onGround ? Math.max(-0.45, Math.min(0.45, Math.atan2(hb - hf, 1.26))) : this.pitch * 0.9;
    this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 10);
    const wantLift = onGround ? Math.max(0, Math.min(0.3, Math.max(hl, hr, (hf + hb) / 2) - this.y)) : 0;
    this.lift += (wantLift - this.lift) * Math.min(1, dt * 10);
    this.root.position.set(this.x, this.y + this.lift, this.z);
    this.root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
