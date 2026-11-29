// Places in the wide world between the hand-built regions: hamlets along the long roads, farms
// on the edges of the towns, old ruins, and monster camps. The layout is fixed (the same every
// game) and is worked out once at start-up.
import { REGIONS } from './layout';
import { BIOME_SEEDS, WATER_Y, WORLD_ROADS, hash2, landAt, setFlatPads, worldRoadDistance, type LandKind } from './math';

export type PoiKind = 'hamlet' | 'farm' | 'ruin' | 'camp' | 'street';

export interface Poi {
  id: string;
  kind: PoiKind;
  name: string;
  x: number;
  z: number;
  /** Radius of level ground */
  r: number;
  /** Ground height of the level pad */
  h: number;
  /** Facing (radians); for hamlets this faces the road */
  rot: number;
  seed: number;
  land: LandKind;
  /** For hamlets: the nearest road point, where the signpost stands */
  roadX?: number;
  roadZ?: number;
  variant: number;
  /** For streets: the houses lining the road into a town */
  houses?: Array<{ x: number; z: number; rot: number; w: number; d: number; h: number }>;
  lamps?: Array<{ x: number; z: number }>;
}

const FIRST = ['Thistle', 'Bramble', 'Willow', 'Fern', 'Mill', 'Elder', 'Moss', 'Briar', 'Copper', 'Linden', 'Rook', 'Heather', 'Barley', 'Hazel', 'Otter', 'Sorrel', 'Tansy', 'Crake', 'Pebble', 'Marigold', 'Cinder', 'Juniper', 'Bracken', 'Lark', 'Gorse', 'Alder', 'Clover', 'Wicker', 'Hollin', 'Sedge'];
const LAST = ['by', 'ford', 'wick', 'stead', 'ton', 'field', 'dale', 'combe', 'holt', 'mere', 'bury', 'hurst', 'ley', 'brook', 'well'];
const RUIN_NAMES = ['Old Watchtower', 'Fallen Keep', 'Broken Chapel', 'Bellward Ruins', 'Sunken Hall', 'Mossgate', 'The Leaning Tower', 'Forgotten Belfry', 'Greywatch', 'The Old Toll House', 'Crownless Arch', 'Wardens’ Rest'];
const CAMP_NAMES = ['Bandit Hollow', 'Horn-Camp', 'Slimewater Camp', 'Beetle Ridge Camp', 'Wisp Camp', 'Raider Camp'];

function nameFor(seed: number): string {
  const a = FIRST[Math.floor(hash2(seed, 11) * FIRST.length)];
  const b = LAST[Math.floor(hash2(seed, 13) * LAST.length)];
  return a + b;
}

/** True if a spot is well clear of every hand-built region and its apron. */
function clearOfRegions(x: number, z: number, extra: number): boolean {
  for (const r of REGIONS) if (Math.hypot(x - r.wx, z - r.wz) < r.r * 1.32 + extra) return false;
  return true;
}

function flatEnough(x: number, z: number, rad: number): { ok: boolean; h: number } {
  const c = landAt(x, z);
  if (c.ocean) return { ok: false, h: 0 };
  const h = c.h;
  let lo = h;
  let hi = h;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const hh = landAt(x + Math.cos(a) * rad, z + Math.sin(a) * rad).h;
    lo = Math.min(lo, hh);
    hi = Math.max(hi, hh);
  }
  return { ok: lo > WATER_Y + 0.8 && hi - lo < rad * 0.45, h: Math.max(h, WATER_Y + 1.2) };
}

export const POIS: Poi[] = [];

function farFromPois(x: number, z: number, d: number, kinds?: PoiKind[]): boolean {
  for (const p of POIS) {
    if (kinds && !kinds.includes(p.kind)) continue;
    if (Math.hypot(x - p.x, z - p.z) < d) return false;
  }
  return true;
}

function layout(): void {
  let serial = 0;
  // 1. Hamlets every few hundred metres along the long roads, set back a little from the road
  WORLD_ROADS.forEach((road, ri) => {
    const cum: number[] = [0];
    for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
    const total = cum[cum.length - 1];
    for (let s = 300; s < total - 220; s += 360) {
      let i = 1;
      while (i < road.length - 1 && cum[i] < s) i++;
      const t = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      const rx = road[i - 1][0] + (road[i][0] - road[i - 1][0]) * t;
      const rz = road[i - 1][1] + (road[i][1] - road[i - 1][1]) * t;
      const dx = road[i][0] - road[i - 1][0];
      const dz = road[i][1] - road[i - 1][1];
      const len = Math.hypot(dx, dz) || 1;
      for (const side of [1, -1]) {
        const sideK = (Math.floor(s / 360) + ri) % 2 === 0 ? side : -side;
        const x = rx - (dz / len) * 34 * sideK;
        const z = rz + (dx / len) * 34 * sideK;
        if (!clearOfRegions(x, z, 60)) continue;
        if (!farFromPois(x, z, 240, ['hamlet'])) continue;
        if (worldRoadDistance(x, z) < 22) continue;
        const f = flatEnough(x, z, 22);
        if (!f.ok || f.h > 40) continue;
        const seed = 1000 + serial++;
        POIS.push({ id: `hamlet_${POIS.length}`, kind: 'hamlet', name: nameFor(seed), x, z, r: 24, h: f.h, rot: Math.atan2(rx - x, rz - z), seed, land: landAt(x, z).kind, roadX: rx, roadZ: rz, variant: Math.floor(hash2(seed, 5) * 3) });
        break;
      }
    }
  });

  // 1b. A few more hamlets tucked away from the roads, in the green lands
  {
    let made = 0;
    for (let k = 0; k < 900 && made < 10; k++) {
      const a = hash2(k * 7 + 3, 91) * Math.PI * 2;
      const rr = 250 + Math.sqrt(hash2(k * 11 + 5, 93)) * 1450;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const land = landAt(x, z);
      if (land.ocean || !['meadow', 'forest', 'plains', 'hills', 'swamp'].includes(land.kind)) continue;
      if (!clearOfRegions(x, z, 90)) continue;
      if (!farFromPois(x, z, 320, ['hamlet']) || !farFromPois(x, z, 120)) continue;
      if (worldRoadDistance(x, z) < 60) continue;
      const f = flatEnough(x, z, 22);
      if (!f.ok || f.h > 40) continue;
      const seed = 1500 + serial++;
      POIS.push({ id: `hamlet_${POIS.length}`, kind: 'hamlet', name: nameFor(seed), x, z, r: 24, h: f.h, rot: hash2(seed, 4) * Math.PI * 2, seed, land: land.kind, variant: Math.floor(hash2(seed, 5) * 3) });
      made++;
    }
  }

  // 0. Streets of houses along the roads leading into the towns, so each town spills out
  // past its walls
  const TOWN_STREETS: Record<string, number> = { heart: 6, highcrown: 7, coast: 5, wizard: 4, desert: 4, quarry: 3, circle: 2, fen: 2 };
  WORLD_ROADS.forEach((road, ri) => {
    for (const fromEnd of [false, true]) {
      const pts = fromEnd ? [...road].reverse() : road;
      const [sx, sz] = pts[0];
      const town = REGIONS.find((g) => Math.hypot(sx - g.wx, sz - g.wz) < g.r * 1.2);
      if (!town || !TOWN_STREETS[town.id]) continue;
      const houses: NonNullable<Poi['houses']> = [];
      const lamps: NonNullable<Poi['lamps']> = [];
      // Walk along the road from the town's edge
      const cum: number[] = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const startS = Math.max(20, town.r * 1.32 - Math.hypot(sx - town.wx, sz - town.wz) + 22);
      for (let k = 0; k < TOWN_STREETS[town.id]; k++) {
        const s = startS + k * 21;
        let i = 1;
        while (i < pts.length - 1 && cum[i] < s) i++;
        if (cum[i] < s) break;
        const t = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
        const rx = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t;
        const rz = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t;
        const dx = pts[i][0] - pts[i - 1][0];
        const dz = pts[i][1] - pts[i - 1][1];
        const len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len;
        const nz = dx / len;
        for (const side of [1, -1]) {
          if (hash2(ri * 31 + k, side + 7) < 0.18) continue;
          const off = 10.5 + hash2(ri + k, side * 3 + 1) * 2;
          const x = rx + nx * off * side;
          const z = rz + nz * off * side;
          if (worldRoadDistance(x, z) < 8) continue;
          const f = landAt(x, z);
          if (f.ocean || f.h < WATER_Y + 1) continue;
          const w = 5 + hash2(ri * 5 + k, side) * 2;
          const d = 4 + hash2(ri * 7 + k, side) * 1.4;
          houses.push({ x, z, rot: Math.atan2(rx - x, rz - z), w, d, h: f.h });
        }
        if (k % 2 === 0) lamps.push({ x: rx + nx * 4.2 * (k % 4 === 0 ? 1 : -1), z: rz + nz * 4.2 * (k % 4 === 0 ? 1 : -1) });
      }
      if (houses.length < 2) continue;
      const cx = houses.reduce((a, b) => a + b.x, 0) / houses.length;
      const cz = houses.reduce((a, b) => a + b.z, 0) / houses.length;
      const seed = 500 + serial++;
      POIS.push({ id: `street_${POIS.length}`, kind: 'street', name: town.name, x: cx, z: cz, r: 0, h: 0, rot: 0, seed, land: landAt(cx, cz).kind, variant: town.id === 'desert' ? 1 : 0, houses, lamps });
    }
  });

  // 2. Farms around the edges of the towns, so each town feels bigger than its walls
  const towns = ['heart', 'highcrown', 'coast', 'wizard', 'circle'];
  for (const id of towns) {
    const r = REGIONS.find((g) => g.id === id)!;
    let placed = 0;
    for (let k = 0; k < 24 && placed < (id === 'heart' || id === 'highcrown' ? 5 : 3); k++) {
      const a = hash2(k, r.wx | 0) * Math.PI * 2;
      const dist = r.r * 1.32 + 55 + hash2(k, 77) * 90;
      const x = r.wx + Math.cos(a) * dist;
      const z = r.wz + Math.sin(a) * dist;
      if (worldRoadDistance(x, z) < 26) continue;
      if (!farFromPois(x, z, 90)) continue;
      let ok = true;
      for (const o of REGIONS) if (o !== r && Math.hypot(x - o.wx, z - o.wz) < o.r * 1.32 + 40) ok = false;
      if (!ok) continue;
      const f = flatEnough(x, z, 18);
      if (!f.ok) continue;
      const seed = 2000 + serial++;
      POIS.push({ id: `farm_${POIS.length}`, kind: 'farm', name: nameFor(seed) + ' Farm', x, z, r: 19, h: f.h, rot: hash2(seed, 3) * Math.PI * 2, seed, land: landAt(x, z).kind, variant: Math.floor(hash2(seed, 6) * 3) });
      placed++;
    }
  }

  // 3. Ruins and 4. monster camps scattered through the wild land
  const want: Array<[PoiKind, number]> = [
    ['ruin', 30],
    ['camp', 20],
  ];
  for (const [kind, count] of want) {
    let made = 0;
    for (let k = 0; k < 1400 && made < count; k++) {
      const a = hash2(k * 3 + (kind === 'camp' ? 7 : 1), 41) * Math.PI * 2;
      const rr = Math.sqrt(hash2(k * 5 + 2, kind === 'camp' ? 43 : 47)) * 1750;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      if (!clearOfRegions(x, z, kind === 'camp' ? 110 : 50)) continue;
      if (!farFromPois(x, z, kind === 'camp' ? 210 : 170)) continue;
      if (worldRoadDistance(x, z) < (kind === 'camp' ? 45 : 18)) continue;
      const land = landAt(x, z);
      if (land.ocean) continue;
      const f = flatEnough(x, z, 13);
      if (!f.ok || f.h > 100) continue;
      const seed = 3000 + serial++;
      const name = kind === 'ruin' ? RUIN_NAMES[made % RUIN_NAMES.length] : CAMP_NAMES[Math.floor(hash2(seed, 9) * CAMP_NAMES.length)];
      POIS.push({ id: `${kind}_${POIS.length}`, kind, name, x, z, r: kind === 'camp' ? 14 : 13, h: f.h, rot: hash2(seed, 3) * Math.PI * 2, seed, land: land.kind, variant: Math.floor(hash2(seed, 6) * 4) });
      made++;
    }
  }
  const pads: Array<{ x: number; z: number; r: number; h: number }> = [];
  for (const p of POIS) {
    if (p.houses) for (const hs of p.houses) pads.push({ x: hs.x, z: hs.z, r: Math.max(hs.w, hs.d) * 0.62 + 1, h: hs.h });
    else pads.push({ x: p.x, z: p.z, r: p.r, h: p.h });
  }
  setFlatPads(pads);
}
layout();

/** The name of the wild land a point lies in (for hamlet chatter). */
export function landNameNear(x: number, z: number): string {
  let best = BIOME_SEEDS[0];
  let bd = Infinity;
  for (const s of BIOME_SEEDS) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best.name;
}
