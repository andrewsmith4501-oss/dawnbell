// Places in the wide world between the hand-built regions: hamlets along the long roads, farms
// on the edges of the towns, old ruins, and monster camps. The layout is fixed (the same every
// game) and is worked out once at start-up.
import { REGIONS, REGION_BY_ID, worldR } from './layout';
import { BIOME_SEEDS, WATER_Y, WORLD_ROADS, addLaneSegments, hash2, landAt, regionPadHeight, setFlatPads, setTownZones, worldRoadDistance, type LandKind } from './math';

export type PoiKind = 'hamlet' | 'farm' | 'ruin' | 'camp' | 'street' | 'district' | 'wayside';
/** Small things to find between the bigger places */
export type WaysideKind = 'stone' | 'cache' | 'runes' | 'trader' | 'ambush' | 'grove' | 'lookout';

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
  houses?: Array<{ x: number; z: number; rot: number; w: number; d: number; h: number; tall?: boolean; yard?: number }>;
  lamps?: Array<{ x: number; z: number }>;
  /** For districts: the town they belong to, its style, and an optional market square */
  townId?: string;
  /** For wayside finds: what it is, and (for Warden Stones) which page of lore it holds */
  ws?: WaysideKind;
  lore?: number;
  plaza?: { x: number; z: number; rot: number; size: number };
}

/** The outer quarters of the big towns. */
export const DISTRICTS: Array<{ id: string; depth: number; style: number; tall: number; label: string }> = [
  { id: 'brackenford', depth: 135, style: 0, tall: 0.35, label: 'Brackenford' },
  { id: 'highcrown', depth: 145, style: 2, tall: 0.6, label: 'Highcrown Lanes' },
  { id: 'coast', depth: 95, style: 3, tall: 0.3, label: 'Port Gullhaven' },
  { id: 'desert', depth: 105, style: 1, tall: 0.2, label: 'Sunscorch Bazaar Quarter' },
];
/** Where the big towns' outer quarters reach (for keeping other places clear of them). */
export const DISTRICT_ZONES: Array<{ id: string; x: number; z: number; r0: number; r1: number }> = [];
const LANES: Array<[number, number, number, number]> = [];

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
  for (const r of REGIONS) if (Math.hypot(x - r.wx, z - r.wz) < worldR(r) * 1.32 + extra) return false;
  for (const d of DISTRICT_ZONES) if (Math.hypot(x - d.x, z - d.z) < d.r1 + extra * 0.6) return false;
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

/** How many Warden Stones there are (one page of lore each; the 30th page is the reward for reading them all) */
export const LORE_COUNT = 29;
const WS_NAMES: Record<WaysideKind, string> = {
  stone: 'Warden Stone',
  cache: "Traveller's Cache",
  runes: 'Rune Circle',
  trader: 'Roadside Trader',
  ambush: 'Ambush',
  grove: 'Apple Grove',
  lookout: 'Old Lookout',
};

function farFromWs(x: number, z: number, d: number, ws: WaysideKind): boolean {
  for (const p of POIS) if (p.ws === ws && Math.hypot(x - p.x, z - p.z) < d) return false;
  return true;
}

function farFromPois(x: number, z: number, d: number, kinds?: PoiKind[]): boolean {
  for (const p of POIS) {
    if (kinds && !kinds.includes(p.kind)) continue;
    if (Math.hypot(x - p.x, z - p.z) < d) return false;
  }
  return true;
}

/** Lay out the outer quarters of the big towns: blocks of houses between lanes, and a market square. */
function layoutDistricts(): void {
  const CELL = 18;
  for (const D of DISTRICTS) {
    const T = REGION_BY_ID[D.id];
    const R0 = worldR(T) * 1.32 + 4;
    const R1 = R0 + D.depth;
    const padH = regionPadHeight(D.id);
    DISTRICT_ZONES.push({ id: D.id, x: T.wx, z: T.wz, r0: R0, r1: R1 });
    const ang = hash2(T.wx | 0, T.wz | 0) * (Math.PI / 2);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const toW = (lx: number, lz: number): [number, number] => [T.wx + lx * ca - lz * sa, T.wz + lx * sa + lz * ca];
    // The market square sits beside a road leaving town, a little way out (blocks are cells
    // 1-2 of every 3, so a block centre is at 1.5 + 3k cells)
    const candidates: Array<[number, number]> = [];
    for (const road of WORLD_ROADS) {
      for (const pts of [road, [...road].reverse()]) {
        if (Math.hypot(pts[0][0] - T.wx, pts[0][1] - T.wz) > worldR(T) * 1.2) continue;
        for (const want of [R0 + 30, R0 + 50, R0 + 72]) {
          const hit = pts.find(([px, pz]) => Math.hypot(px - T.wx, pz - T.wz) >= want);
          if (!hit) continue;
          const dx = hit[0] - T.wx;
          const dz = hit[1] - T.wz;
          const lx = dx * ca + dz * sa;
          const lz = -dx * sa + dz * ca;
          const bi = Math.round((lx / CELL - 1.5) / 3) * 3 + 1.5;
          const bj = Math.round((lz / CELL - 1.5) / 3) * 3 + 1.5;
          for (const [oi, oj] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) candidates.push([bi + oi, bj + oj]);
        }
      }
    }
    const tiles = new Map<string, { houses: NonNullable<Poi['houses']>; lamps: NonNullable<Poi['lamps']>; plaza?: Poi['plaza'] }>();
    const laneSeen = new Set<string>();
    const tileOf = (lx: number, lz: number) => {
      const key = `${Math.floor(lx / (CELL * 6))},${Math.floor(lz / (CELL * 6))}`;
      let t = tiles.get(key);
      if (!t) tiles.set(key, (t = { houses: [], lamps: [] }));
      return t;
    };
    const n = Math.ceil(R1 / CELL) + 2;
    const okSpot = (x: number, z: number, d: number): boolean => {
      const edge = R1 * (0.86 + 0.14 * Math.sin(Math.atan2(z - T.wz, x - T.wx) * 3 + T.wx) + 0.08 * Math.sin(Math.atan2(z - T.wz, x - T.wx) * 7));
      if (d < R0 || d > edge) return false;
      for (const o of REGIONS) if (o !== T && Math.hypot(x - o.wx, z - o.wz) < worldR(o) * 1.32 + 30) return false;
      const c = landAt(x, z);
      if (c.ocean || c.h < WATER_Y + 1.4 || Math.abs(c.h - padH) > 7) return false;
      return true;
    };
    let plazaBlock: [number, number] | null = null;
    for (const [bi, bj] of candidates) {
      const [x, z] = toW(bi * CELL, bj * CELL);
      if (!okSpot(x, z, Math.hypot(x - T.wx, z - T.wz)) || worldRoadDistance(x, z) < 22) continue;
      let corners = true;
      for (const [ci, cj] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [qx, qz] = toW((bi + ci) * CELL, (bj + cj) * CELL);
        if (!okSpot(qx, qz, Math.hypot(qx - T.wx, qz - T.wz))) corners = false;
      }
      if (!corners) continue;
      plazaBlock = [bi, bj];
      tileOf(bi * CELL, bj * CELL).plaza = { x, z, rot: -ang, size: CELL * 2 - 4 };
      break;
    }
    let serial = 0;
    for (let gi = -n; gi <= n; gi++) {
      for (let gj = -n; gj <= n; gj++) {
        const mi = ((gi % 3) + 3) % 3;
        const mj = ((gj % 3) + 3) % 3;
        if (mi === 0 || mj === 0) continue; // lanes
        if (plazaBlock && Math.abs(gi - plazaBlock[0]) < 1 && Math.abs(gj - plazaBlock[1]) < 1) continue;
        const lx = gi * CELL;
        const lz = gj * CELL;
        const [x, z] = toW(lx, lz);
        const d = Math.hypot(x - T.wx, z - T.wz);
        if (!okSpot(x, z, d)) continue;
        if (worldRoadDistance(x, z) < 11) continue;
        const seed = (gi + 500) * 1000 + gj + 500 + T.wx;
        if (hash2(seed, 3) < 0.07) continue; // the odd empty lot
        // Face the lane on one side of the block
        const alongX = hash2(seed, 5) < 0.5;
        const fx = alongX ? (mi === 1 ? -1 : 1) : 0;
        const fz = alongX ? 0 : mj === 1 ? -1 : 1;
        const [wfx, wfz] = [fx * ca - fz * sa, fx * sa + fz * ca];
        const w = 6 + hash2(seed, 7) * 2.6;
        const dd = 5 + hash2(seed, 9) * 1.8;
        const tall = hash2(seed, 11) < D.tall;
        const t = tileOf(lx, lz);
        t.houses.push({ x, z, rot: Math.atan2(wfx, wfz), w, d: dd, h: padH, tall, yard: Math.floor(hash2(seed, 13) * 4) });
        // The lane in front, and a lamp on every other lot
        const laneL: [number, number] = alongX ? [lx + fx * CELL, lz] : [lx, lz + fz * CELL];
        const key = `${laneL[0]},${laneL[1]}`;
        if (!laneSeen.has(key)) {
          laneSeen.add(key);
          const half = CELL * 0.5 + 0.5;
          const [ax, az] = alongX ? toW(laneL[0], laneL[1] - half) : toW(laneL[0] - half, laneL[1]);
          const [bx, bz] = alongX ? toW(laneL[0], laneL[1] + half) : toW(laneL[0] + half, laneL[1]);
          LANES.push([ax, az, bx, bz]);
          if (serial++ % 2 === 0) {
            const [lmx, lmz] = toW(lx + fx * (CELL * 0.5 + 0.6) + (alongX ? 0 : CELL * 0.3), lz + fz * (CELL * 0.5 + 0.6) + (alongX ? CELL * 0.3 : 0));
            t.lamps.push({ x: lmx, z: lmz });
          }
        }
      }
    }
    // Lanes round the market square
    if (plazaBlock) {
      const [bi, bj] = plazaBlock;
      for (const [a, b] of [
        [-1.5, -1.5],
        [1.5, -1.5],
        [1.5, 1.5],
        [-1.5, 1.5],
      ].map((p, i, arr) => [p, arr[(i + 1) % 4]])) {
        const [ax, az] = toW((bi + a[0]) * CELL, (bj + a[1]) * CELL);
        const [bx, bz] = toW((bi + b[0]) * CELL, (bj + b[1]) * CELL);
        LANES.push([ax, az, bx, bz]);
      }
    }
    for (const [key, t] of tiles) {
      if (t.houses.length === 0 && !t.plaza) continue;
      const pts = t.houses.length ? t.houses : [{ x: t.plaza!.x, z: t.plaza!.z }];
      const cx = pts.reduce((a, b) => a + b.x, 0) / pts.length;
      const cz = pts.reduce((a, b) => a + b.z, 0) / pts.length;
      POIS.push({
        id: `district_${D.id}_${key}`,
        kind: 'district',
        name: D.label,
        x: cx,
        z: cz,
        r: 0,
        h: padH,
        rot: ang,
        seed: 7000 + POIS.length,
        land: landAt(cx, cz).kind,
        variant: D.style,
        houses: t.houses,
        lamps: t.lamps,
        townId: D.id,
        plaza: t.plaza,
      });
    }
  }
}

function layout(): void {
  let serial = 0;
  layoutDistricts();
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
  const TOWN_STREETS: Record<string, number> = { wizard: 4, quarry: 3, circle: 2, fen: 2, spire: 3 };
  WORLD_ROADS.forEach((road, ri) => {
    for (const fromEnd of [false, true]) {
      const pts = fromEnd ? [...road].reverse() : road;
      const [sx, sz] = pts[0];
      const town = REGIONS.find((g) => Math.hypot(sx - g.wx, sz - g.wz) < worldR(g) * 1.2);
      if (!town || !TOWN_STREETS[town.id]) continue;
      const houses: NonNullable<Poi['houses']> = [];
      const lamps: NonNullable<Poi['lamps']> = [];
      // Walk along the road from the town's edge
      const cum: number[] = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const startS = Math.max(20, worldR(town) * 1.32 - Math.hypot(sx - town.wx, sz - town.wz) + 22);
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
  const towns = ['brackenford', 'spire', 'highcrown', 'coast', 'wizard', 'circle'];
  for (const id of towns) {
    const r = REGIONS.find((g) => g.id === id)!;
    let placed = 0;
    for (let k = 0; k < 24 && placed < (id === 'brackenford' || id === 'highcrown' ? 5 : 3); k++) {
      const a = hash2(k, r.wx | 0) * Math.PI * 2;
      const zone = DISTRICT_ZONES.find((z) => z.id === id);
      const dist = (zone ? zone.r1 + 30 : worldR(r) * 1.32 + 55) + hash2(k, 77) * 90;
      const x = r.wx + Math.cos(a) * dist;
      const z = r.wz + Math.sin(a) * dist;
      if (worldRoadDistance(x, z) < 26) continue;
      if (!farFromPois(x, z, 90)) continue;
      let ok = true;
      for (const o of REGIONS) if (o !== r && Math.hypot(x - o.wx, z - o.wz) < worldR(o) * 1.32 + 40) ok = false;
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

  // 5. Wayside finds: something every hundred-odd metres along the roads, and more tucked away
  // in the wilds, so a journey is never just walking
  {
    const ROAD_CYCLE: WaysideKind[] = ['stone', 'cache', 'trader', 'ambush', 'grove', 'stone', 'runes', 'trader', 'ambush', 'lookout', 'stone', 'cache', 'runes'];
    let lore = 0;
    let k = 0;
    const take = (ws: WaysideKind, x: number, z: number, rot: number, h: number, seed: number) => {
      let kind = ws;
      if (kind === 'stone' && lore >= LORE_COUNT) kind = 'cache';
      if (kind === 'trader' && !farFromWs(x, z, 330, 'trader')) kind = 'stone';
      if (kind === 'stone' && lore >= LORE_COUNT) kind = 'cache';
      if (kind === 'lookout' && !farFromWs(x, z, 380, 'lookout')) kind = 'cache';
      POIS.push({ id: `ws_${POIS.length}`, kind: 'wayside', ws: kind, name: WS_NAMES[kind], x, z, r: kind === 'runes' ? 9 : 7, h, rot, seed, land: landAt(x, z).kind, variant: Math.floor(hash2(seed, 6) * 4), lore: kind === 'stone' ? lore++ : undefined });
    };
    WORLD_ROADS.forEach((road, ri) => {
      const cum: number[] = [0];
      for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
      const total = cum[cum.length - 1];
      for (let s0 = 60; s0 < total - 50; s0 += 100) {
        const sPos = s0 + hash2(ri * 97 + s0, 3) * 40;
        let i = 1;
        while (i < road.length - 1 && cum[i] < sPos) i++;
        const t = (sPos - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
        const rx = road[i - 1][0] + (road[i][0] - road[i - 1][0]) * t;
        const rz = road[i - 1][1] + (road[i][1] - road[i - 1][1]) * t;
        const dx = road[i][0] - road[i - 1][0];
        const dz = road[i][1] - road[i - 1][1];
        const len = Math.hypot(dx, dz) || 1;
        const side0 = hash2(ri * 13 + s0, 7) < 0.5 ? 1 : -1;
        const ws = ROAD_CYCLE[(k + ri * 5) % ROAD_CYCLE.length];
        const off0 = ws === 'trader' || ws === 'ambush' ? 8.5 : ws === 'runes' ? 19 : 13;
        // Try both sides of the road, a little further out each time
        let placed = false;
        for (const [side, off] of [
          [side0, off0],
          [-side0, off0],
          [side0, off0 + 10],
          [-side0, off0 + 10],
        ]) {
          const x = rx - (dz / len) * off * side;
          const z = rz + (dx / len) * off * side;
          if (!clearOfRegions(x, z, 25)) continue;
          if (!farFromPois(x, z, 50)) continue;
          if (worldRoadDistance(x, z) < 6.5) continue;
          const f = flatEnough(x, z, ws === 'runes' ? 10 : 6);
          if (!f.ok) continue;
          take(ws, x, z, Math.atan2(rx - x, rz - z), f.h, 9000 + POIS.length);
          placed = true;
          break;
        }
        if (placed) k++;
      }
    });
    const WILD_CYCLE: WaysideKind[] = ['stone', 'runes', 'cache', 'lookout', 'grove', 'stone', 'cache'];
    let made = 0;
    for (let n = 0; n < 3000 && made < 56; n++) {
      const a = hash2(n * 5 + 1, 61) * Math.PI * 2;
      const rr = 180 + Math.sqrt(hash2(n * 7 + 3, 67)) * 1600;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      if (!clearOfRegions(x, z, 40)) continue;
      if (!farFromPois(x, z, 110)) continue;
      if (worldRoadDistance(x, z) < 40) continue;
      const land = landAt(x, z);
      if (land.ocean || land.h > 70) continue;
      const ws = WILD_CYCLE[made % WILD_CYCLE.length];
      const f = flatEnough(x, z, ws === 'runes' ? 10 : 6);
      if (!f.ok) continue;
      made++;
      take(ws, x, z, hash2(n, 5) * Math.PI * 2, f.h, 9500 + POIS.length);
    }
  }
  const pads: Array<{ x: number; z: number; r: number; h: number }> = [];
  for (const z of DISTRICT_ZONES) pads.push({ x: z.x, z: z.z, r: z.r1 - 6, h: regionPadHeight(z.id) });
  for (const p of POIS) {
    if (p.kind === 'district') continue;
    if (p.houses) for (const hs of p.houses) pads.push({ x: hs.x, z: hs.z, r: Math.max(hs.w, hs.d) * 0.62 + 1, h: hs.h });
    else pads.push({ x: p.x, z: p.z, r: p.r, h: p.h });
  }
  setFlatPads(pads);
  addLaneSegments(LANES);
  setTownZones(DISTRICT_ZONES.map((z) => ({ x: z.x, z: z.z, r: z.r1, name: DISTRICTS.find((d) => d.id === z.id)!.label })));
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
