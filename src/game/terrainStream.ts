// Streams the ground of the wide world in chunks around the player.
//
// Near the player the land is built from detailed 64 m chunks; further out it is built from
// coarse 256 m tiles. Each piece has a skirt hanging below its edges so different levels of
// detail never show gaps. Pieces are built a few per frame inside a small time budget.
import * as THREE from 'three';
import { WATER_Y, clamp, fbm2, valueNoise2, sampleWorldPoint, setGroundGrid, type WorldPoint, type BiomeId } from './math';
import type { MaterialLibrary } from './voxelBuilder';

export const TILE = 256;
export const CHUNK = 64;
const PER_TILE = TILE / CHUNK;

export interface StreamSettings {
  /** Grid cells along a near chunk's edge */
  nearSegs: number;
  /** How far coarse tiles reach (metres) */
  farRadius: number;
}

export const STREAM_TIERS: Record<'low' | 'medium' | 'high', StreamSettings> = {
  // Every tier uses the same near grid: things standing on the ground (Wren, props, chests) are
  // placed on the triangles as drawn, so a coarser grid on Fast would leave them floating or buried
  low: { nearSegs: 26, farRadius: 760 },
  medium: { nearSegs: 26, farRadius: 1000 },
  high: { nearSegs: 26, farRadius: 1350 },
};

const cGrassA = new THREE.Color('#429232');
const cGrassB = new THREE.Color('#53a83e');
const cClover = new THREE.Color('#6ac04c');
const cForestA = new THREE.Color('#2f7a2c');
const cForestB = new THREE.Color('#3a8634');
const cRoad = new THREE.Color('#c89a5e');
const cRoadD = new THREE.Color('#ab7d46');
const cSand = new THREE.Color('#dec488');
const cDesertA = new THREE.Color('#e6c478');
const cDesertB = new THREE.Color('#d6ae62');
const cSwampA = new THREE.Color('#3b5f42');
const cSwampB = new THREE.Color('#4b6b46');
const cWildsA = new THREE.Color('#3c3944');
const cWildsB = new THREE.Color('#4d4248');
const cWildsLava = new THREE.Color('#9c4428');
const cCliff = new THREE.Color('#686e7b');
const cCliffMoss = new THREE.Color('#4c7a3c');
const cCanyon = new THREE.Color('#aa764c');
const cCanyonStone = new THREE.Color('#766056');
const cCanyonBand = new THREE.Color('#c48a58');
const cLakeBed = new THREE.Color('#22506d');
const cSeaBed = new THREE.Color('#1a4060');
const cPeakStone = new THREE.Color('#666d7a');
const cSnow = new THREE.Color('#eaf2fa');
const cHighland = new THREE.Color('#5c9a46');
const cPlains = new THREE.Color('#79ac48');

const _col = new THREE.Color();
const _wp: WorldPoint = { h: 0, biome: 'meadow', road: 0, forest: 0, kind: 'meadow', region: 0, dx: 0, dz: 0 };

const _chA = new THREE.Color();

/** Colour of the ground at one vertex (same palette as the original hand-built valley). */
function groundColor(x: number, z: number, p: WorldPoint, slope: number, out: THREE.Color): THREE.Color {
  const h = p.h;
  const biome: BiomeId = p.biome;
  // Soft, organic patches instead of the old 2 m checkerboard
  const nz = fbm2(x * 0.06 + 3.1, z * 0.06 - 5.7);
  const tm = clamp((nz - 0.35) * 3.3, 0, 1);
  const ch = (a: THREE.Color, b: THREE.Color) => _chA.copy(a).lerp(b, tm);
  const jitter = (valueNoise2(x * 0.31, z * 0.31) - 0.5) * 0.06;
  if (h < WATER_Y - 0.25) {
    out.copy(h < -6 ? cSeaBed : cLakeBed);
  } else if (biome === 'desert') {
    out.copy(ch(cDesertA, cDesertB));
  } else if (biome === 'wilds') {
    let wMix = 0.85;
    if (!Number.isNaN(p.dx)) wMix = clamp(1 - (Math.hypot((p.dx - 32) * 0.85, (p.dz + 152) * 0.95) - 34) / 22, 0.28, 1);
    out.copy(cPeakStone).lerp(ch(cWildsA, cWildsB), wMix);
    if (wMix > 0.45) out.lerp(cWildsLava, 0.45 * wMix * clamp((valueNoise2(x * 0.22, z * 0.22) - 0.78) * 6, 0, 1));
  } else if (biome === 'snow') {
    out.copy(cPeakStone).lerp(cSnow, clamp((h - 11) / 9, 0.32, 1));
  } else if (biome === 'swamp') {
    out.copy(ch(cSwampA, cSwampB));
  } else if (h < WATER_Y + 0.72) {
    out.copy(cSand);
  } else if (biome === 'peak' || h > 46) {
    out.copy(cPeakStone).lerp(cSnow, clamp((h - 48) / 22, 0, 0.9));
  } else if (biome === 'canyon') {
    out.copy(ch(cCanyon, cCanyonStone));
    if (Number.isNaN(p.dx) && Math.abs((h % 6) - 3) < 0.7) out.lerp(cCanyonBand, 0.5);
  } else {
    out.copy(ch(cGrassA, cGrassB));
    if (p.forest > 0.55) out.lerp(ch(cForestA, cForestB), clamp((p.forest - 0.55) * 2.2, 0, 0.8));
    else if (p.kind === 'plains' && p.region < 0.5) out.lerp(cPlains, 0.35);
    if (biome === 'highland') out.lerp(cHighland, 0.3);
    out.lerp(cClover, 0.52 * clamp((valueNoise2(x * 0.17 + 9, z * 0.17) - 0.62) * 4, 0, 1));
  }
  if (slope > 0.22 && h > WATER_Y + 0.3) {
    const cliffMix = clamp((slope - 0.22) * 3.2, 0, 1);
    const rockTarget =
      biome === 'canyon' ? cCanyonStone : biome === 'desert' ? cDesertB : biome === 'wilds' ? cWildsA : biome === 'snow' && h > 30 ? cSnow : ch(cCliff, cCliffMoss);
    out.lerp(rockTarget, cliffMix);
  }
  if (p.road > 0.05 && h > WATER_Y + 0.35) out.lerp(ch(cRoad, cRoadD), p.road * 0.88);
  out.offsetHSL(0, 0, jitter);
  return out;
}

interface Piece {
  key: string;
  mesh: THREE.Mesh | null;
  /** true for a 64 m chunk, false for a 256 m tile */
  near: boolean;
  x0: number;
  z0: number;
}

/** Build one square of ground: (segs+1)^2 grid plus a skirt ring. */
export function buildGroundGeometry(x0: number, z0: number, size: number, segs: number, skirt: number): THREE.BufferGeometry {
  const n = segs + 1;
  const step = size / segs;
  // Sample one ring beyond the edge so slopes at the border match the neighbour
  const m = n + 2;
  const hs = new Float32Array(m * m);
  const pts: WorldPoint[] = new Array(n * n);
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) {
      const x = x0 + (i - 1) * step;
      const z = z0 + (j - 1) * step;
      const inner = i >= 1 && i <= n && j >= 1 && j <= n;
      if (inner) {
        const p = sampleWorldPoint(x, z, { ..._wp });
        pts[(j - 1) * n + (i - 1)] = p;
        hs[j * m + i] = p.h;
      } else {
        hs[j * m + i] = sampleWorldPoint(x, z, _wp).h;
      }
    }
  }
  const vCount = n * n + 4 * segs;
  const pos = new Float32Array(vCount * 3);
  const col = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const nor = new Float32Array(vCount * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * step;
      const z = z0 + j * step;
      const p = pts[j * n + i];
      const hL = hs[(j + 1) * m + i];
      const hR = hs[(j + 1) * m + i + 2];
      const hD = hs[j * m + i + 1];
      const hU = hs[(j + 2) * m + i + 1];
      const nx = (hL - hR) / (2 * step);
      const nz = (hD - hU) / (2 * step);
      const ny = 1 / Math.sqrt(1 + nx * nx + nz * nz);
      const slope = 1 - ny;
      const v = j * n + i;
      nor[v * 3] = nx * ny;
      nor[v * 3 + 1] = ny;
      nor[v * 3 + 2] = nz * ny;
      pos[v * 3] = x;
      pos[v * 3 + 1] = p.h;
      pos[v * 3 + 2] = z;
      groundColor(x, z, p, slope, _col);
      col[v * 3] = _col.r;
      col[v * 3 + 1] = _col.g;
      col[v * 3 + 2] = _col.b;
      uv[v * 2] = x / 600;
      uv[v * 2 + 1] = -z / 600;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  // Skirt: a hanging copy of the border, walking around the square
  const border: number[] = [];
  for (let i = 0; i < segs; i++) border.push(i); // top edge (j = 0)
  for (let j = 0; j < segs; j++) border.push(j * n + segs); // right edge
  for (let i = segs; i > 0; i--) border.push(segs * n + i); // bottom edge
  for (let j = segs; j > 0; j--) border.push(j * n); // left edge
  const base = n * n;
  for (let k = 0; k < border.length; k++) {
    const src = border[k];
    const v = base + k;
    pos[v * 3] = pos[src * 3];
    pos[v * 3 + 1] = pos[src * 3 + 1] - skirt;
    pos[v * 3 + 2] = pos[src * 3 + 2];
    col[v * 3] = col[src * 3] * 0.8;
    col[v * 3 + 1] = col[src * 3 + 1] * 0.8;
    col[v * 3 + 2] = col[src * 3 + 2] * 0.8;
    uv[v * 2] = uv[src * 2];
    uv[v * 2 + 1] = uv[src * 2 + 1];
    nor[v * 3] = nor[src * 3];
    nor[v * 3 + 1] = nor[src * 3 + 1];
    nor[v * 3 + 2] = nor[src * 3 + 2];
  }
  for (let k = 0; k < border.length; k++) {
    const a = border[k];
    const b = border[(k + 1) % border.length];
    const sa = base + k;
    const sb = base + ((k + 1) % border.length);
    // Double-sided so it hides cracks from either side
    index.push(a, b, sa, b, sb, sa, a, sa, b, b, sa, sb);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

export class TerrainStreamer {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  private settings: StreamSettings;
  private near = new Map<string, Piece>();
  private far = new Map<string, Piece>();
  private centerTx = NaN;
  private centerTz = NaN;
  /** Number of pieces built since start (for loading screens and tests) */
  built = 0;

  constructor(mats: MaterialLibrary, settings: StreamSettings) {
    this.settings = settings;
    setGroundGrid(CHUNK / settings.nearSegs);
    this.group.name = 'terrain-stream';
    // No pixel pattern texture: colour detail comes from soft procedural noise in the shader
    void mats;
    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
    });
    // Smooth, detailed ground: multi-scale world-space texture variation so the land never
    // looks like flat paint up close, plus slope-aware darkening in creases.
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGWorld;\nvarying vec3 vGNormal;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvGWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGNormal = normal;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vGWorld;
           varying vec3 vGNormal;
           float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
           float gNoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             f = f * f * (3.0 - 2.0 * f);
             return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
           }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           {
             vec2 wp = vGWorld.xz;
             float a = gNoise(wp * 0.9);
             float b = gNoise(wp * 0.13 + 17.0);
             float c = gNoise(wp * 0.023 + 41.0);
             float detail = (a - 0.5) * 0.2 + (b - 0.5) * 0.3 + (c - 0.5) * 0.34;
             diffuseColor.rgb *= (1.0 + detail) * 0.86;
             // warmer, drier tint on slopes; lusher in hollows
             float up = clamp(vGNormal.y, 0.0, 1.0);
             diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.06, 0.98, 0.86), diffuseColor.rgb, smoothstep(0.72, 0.95, up));
           }`
        );
    };
    this.material.customProgramCacheKey = () => 'dawnbell-terrain-detail';
  }

  setSettings(s: StreamSettings): void {
    if (s.nearSegs !== this.settings.nearSegs) {
      for (const p of this.near.values()) this.disposePiece(p);
      this.near.clear();
    }
    this.settings = s;
    setGroundGrid(CHUNK / s.nearSegs);
  }

  private disposePiece(p: Piece): void {
    if (p.mesh) {
      this.group.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh = null;
    }
  }

  private makeMesh(geo: THREE.BufferGeometry): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.group.add(mesh);
    this.built++;
    return mesh;
  }

  /** True when every near chunk of this tile is built. */
  private tileNearReady(tx: number, tz: number): boolean {
    for (let j = 0; j < PER_TILE; j++)
      for (let i = 0; i < PER_TILE; i++) {
        const p = this.near.get(`${tx * PER_TILE + i},${tz * PER_TILE + j}`);
        if (!p || !p.mesh) return false;
      }
    return true;
  }

  /**
   * Keep the land around (px, pz) built. Spends at most budgetMs building new pieces.
   * Returns how many pieces are still waiting.
   */
  update(px: number, pz: number, budgetMs: number): number {
    // Centre tile, with a little slack so walking along a tile edge doesn't churn
    const ftx = px / TILE - 0.5;
    const ftz = pz / TILE - 0.5;
    if (Number.isNaN(this.centerTx) || Math.abs(ftx - this.centerTx) > 0.62 || Math.abs(ftz - this.centerTz) > 0.62) {
      this.centerTx = Math.round(ftx);
      this.centerTz = Math.round(ftz);
    }
    const ctx = this.centerTx;
    const ctz = this.centerTz;

    // Wanted near chunks: the 3 x 3 tiles around the centre tile
    const wantNear = new Set<string>();
    const nearList: Array<{ key: string; cx: number; cz: number; d: number }> = [];
    for (let tz = ctz - 1; tz <= ctz + 1; tz++)
      for (let tx = ctx - 1; tx <= ctx + 1; tx++)
        for (let j = 0; j < PER_TILE; j++)
          for (let i = 0; i < PER_TILE; i++) {
            const cx = tx * PER_TILE + i;
            const cz = tz * PER_TILE + j;
            const key = `${cx},${cz}`;
            wantNear.add(key);
            if (!this.near.get(key)?.mesh) {
              nearList.push({ key, cx, cz, d: Math.hypot((cx + 0.5) * CHUNK - px, (cz + 0.5) * CHUNK - pz) });
            }
          }
    for (const [key, p] of this.near) {
      if (!wantNear.has(key)) {
        this.disposePiece(p);
        this.near.delete(key);
      }
    }

    // Wanted far tiles: everything in range that isn't fully covered by near chunks
    const R = this.settings.farRadius;
    const tr = Math.ceil(R / TILE) + 1;
    const wantFar = new Set<string>();
    const farList: Array<{ key: string; tx: number; tz: number; d: number }> = [];
    const ptx = Math.floor(px / TILE);
    const ptz = Math.floor(pz / TILE);
    for (let tz = ptz - tr; tz <= ptz + tr; tz++)
      for (let tx = ptx - tr; tx <= ptx + tr; tx++) {
        const cxw = (tx + 0.5) * TILE;
        const czw = (tz + 0.5) * TILE;
        const d = Math.hypot(cxw - px, czw - pz);
        if (d > R + TILE * 0.72) continue;
        const key = `${tx},${tz}`;
        const isNearTile = Math.abs(tx - ctx) <= 1 && Math.abs(tz - ctz) <= 1;
        if (isNearTile && this.tileNearReady(tx, tz)) continue;
        wantFar.add(key);
        if (!this.far.get(key)?.mesh) farList.push({ key, tx, tz, d });
      }
    for (const [key, p] of this.far) {
      if (!wantFar.has(key)) {
        this.disposePiece(p);
        this.far.delete(key);
      }
    }
    // Hide near chunks of tiles whose coarse tile is still showing (no overlap flicker)
    for (const p of this.near.values()) {
      if (!p.mesh) continue;
      const tx = Math.floor(p.x0 / TILE);
      const tz = Math.floor(p.z0 / TILE);
      p.mesh.visible = !this.far.get(`${tx},${tz}`)?.mesh;
    }

    // Build: coarse tiles first when nothing covers the spot, then the closest near chunks
    const t0 = performance.now();
    farList.sort((a, b) => a.d - b.d);
    nearList.sort((a, b) => a.d - b.d);
    let fi = 0;
    let ni = 0;
    while (performance.now() - t0 < budgetMs && (fi < farList.length || ni < nearList.length)) {
      const f = farList[fi];
      const nItem = nearList[ni];
      // A missing far tile right under the player matters most; otherwise near chunks win
      const buildFar = f && (!nItem || f.d < TILE * 0.9 || (f.d < nItem.d * 3 && ni > 6) || ni >= nearList.length);
      if (buildFar && f) {
        const geo = buildGroundGeometry(f.tx * TILE, f.tz * TILE, TILE, 32, 7);
        this.far.set(f.key, { key: f.key, near: false, x0: f.tx * TILE, z0: f.tz * TILE, mesh: this.makeMesh(geo) });
        fi++;
      } else if (nItem) {
        const geo = buildGroundGeometry(nItem.cx * CHUNK, nItem.cz * CHUNK, CHUNK, this.settings.nearSegs, 3);
        const mesh = this.makeMesh(geo);
        const tx = Math.floor((nItem.cx * CHUNK) / TILE);
        const tz = Math.floor((nItem.cz * CHUNK) / TILE);
        mesh.visible = !this.far.get(`${tx},${tz}`)?.mesh;
        this.near.set(nItem.key, { key: nItem.key, near: true, x0: nItem.cx * CHUNK, z0: nItem.cz * CHUNK, mesh });
        ni++;
      } else break;
    }
    return farList.length - fi + (nearList.length - ni);
  }

  dispose(): void {
    for (const p of this.near.values()) this.disposePiece(p);
    for (const p of this.far.values()) this.disposePiece(p);
    this.near.clear();
    this.far.clear();
    this.material.dispose();
  }
}
