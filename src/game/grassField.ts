// A thick, wind-swept carpet of grass blades right around the player. It is built in small
// tiles that are cached, so walking only grows the new tiles at the leading edge. Blades shrink
// into the ground towards the edge of the field so there is no hard line, and rolling gusts
// sweep across them in one direction like wind over a meadow.
import * as THREE from 'three';
import { WATER_Y, getTerrainHeight, hash2, sampleWorldPoint, type BiomeId, type WorldPoint } from './math';

const TILE = 8;
const BLADES = 5;

export interface GrassFieldSettings {
  /** Metres around the player (0 turns the field off) */
  radius: number;
  /** Metres between clumps */
  spacing: number;
}

export const GRASS_FIELD_TIERS: Record<'low' | 'medium' | 'high', GrassFieldSettings> = {
  low: { radius: 0, spacing: 1 },
  medium: { radius: 22, spacing: 0.85 },
  high: { radius: 34, spacing: 0.7 },
};

const BIOME_GREEN: Partial<Record<BiomeId, [string, string, number]>> = {
  // [base, bright, how full]
  meadow: ['#4f9e34', '#7cc44a', 1],
  village: ['#4f9a36', '#78bc48', 0.75],
  highland: ['#5c9a3a', '#93be56', 0.95],
  lake: ['#4a9238', '#70b44a', 0.6],
  shore: ['#7c9e48', '#a8c068', 0.45],
  swamp: ['#5a7a3c', '#7c9a4c', 0.8],
  wilds: ['#4c5a3c', '#66704a', 0.35],
};

function bladeClump(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + rnd() * 0.9;
    const r = 0.06 + rnd() * 0.2;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const h = 0.36 + rnd() * 0.28;
    const w = 0.045 + rnd() * 0.02;
    const face = rnd() * Math.PI;
    const fx = Math.cos(face);
    const fz = Math.sin(face);
    const lean = 0.1 + rnd() * 0.18;
    const lx = Math.cos(a) * lean;
    const lz = Math.sin(a) * lean;
    const base = pos.length / 3;
    // Two widths up the blade then a point
    const rows: Array<[number, number]> = [
      [0, 1],
      [0.55, 0.72],
      [1, 0],
    ];
    for (const [t, wk] of rows) {
      const y = t * h;
      const ox = bx + lx * t * t * h;
      const oz = bz + lz * t * t * h;
      const shade = 0.42 + 0.58 * t;
      if (wk > 0) {
        pos.push(ox - fx * w * wk, y, oz - fz * w * wk, ox + fx * w * wk, y, oz + fz * w * wk);
        col.push(shade, shade, shade, shade, shade, shade);
        nrm.push(0, 1, 0, 0, 1, 0);
      } else {
        pos.push(ox, y, oz);
        col.push(1.08, 1.08, 1.0);
        nrm.push(0, 1, 0);
      }
    }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

interface Tile {
  m: Float32Array;
  c: Float32Array;
  n: number;
}

const _wp: WorldPoint = { h: 0, biome: 'meadow', road: 0, forest: 0, kind: 'meadow', region: 0, dx: 0, dz: 0 };
const _o = new THREE.Object3D();
const _c = new THREE.Color();
const _c2 = new THREE.Color();

export class GrassField {
  readonly mesh: THREE.InstancedMesh;
  private tiles = new Map<string, Tile>();
  private shown = '';
  private pending = true;
  private uR = { value: 30 };
  /** Wren and the stag part the grass as they walk (xyz + on/off) */
  private uPushA = { value: new THREE.Vector4(0, -999, 0, 0) };
  private uPushB = { value: new THREE.Vector4(0, -999, 0, 0) };

  /** Where Wren (a) and the stag (b) stand, so the blades bend away instead of hiding their legs. */
  setPushers(ax: number, ay: number, az: number, b: { x: number; y: number; z: number } | null): void {
    this.uPushA.value.set(ax, ay, az, 1);
    if (b) this.uPushB.value.set(b.x, b.y, b.z, 1.6);
    else this.uPushB.value.set(0, -999, 0, 0);
  }

  constructor(
    private settings: GrassFieldSettings,
    uTime: { value: number },
    private excluded: (x: number, z: number, pad: number) => boolean,
  ) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.uniforms.uR = this.uR;
      shader.uniforms.uPushA = this.uPushA;
      shader.uniforms.uPushB = this.uPushB;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uR;\nuniform vec4 uPushA;\nuniform vec4 uPushB;\nfloat grassPush( vec4 P, vec3 gp, out vec2 dir ) {\n  vec2 off = gp.xz - P.xz;\n  float d = length( off );\n  dir = off / max( d, 0.001 );\n  return P.w > 0.0 ? ( 1.0 - smoothstep( 0.2 * P.w, 0.95 * P.w, d ) ) * step( abs( gp.y - P.y ), 1.8 ) : 0.0;\n}')
        .replace(
          '#include <project_vertex>',
          `vec4 mvPosition = vec4( transformed, 1.0 );
           #ifdef USE_INSTANCING
             vec3 gp = instanceMatrix[3].xyz;
             float tip = clamp( position.y / 0.62, 0.0, 1.0 );
             float d = distance( gp.xz, cameraPosition.xz );
             float grow = smoothstep( uR, uR * 0.72, d );
             mvPosition.xyz *= vec3( 0.5 + 0.5 * grow, grow, 0.5 + 0.5 * grow );
             mvPosition = instanceMatrix * mvPosition;
             vec2 wind = normalize( vec2( 0.86, 0.5 ) );
             float wave = sin( dot( gp.xz, wind ) * 0.16 - uTime * 1.8 ) * 0.5 + 0.5;
             float gust = wave * wave * ( 0.6 + 0.4 * sin( dot( gp.xz, vec2( -0.03, 0.05 ) ) + uTime * 0.37 ) );
             float bend = ( 0.05 + 0.24 * gust ) * tip * tip;
             mvPosition.xz += wind * bend + vec2( sin( uTime * 3.7 + gp.x * 2.1 ), cos( uTime * 3.1 + gp.z * 1.7 ) ) * 0.02 * tip;
             mvPosition.y -= bend * 0.35;
             // part around feet and hooves: lean the blades out and press them down
             vec2 dA; vec2 dB;
             float pA = grassPush( uPushA, gp, dA );
             float pB = grassPush( uPushB, gp, dB );
             float hy = mvPosition.y - gp.y;
             mvPosition.y = gp.y + hy * ( 1.0 - 0.7 * max( pA, pB ) );
             mvPosition.xz += ( dA * pA + dB * pB ) * 0.42 * tip;
           #endif
           mvPosition = modelViewMatrix * mvPosition;
           gl_Position = projectionMatrix * mvPosition;`,
        );
    };
    mat.customProgramCacheKey = () => 'dawnbell-grass-field';
    this.mesh = new THREE.InstancedMesh(bladeClump(), mat, this.capacity());
    this.mesh.count = 0;
    this.mesh.name = 'grass-field';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, _c.set('#ffffff'));
    this.mesh.visible = settings.radius > 0;
  }

  private capacity(): number {
    const r = this.settings.radius + TILE;
    return Math.max(1, Math.ceil((Math.PI * r * r) / (this.settings.spacing * this.settings.spacing)));
  }

  private grow(tx: number, tz: number): Tile {
    const sp = this.settings.spacing;
    const n = Math.floor(TILE / sp);
    const m: number[] = [];
    const c: number[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const hx = tx * 97 + i;
        const hz = tz * 89 + j;
        const x = tx * TILE + (i + hash2(hx, hz * 3 + 1)) * sp;
        const z = tz * TILE + (j + hash2(hx * 5 + 2, hz)) * sp;
        const p = sampleWorldPoint(x, z, _wp);
        const g = BIOME_GREEN[p.biome];
        if (!g) continue;
        if (p.h < WATER_Y + 0.35 || p.road > 0.08) continue;
        if (hash2(hx * 7 + 3, hz * 11 + 5) > g[2] * (1 - p.road * 6) * (1 - p.region * 0.45)) continue;
        if (this.excluded(x, z, 0.6)) continue;
        const y = getTerrainHeight(x, z);
        const s = 0.7 + hash2(hx * 3, hz * 13) * 0.6;
        _o.position.set(x, y - 0.02, z);
        _o.rotation.set(0, hash2(hx * 13, hz * 7) * Math.PI * 2, 0);
        _o.scale.set(s, s * (0.85 + hash2(hx, hz * 17) * 0.4), s);
        _o.updateMatrix();
        for (let k = 0; k < 16; k++) m.push(_o.matrix.elements[k]);
        _c.set(g[0]).lerp(_c2.set(g[1]), hash2(hx * 19, hz * 23) * 0.8 + 0.1);
        c.push(_c.r, _c.g, _c.b);
      }
    return { m: new Float32Array(m), c: new Float32Array(c), n: c.length / 3 };
  }

  /** Grow tiles around the player and show the ones inside the field. */
  update(px: number, pz: number, budgetMs: number): void {
    const R = this.settings.radius;
    if (R <= 0) return;
    const ptx = Math.floor(px / TILE);
    const ptz = Math.floor(pz / TILE);
    const sig = ptx + ',' + ptz;
    if (sig === this.shown && !this.pending) return;
    const cr = Math.ceil(R / TILE);
    const want: Array<{ k: string; tx: number; tz: number; d: number }> = [];
    for (let tz = ptz - cr; tz <= ptz + cr; tz++)
      for (let tx = ptx - cr; tx <= ptx + cr; tx++) {
        const d = Math.hypot((tx + 0.5) * TILE - px, (tz + 0.5) * TILE - pz);
        if (d > R + TILE * 0.71) continue;
        want.push({ k: tx + ',' + tz, tx, tz, d });
      }
    want.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    let pending = false;
    for (const w of want) {
      if (this.tiles.has(w.k)) continue;
      if (performance.now() - t0 > budgetMs) {
        pending = true;
        break;
      }
      this.tiles.set(w.k, this.grow(w.tx, w.tz));
    }
    const keep = new Set(want.map((w) => w.k));
    for (const k of this.tiles.keys()) if (!keep.has(k)) this.tiles.delete(k);
    const im = this.mesh;
    const cap = im.instanceMatrix.count;
    let count = 0;
    for (const w of want) {
      const t = this.tiles.get(w.k);
      if (!t || !t.n) continue;
      const n = Math.min(t.n, cap - count);
      if (n <= 0) break;
      (im.instanceMatrix.array as Float32Array).set(n === t.n ? t.m : t.m.subarray(0, n * 16), count * 16);
      (im.instanceColor!.array as Float32Array).set(n === t.n ? t.c : t.c.subarray(0, n * 3), count * 3);
      count += n;
    }
    im.count = count;
    im.instanceMatrix.clearUpdateRanges();
    im.instanceMatrix.addUpdateRange(0, count * 16);
    im.instanceMatrix.needsUpdate = true;
    im.instanceColor!.clearUpdateRanges();
    im.instanceColor!.addUpdateRange(0, count * 3);
    im.instanceColor!.needsUpdate = true;
    this.uR.value = R;
    this.shown = sig;
    this.pending = pending;
  }

  /** Throw away cached tiles (an exclusion was added, or the quality changed). */
  reset(settings?: GrassFieldSettings): void {
    this.tiles.clear();
    this.pending = true;
    this.shown = '';
    if (settings) {
      const grow = this.capacity() < (() => { const r = settings.radius + TILE; return Math.ceil((Math.PI * r * r) / (settings.spacing * settings.spacing)); })();
      this.settings = settings;
      this.mesh.visible = settings.radius > 0;
      if (grow) {
        const old = this.mesh;
        const fresh = new THREE.InstancedMesh(old.geometry, old.material, this.capacity());
        fresh.name = old.name;
        fresh.frustumCulled = false;
        fresh.receiveShadow = true;
        fresh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        fresh.setColorAt(0, _c.set('#ffffff'));
        fresh.count = 0;
        old.parent?.add(fresh);
        old.removeFromParent();
        (this as { mesh: THREE.InstancedMesh }).mesh = fresh;
      }
    }
  }
}
