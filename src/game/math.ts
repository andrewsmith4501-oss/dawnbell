export type BiomeId =
  | 'meadow'
  | 'village'
  | 'highland'
  | 'canyon'
  | 'lake'
  | 'shore'
  | 'peak'
  | 'desert'
  | 'swamp'
  | 'wilds'
  | 'snow';

export interface Landmark {
  id: string;
  name: string;
  kind: 'spire' | 'shrine' | 'village' | 'camp' | 'overlook' | 'city' | 'tower' | 'desert' | 'wilds' | 'quarry';
  x: number;
  z: number;
  radius: number;
  accent: string;
  fastTravel?: boolean;
}

import { POCKET_X, REGIONS, REGION_BY_ID, designRegion, toWorld, worldRegion, regionWeight as rawRegionWeight, regionToDesign, regionToWorld, worldR, type RegionDef } from './layout';
export { POCKET_X };

/** The old design map's radius (region content is authored inside it). */
export const DESIGN_RADIUS = 190;
/** How far from the middle of the world the player can go (the open sea beyond the continent). */
export const WORLD_PLAY_RADIUS = 2600;
export const WORLD_EXTENT = 2700;
export const WATER_Y = -0.35;

/** The Saltmarrow Coast on the east edge of the map */
export const COAST = { townX: 150, townZ: -8, pierZ: -4, pierEndX: 182, lightX: 178, lightZ: 18, isletX: 182, isletZ: -26 };
export function coastShoreX(z: number): number {
  return 165 + Math.sin(z * 0.07) * 3.2 + Math.sin(z * 0.19 + 1) * 1.1;
}

/** The Gloaming Fen's sunken tower, its lake, the post islet and the Moonlily pond */
export const MIREWATCH = { lakeX: -108, lakeZ: -86, towerX: -111.5, towerZ: -87, isletX: -100.5, isletZ: -89.5, pondX: -92, pondZ: -64 };
export function inPocket(x: number): boolean {
  return x > POCKET_X;
}
let pocketFloorFn: ((x: number, z: number) => number) | null = null;
let pocketNameFn: ((x: number, z: number) => string) | null = null;
export function setPocketHooks(floor: (x: number, z: number) => number, name: (x: number, z: number) => string): void {
  pocketFloorFn = floor;
  pocketNameFn = name;
}

/** Landmarks in design coordinates (moved to the real world in LANDMARKS below). */
export const DESIGN_LANDMARKS: Landmark[] = [
  { id: 'overlook', name: 'Awakening Overlook', kind: 'overlook', x: 0, z: 46, radius: 12, accent: '#72d266' },
  { id: 'spire', name: 'The Dawnbell Spire', kind: 'spire', x: 0, z: 0, radius: 13, accent: '#f0c65a', fastTravel: true },
  { id: 'village', name: 'Brackenford Keep', kind: 'village', x: 26, z: 22, radius: 19, accent: '#e08a4a', fastTravel: true },
  { id: 'shrine_wind', name: 'Shrine of Wind', kind: 'shrine', x: -46, z: -22, radius: 12, accent: '#62e8c0' },
  { id: 'shrine_embers', name: 'Shrine of Embers', kind: 'shrine', x: 48, z: -10, radius: 12, accent: '#ff9042' },
  { id: 'shrine_stillness', name: 'Shrine of Stillness', kind: 'shrine', x: 2, z: -58, radius: 12, accent: '#78d4ff' },
  { id: 'camp_whisper', name: 'Whisperwood Camp', kind: 'camp', x: -24, z: 16, radius: 10, accent: '#ef6a58' },
  { id: 'camp_canyon', name: 'Canyon Horn-Camp', kind: 'camp', x: 34, z: -26, radius: 10, accent: '#ef6a58' },
  { id: 'camp_highland', name: 'Highland Lookout', kind: 'camp', x: -28, z: -36, radius: 10, accent: '#ef6a58' },
  // Vast classic outer kingdom regions & Lodestones!
  { id: 'valenrock', name: 'Highcrown Square', kind: 'city', x: -6, z: -106, radius: 22, accent: '#e6c86e', fastTravel: true },
  { id: 'wizards_tower', name: "Wizards' Sea Tower", kind: 'tower', x: -96, z: 96, radius: 18, accent: '#62b6ff', fastTravel: true },
  { id: 'sunscorch_oasis', name: 'Sunscorch Oasis', kind: 'desert', x: 112, z: 72, radius: 24, accent: '#f4c45c', fastTravel: true },
  { id: 'dwarven_quarry', name: 'Dwarven Ore Quarry', kind: 'quarry', x: 108, z: -28, radius: 20, accent: '#d89252', fastTravel: true },
  { id: 'stone_circle', name: 'Druidic Stone Circle', kind: 'tower', x: -84, z: 6, radius: 14, accent: '#8ef29e' },
  { id: 'gullhaven', name: 'Port Gullhaven', kind: 'village', x: 150, z: -8, radius: 13, accent: '#62a8d8', fastTravel: true },
  { id: 'gullrock', name: 'Gullrock Light', kind: 'tower', x: 178, z: 18, radius: 6, accent: '#f0e0a0' },
  { id: 'gloaming_fen', name: 'The Gloaming Fen', kind: 'camp', x: -104, z: -76, radius: 22, accent: '#7e9ed8' },
  { id: 'frostpeak', name: 'Frostpeak Ridge', kind: 'overlook', x: -136, z: -24, radius: 20, accent: '#d8f0ff' },
  { id: 'ashen_wilds', name: 'The Ashen Wilds', kind: 'wilds', x: 32, z: -152, radius: 24, accent: '#ff6642', fastTravel: true },
];

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function angleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  return current + angleDiff(current, target) * (1 - Math.exp(-lambda * dt));
}

export function hash2(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3(x: number, y: number, z: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm2(x: number, y: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

const ROAD_SEGMENTS: Array<[number, number, number, number]> = [
  // Core Dawnbell Heartland Roads
  [0, 44, -2, 28],
  [-2, 28, 0, 11],
  [-2, 28, 12, 24],
  [12, 24, 24, 22],
  [26, 20, 36, 6],
  [36, 6, 46, -8],
  [0, -10, 2, -32],
  [2, -32, 2, -52],
  [-9, 0, -24, 12],
  [-24, 12, -34, -8],
  // Great North Road: Azure Mirror Island -> Highcrown Square -> Ashen Wilds Ditch
  [2, -66, -4, -86],
  [-4, -86, -6, -104],
  [-6, -118, 18, -132],
  [18, -132, 32, -148],
  // Eastern King's Highway: Brackenford Keep -> River Bridge -> Desert Border Gate -> Sunscorch Oasis
  [32, 26, 56, 36],
  [56, 36, 76, 48],
  [76, 48, 108, 70],
  // Canyon -> Dwarven Ore Quarry
  [58, -12, 84, -20],
  [84, -20, 106, -28],
  // Western Road: Whisperwood -> Druidic Stone Circle -> Frostpeak Pass & Gloaming Fen
  [-24, 14, -56, 10],
  [-56, 10, -82, 6],
  [-84, -4, -96, -44],
  [-96, -44, -104, -72],
  // Southwest Coastal Trail -> Sea Causeway -> Wizards' Sea Tower
  [-2, 46, -34, 58],
  [-34, 58, -56, 66],
  [-56, 66, -96, 96],
];

export function designRoadFactor(x: number, z: number): number {
  let minD = 999;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const d = distToSegment(x, z, s[0], s[1], s[2], s[3]);
    if (d < minD) minD = d;
  }
  return 1 - smoothstep(1.9, 4.4, minD);
}

/**
 * Winding River Bracken centerline X coordinate for a given Z (south of Azure Mirror Lake).
 */
export function getRiverLumX(z: number): number {
  return 56 + Math.sin(z * 0.042 + 0.5) * 9.5;
}

/**
 * Deterministic, sculpted vast Gielinor + Dawnbell open-world heightfield.
 */
export function designTerrainHeight(x: number, z: number): number {
  if (x > POCKET_X) return pocketFloorFn ? pocketFloorFn(x, z) : 0;
  const nLarge = (fbm2(x * 0.014 + 11.3, z * 0.014 + 7.1, 3) - 0.5) * 6.8;
  const nDetail = (valueNoise2(x * 0.075 - 4.2, z * 0.075 + 9.4) - 0.5) * 1.1;

  // Base rolling Whisperwood kingdom
  let h = 2.0 + nLarge + nDetail;

  // Gentle highland terracing
  if (h > 4.4) {
    const step = 1.6;
    const raw = (h - 4.4) / step;
    const stepped = Math.floor(raw) + smoothstep(0.18, 0.82, raw - Math.floor(raw));
    h = 4.4 + stepped * step;
  }

  // Awakening Overlook (South ridge facing north toward Dawnbell Spire)
  const dOverlook = Math.hypot(x - 0, z - 47);
  const overlookBlend = 1 - smoothstep(8, 22, dOverlook);
  h = lerp(h, 6.0, overlookBlend);

  // Smooth natural ramp from Overlook down into Whisperwood road
  const dRamp = distToSegment(x, z, 0, 38, -2, 24);
  const rampBlend = 1 - smoothstep(4.5, 11, dRamp);
  const rampTarget = lerp(6.0, 2.0, smoothstep(39, 24, z));
  if (z > 22 && z < 41) {
    h = lerp(h, rampTarget, rampBlend * 0.85);
  }

  // Central Dawnbell Spire Plaza
  const dSpire = Math.hypot(x, z);
  const spireBlend = 1 - smoothstep(9.5, 19, dSpire);
  h = lerp(h, 3.4, spireBlend);

  // Brackenford Keep & Pasture (classic meadow shelf)
  const dVillage = Math.hypot(x - 26, z - 22);
  const villageBlend = 1 - smoothstep(14, 26, dVillage);
  h = lerp(h, 2.1, villageBlend);

  // Windcrest Bluff (climbable highland plateau)
  const dWind = Math.hypot((x + 46) * 0.92, (z + 22) * 1.05);
  const windPeak = 1 - smoothstep(11, 27, dWind);
  if (windPeak > 0.001) {
    const cliffCurve = smoothstep(0.05, 0.58, windPeak);
    h = lerp(h, 14.2, cliffCurve);
  }

  // Emberstone Canyon
  const dEmber = Math.hypot(x - 48, z + 10);
  const emberRim = Math.exp(-Math.pow((dEmber - 17) / 6.5, 2)) * 6.4;
  h += emberRim * smoothstep(2, 10, Math.hypot(x - 36, z - 2));
  const emberFloor = 1 - smoothstep(8.5, 15, dEmber);
  h = lerp(h, 3.0, emberFloor);

  // Azure Mirror Lake basin
  const dLake = Math.hypot((x - 2) * 0.78, (z + 52) * 1.05);
  const lakeCarve = 1 - smoothstep(16, 30, dLake);
  h = lerp(h, -2.5, lakeCarve);

  // Shrine of Stillness Island inside Mirror Lake
  const dIsland = Math.hypot(x - 2, z + 58);
  const islandLift = 1 - smoothstep(8.5, 15, dIsland);
  h = lerp(h, 2.6, islandLift);

  // Stone Causeway connecting Spire north shore -> Lake Island -> Highcrown North Shore
  if (z < -26 && z > -86) {
    const dCauseway = distToSegment(x, z, 2, -26, -4, -86);
    const causewayBlend = 1 - smoothstep(2.8, 5.4, dCauseway);
    h = Math.max(h, lerp(h, 0.9, causewayBlend));
  }

  // ---- VAST RUNESCAPE-INSPIRED OUTER REGIONS ----

  // 1. Highcrown Square (old-world walled market city north of Azure Mirror Lake)
  const dValen = Math.hypot(x + 6, z + 106);
  const valenBlend = 1 - smoothstep(19, 32, dValen);
  h = lerp(h, 3.2, valenBlend);

  // 2. River Bracken carving south from z = 14 to z = 145 between Brackenford & Sunscorch Desert
  if (z > 14 && z < 152) {
    const rx = getRiverLumX(z);
    const dRiver = Math.abs(x - rx);
    const riverFade = smoothstep(14, 24, z);
    const riverCarve = (1 - smoothstep(3.4, 7.6, dRiver)) * riverFade;
    h = lerp(h, -1.65, riverCarve);
    // Keep road crossing bridge approach level
    const dBridge = Math.hypot(x - getRiverLumX(36), z - 36);
    if (dBridge < 5.2) {
      h = Math.max(h, lerp(h, 1.35, 1 - smoothstep(2.6, 5.2, dBridge)));
    }
  }

  // 3. Sunscorch Desert (Al-Kharid rolling dunes + Oasis Pool + Pyramid plateau in SE)
  const dDesert = Math.hypot((x - 116) * 0.85, (z - 76) * 0.92);
  const desertBlend = 1 - smoothstep(36, 56, dDesert);
  if (desertBlend > 0.001) {
    const dunes = 2.8 + Math.sin(x * 0.09 + z * 0.05) * 1.45 + Math.cos(z * 0.08 - x * 0.04) * 1.1;
    h = lerp(h, dunes, desertBlend * 0.85);
  }
  const dOasis = Math.hypot(x - 104, z - 80);
  if (dOasis < 16) {
    h = lerp(h, -1.45, 1 - smoothstep(6.2, 13.5, dOasis));
  }
  const dPyramid = Math.hypot(x - 130, z - 60);
  if (dPyramid < 22) {
    h = lerp(h, 3.4, 1 - smoothstep(12, 22, dPyramid));
  }
  const dGate = Math.hypot(x - 74, z - 48);
  if (dGate < 14) {
    h = lerp(h, 2.3, 1 - smoothstep(7, 14, dGate));
  }

  // 4. Dwarven Ore Quarry (Terraced mining basin in far East)
  const dQuarry = Math.hypot(x - 108, z + 28);
  const quarryBlend = 1 - smoothstep(15, 28, dQuarry);
  if (quarryBlend > 0.001) {
    const rim = Math.exp(-Math.pow((dQuarry - 21) / 5.5, 2)) * 5.8;
    h = lerp(h, 2.4, quarryBlend) + rim * smoothstep(4, 12, Math.hypot(x - 88, z + 22));
  }

  // 5. Wizards' Sea Tower Bay & Island + Sea Causeway in SW
  const dWizBay = Math.hypot(x + 94, z - 96);
  const wizBayCarve = 1 - smoothstep(26, 44, dWizBay);
  h = lerp(h, -2.5, wizBayCarve);
  const dWizIsle = Math.hypot(x + 96, z - 96);
  const wizIsleLift = 1 - smoothstep(11, 18, dWizIsle);
  h = lerp(h, 2.8, wizIsleLift);
  const dSeaCauseway = distToSegment(x, z, -56, 66, -96, 96);
  if (dSeaCauseway < 6.5) {
    h = Math.max(h, lerp(h, 1.15, 1 - smoothstep(2.6, 5.6, dSeaCauseway)));
  }

  // 6. Druidic Stone Circle glade (West)
  const dCircle = Math.hypot(x + 84, z - 6);
  if (dCircle < 18) {
    h = lerp(h, 3.0, 1 - smoothstep(10, 18, dCircle));
  }

  // 7. The Gloaming Fen (Misty mossy swamp in NW)
  const dFen = Math.hypot((x + 104) * 0.9, (z + 76) * 0.9);
  const fenBlend = 1 - smoothstep(22, 38, dFen);
  if (fenBlend > 0.001) {
    const bog = 0.55 + (valueNoise2(x * 0.09, z * 0.09) - 0.45) * 1.4;
    h = lerp(h, bog, fenBlend);
    // Mirewatch Lake: cold, deep bog water around the sunken tower, with Warden post islets
    const ml = Math.hypot((x - MIREWATCH.lakeX) / 13, (z - MIREWATCH.lakeZ) / 10);
    if (ml < 1.05) h = lerp(h, -2.4, 1 - smoothstep(0.72, 1.05, ml));
    const ti = Math.hypot(x - MIREWATCH.towerX, z - MIREWATCH.towerZ);
    if (ti < 5.6) h = lerp(h, 0.9, 1 - smoothstep(4.2, 5.6, ti));
    const ia = Math.hypot(x - MIREWATCH.isletX, z - MIREWATCH.isletZ);
    if (ia < 2.4) h = lerp(h, 0.6, 1 - smoothstep(1.4, 2.4, ia));
    // The Moonlily pond and its islet
    const mp = Math.hypot(x - MIREWATCH.pondX, z - MIREWATCH.pondZ);
    if (mp < 6.2) h = lerp(h, -1.8, 1 - smoothstep(4.2, 6.2, mp));
    if (mp < 2.2) h = lerp(h, 0.55, 1 - smoothstep(1.2, 2.2, mp));
  }

  // 7b. The Saltmarrow Coast: beach and open sea along the east edge, Port Gullhaven's pier,
  // the Gullrock causeway and lighthouse rock, and a swimmer's islet
  if (x > 128) {
    const shore = coastShoreX(z);
    const dx = x - shore;
    const beach = smoothstep(-22, -8, dx);
    if (beach > 0.001) h = lerp(h, 0.3 + Math.max(0, -dx) * 0.03, beach);
    const port = Math.hypot(x - COAST.townX, z - COAST.townZ);
    if (port < 18) h = lerp(h, 0.9, 1 - smoothstep(11, 18, port));
    if (dx > -1) h = lerp(h, -2.8, smoothstep(-1, 6, dx));
    // pier
    if (z > COAST.pierZ - 1.3 && z < COAST.pierZ + 1.3 && x < COAST.pierEndX && dx > -3) h = Math.max(h, 0.42);
    // causeway to the light
    if (z > COAST.lightZ - 1.3 && z < COAST.lightZ + 1.3 && x < COAST.lightX && dx > -3) h = Math.max(h, 0.5);
    const lr = Math.hypot(x - COAST.lightX, z - COAST.lightZ);
    if (lr < 7) h = lerp(h, 1.4, 1 - smoothstep(4.6, 7, lr));
    const il = Math.hypot(x - COAST.isletX, z - COAST.isletZ);
    if (il < 2.8) h = lerp(h, 0.5, 1 - smoothstep(1.4, 2.8, il));
  }

  // 8. Frostpeak Ridge (alpine pass in far West)
  const dFrost = Math.hypot((x + 138) * 0.85, (z + 22) * 0.95);
  const frostBlend = 1 - smoothstep(18, 42, dFrost);
  if (frostBlend > 0.001) {
    const alpine = 17.5 + fbm2(x * 0.05, z * 0.05, 3) * 8.5;
    h = lerp(h, alpine, smoothstep(0.06, 0.72, frostBlend));
  }

  // 9. The Ashen Wilds (Wilderness-inspired dark volcanic basin in Far North)
  const dWilds = Math.hypot((x - 32) * 0.82, (z + 150) * 0.95);
  const wildsBlend = 1 - smoothstep(24, 42, dWilds);
  if (wildsBlend > 0.001) {
    const crags = 2.6 + (fbm2(x * 0.045 + 3, z * 0.045 - 2, 3) - 0.5) * 5.2;
    h = lerp(h, crags, wildsBlend);
  }
  const dWildsKeep = Math.hypot(x - 32, z + 152);
  if (dWildsKeep < 16) {
    h = lerp(h, 3.0, 1 - smoothstep(9, 16, dWildsKeep));
  }

  // Flatten monster camp pads gently
  const camps: Array<[number, number, number]> = [
    [-24, 16, 2.2],
    [34, -26, 3.2],
    [-28, -36, 5.4],
  ];
  for (let i = 0; i < camps.length; i++) {
    const [cx, cz, ch] = camps[i];
    const dc = Math.hypot(x - cx, z - cz);
    const cb = 1 - smoothstep(6, 13, dc);
    h = lerp(h, ch, cb * 0.8);
  }

  return h;
}

export function designTerrainNormal(x: number, z: number): { x: number; y: number; z: number } {
  const eps = 0.55;
  const hL = designTerrainHeight(x - eps, z);
  const hR = designTerrainHeight(x + eps, z);
  const hD = designTerrainHeight(x, z - eps);
  const hU = designTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return { x: nx * inv, y: ny * inv, z: nz * inv };
}

export function designBiomeAt(x: number, z: number): BiomeId {
  if (x > POCKET_X) return 'village';
  const h = designTerrainHeight(x, z);
  if (h < WATER_Y + 0.08) return 'lake';
  const warp = (valueNoise2(x * 0.035 + 4, z * 0.035 - 7) - 0.5) * 22;
  if (x > 128) {
    if (Math.hypot(x - COAST.townX, z - COAST.townZ) < 12) return 'village';
    if (x > coastShoreX(z) - 13 || Math.hypot(x - COAST.lightX, z - COAST.lightZ) < 7) return 'shore';
  }
  if (Math.hypot((x - 114) * 0.85, (z - 72) * 0.9) < 48 + warp * 0.4 || (x > 74 + warp * 0.35 && z > 32 + warp * 0.3)) {
    return 'desert';
  }
  const dWilds = Math.hypot((x - 32) * 0.85, (z + 152) * 0.95);
  if (dWilds < 46 + warp * 0.5 || (z < -128 + warp * 0.4 && x > 4 + warp * 0.8)) {
    return 'wilds';
  }
  if (Math.hypot((x + 138) * 0.85, (z + 22) * 0.95) < 38 + warp * 0.45 || (h > 26 && x < -48 + warp)) {
    return 'snow';
  }
  if (Math.hypot((x + 104) * 0.9, (z + 76) * 0.9) < 34 + warp * 0.35) return 'swamp';
  if (h < WATER_Y + 0.72) return 'shore';
  if (Math.hypot(x - 26, z - 22) < 20 || Math.hypot(x + 6, z + 106) < 24) return 'village';
  if (Math.hypot(x - 48, z + 10) < 23 || Math.hypot(x - 108, z + 28) < 26) return 'canyon';
  if (h > 14.0) return 'peak';
  if (h > 8.2 || Math.hypot(x + 46, z + 22) < 23) return 'highland';
  return 'meadow';
}

export function designRegionName(x: number, z: number): string {
  if (x > POCKET_X) return pocketNameFn ? pocketNameFn(x, z) : 'Indoors';
  for (let i = 0; i < DESIGN_LANDMARKS.length; i++) {
    const lm = DESIGN_LANDMARKS[i];
    if (Math.hypot(x - lm.x, z - lm.z) <= lm.radius + 4) {
      return lm.name;
    }
  }
  const biome = designBiomeAt(x, z);
  switch (biome) {
    case 'desert':
      return 'Sunscorch Desert';
    case 'wilds':
      return 'The Ashen Wilds';
    case 'snow':
      return 'Frostpeak Ridge';
    case 'swamp':
      return 'The Gloaming Fen';
    case 'lake':
    case 'shore':
      return z > 30 ? 'Southern Sea Coast' : 'Azure Mirror Lake';
    case 'canyon':
      return x > 76 ? 'Dwarven Ore Quarry' : 'Emberstone Canyon';
    case 'highland':
    case 'peak':
      return 'Windcrest Highlands';
    case 'village':
      return z < -50 ? 'Highcrown Square' : 'Brackenford Keep';
    default:
      return 'The Whisperwood';
  }
}

// ---------------------------------------------------------------------------------------------
// THE WIDE WORLD: a continent about 4.5 km across. Hand-built regions (see layout.ts) are set
// into procedurally shaped land: meadows, forests, hills, high mountains, desert, marsh, badlands
// and mesas, linked by long roads and ringed by the open sea.
// ---------------------------------------------------------------------------------------------

export type LandKind = 'meadow' | 'plains' | 'forest' | 'hills' | 'alpine' | 'desert' | 'swamp' | 'wilds' | 'canyon';

interface BiomeSeed {
  x: number;
  z: number;
  kind: LandKind;
  name: string;
}

/** Biome seeds. The first ten sit on the hand-built regions so the land around each one matches it. */
export const BIOME_SEEDS: BiomeSeed[] = [
  { x: 8, z: -4, kind: 'meadow', name: 'The Whisperwood' },
  { x: -90, z: -780, kind: 'plains', name: 'The Crownlands' },
  { x: 300, z: -1430, kind: 'wilds', name: 'The Ashen Wilds' },
  { x: -830, z: 880, kind: 'meadow', name: 'The Tidewater Downs' },
  { x: 960, z: 700, kind: 'desert', name: 'Sunscorch Desert' },
  { x: 740, z: -250, kind: 'canyon', name: 'The Redrock Mesas' },
  { x: 1500, z: 40, kind: 'meadow', name: 'The Saltmarrow Coast' },
  { x: -560, z: 90, kind: 'forest', name: 'The Elderwood' },
  { x: -1180, z: -300, kind: 'alpine', name: 'Frostrise Peaks' },
  { x: -780, z: -720, kind: 'swamp', name: 'The Gloaming Fen' },
  // The wide wild lands between
  { x: -300, z: -330, kind: 'forest', name: 'The Thornwood' },
  { x: 380, z: 320, kind: 'forest', name: 'Hazelmere Forest' },
  { x: 320, z: -760, kind: 'hills', name: 'The Greyfang Hills' },
  { x: -260, z: 620, kind: 'hills', name: 'The Cobble Downs' },
  { x: -1060, z: 420, kind: 'forest', name: 'The Silverbirch Wood' },
  { x: -700, z: -1360, kind: 'alpine', name: 'The Rimeback Mountains' },
  { x: -1520, z: -720, kind: 'alpine', name: 'The Rimeback Mountains' },
  { x: -1560, z: 160, kind: 'alpine', name: 'The Westwall Peaks' },
  { x: 840, z: -1060, kind: 'canyon', name: 'The Cinder Badlands' },
  { x: 1160, z: -640, kind: 'forest', name: 'The Gullwind Pines' },
  { x: 200, z: 1060, kind: 'plains', name: 'The Amberfield Plains' },
  { x: 1380, z: 1060, kind: 'desert', name: 'The Glimmer Dunes' },
  { x: -380, z: 1260, kind: 'forest', name: 'The Fernhollow' },
  { x: 660, z: 1320, kind: 'hills', name: 'The Sunfold Hills' },
  { x: -120, z: -1220, kind: 'hills', name: 'The Northmarch Hills' },
  { x: 1120, z: 260, kind: 'plains', name: 'The Brinefield Meadows' },
  { x: -1320, z: 840, kind: 'forest', name: 'The Mossdeep Wood' },
  { x: 480, z: -480, kind: 'meadow', name: 'The Harrowfield' },
  { x: -480, z: -300, kind: 'meadow', name: 'The Owlbrook Vale' },
  { x: 620, z: 760, kind: 'plains', name: 'The Dusty Reach' },
  { x: 420, z: -1900, kind: 'wilds', name: 'The Ashen Wilds' },
  { x: -220, z: -1620, kind: 'alpine', name: 'The Northmarch Crags' },
];

/** How thickly each kind of land is wooded (0..1). */
export const FOREST_DENSITY: Record<LandKind, number> = {
  meadow: 0.34,
  plains: 0.1,
  forest: 1,
  hills: 0.4,
  alpine: 0.3,
  desert: 0.015,
  swamp: 0.5,
  wilds: 0.12,
  canyon: 0.05,
};

function ridged(x: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise2(x * freq + i * 19.1, z * freq - i * 7.3) * 2 - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

/** Large shape and fine detail for one kind of land. */
function kindHeight(kind: LandKind, x: number, z: number, out: { big: number; detail: number }): void {
  const small = valueNoise2(x * 0.031 + 5.2, z * 0.031 - 3.7) - 0.5;
  switch (kind) {
    case 'meadow':
      out.big = 2.6 + (fbm2(x * 0.0045 + 3.1, z * 0.0045 - 1.3, 3) - 0.5) * 16;
      out.detail = small * 2.2;
      return;
    case 'plains':
      out.big = 2.3 + (fbm2(x * 0.0038 + 9.1, z * 0.0038 + 2.3, 2) - 0.5) * 7;
      out.detail = small * 1.2;
      return;
    case 'forest':
      out.big = 3.2 + (fbm2(x * 0.005 - 4.4, z * 0.005 + 6.6, 3) - 0.5) * 21;
      out.detail = small * 2.4;
      return;
    case 'hills': {
      out.big = 5 + ridged(x * 0.0034 + 2.2, z * 0.0034 - 8.1, 3) * 38;
      out.detail = small * 2.8;
      return;
    }
    case 'alpine': {
      const r = ridged(x * 0.0027 - 1.7, z * 0.0027 + 3.9, 4);
      out.big = 10 + Math.pow(r, 1.45) * 128;
      out.detail = (fbm2(x * 0.02, z * 0.02, 2) - 0.5) * 7;
      return;
    }
    case 'desert':
      out.big = 3.4 + (fbm2(x * 0.0048 + 1.9, z * 0.0048 - 6.2, 2) - 0.5) * 10;
      out.detail = Math.sin(x * 0.045 + z * 0.026) * 2.1 + Math.cos(z * 0.041 - x * 0.019) * 1.5 + small;
      return;
    case 'swamp':
      out.big = 0.55 + (fbm2(x * 0.006 + 4.4, z * 0.006 + 4.4, 2) - 0.5) * 2.6;
      out.detail = (valueNoise2(x * 0.045, z * 0.045) - 0.47) * 1.9;
      return;
    case 'wilds':
      out.big = 4.5 + (fbm2(x * 0.0058 + 3.3, z * 0.0058 - 2.2, 3) - 0.5) * 26 + ridged(x * 0.004, z * 0.004, 2) * 12;
      out.detail = small * 3.4;
      return;
    case 'canyon': {
      const raw = (fbm2(x * 0.0062 - 7.7, z * 0.0062 + 1.1, 3) - 0.36) * 46;
      const step = 6;
      const k = raw / step;
      const fl = Math.floor(k);
      const stepped = (fl + smoothstep(0.72, 0.95, k - fl)) * step;
      out.big = 3 + Math.max(0, stepped);
      out.detail = small * 1.1;
      return;
    }
  }
}

/** Distance from the middle of the world to the coastline, by compass angle. */
export function shoreRadius(theta: number): number {
  let r =
    1900 +
    230 * Math.sin(2 * theta + 0.7) +
    150 * Math.sin(5 * theta + 2.1) +
    70 * Math.sin(11 * theta + 0.3) +
    35 * Math.sin(23 * theta + 1.7);
  // Keep the Saltmarrow Coast's beach where the town expects it
  const dE = angleDiff(0.027, theta);
  r = lerp(r, 1508 / Math.max(0.6, Math.cos(theta)), Math.exp(-Math.pow(dE / 0.14, 2)));
  // The Wizards' bay opens onto the south-western sea
  const dW = angleDiff(2.327, theta);
  r = lerp(r, 1255, Math.exp(-Math.pow(dW / 0.16, 2)));
  return r;
}

// ---- World roads --------------------------------------------------------------------------

/** Long roads between regions: [regionId, designX, designZ] ends (on the region's edge). */
/** Each end is a region id, with a design-map gate point, or alone to meet the region's edge. */
type RoadEnd = [string, number, number] | [string];
const ROAD_ROUTES: Array<{ a: RoadEnd; b: RoadEnd; via?: Array<[number, number]> }> = [
  // Paths joining the landmarks of the old starting valley
  { a: ['spire'], b: ['overlook'] },
  { a: ['spire'], b: ['brackenford'], via: [[250, 150]] },
  { a: ['spire'], b: ['lake'] },
  { a: ['spire'], b: ['windcrest'], via: [[-210, -60]] },
  { a: ['spire'], b: ['chimes'] },
  { a: ['chimes'], b: ['whisper'] },
  { a: ['brackenford'], b: ['ember'], via: [[480, 40]] },
  // The long roads
  { a: ['lake', -3.5, -78], b: ['highcrown', -4.5, -82], via: [[-60, -620]] },
  { a: ['highcrown', 10, -126], b: ['wilds', 16, -130], via: [[60, -1000], [180, -1240]] },
  { a: ['brackenford', 67, 41], b: ['desert', 72, 46], via: [[720, 500]] },
  { a: ['ember'], b: ['quarry', 86, -21], via: [[560, -270]] },
  { a: ['quarry', 128, -26], b: ['coast', 132, -6], via: [[980, -200], [1250, -60]] },
  { a: ['whisper'], b: ['circle', -70, 8], via: [[-400, 140]] },
  { a: ['circle', -87, -8], b: ['fen', -97.5, -50], via: [[-640, -260], [-740, -480]] },
  { a: ['overlook'], b: ['wizard', -66, 73.5], via: [[-300, 520], [-560, 700]] },
  { a: ['circle', -98, 4], b: ['frost', -112, -18], via: [[-820, 0], [-1030, -180]] },
  { a: ['highcrown', -28, -104], b: ['fen', -76, -78], via: [[-330, -800], [-560, -760]] },
  { a: ['desert', 138, 52], b: ['coast', 150, 24], via: [[1240, 520], [1420, 260]] },
  { a: ['windcrest'], b: ['circle', -78, -4] },
];

/** Where a road meets a region: its gate point, or the edge of the region facing `toward`. */
function roadEnd(e: RoadEnd, toward: [number, number]): [number, number] {
  const r = REGION_BY_ID[e[0]];
  if (e.length === 3) {
    const w = regionToWorld(r, e[1], e[2]);
    return [w.x, w.z];
  }
  const dx = toward[0] - r.wx;
  const dz = toward[1] - r.wz;
  const len = Math.hypot(dx, dz) || 1;
  return [r.wx + (dx / len) * worldR(r) * 0.82, r.wz + (dz / len) * worldR(r) * 0.82];
}

export const WORLD_ROADS: Array<Array<[number, number]>> = [];
const ROAD_SEGS: Array<[number, number, number, number]> = [];
const ROAD_CELL = 96;
const roadGrid = new Map<number, number[]>();
const cellKey = (cx: number, cz: number) => (cx + 1000) * 4096 + (cz + 1000);

function buildRoads(): void {
  for (let ri = 0; ri < ROAD_ROUTES.length; ri++) {
    const rt = ROAD_ROUTES[ri];
    const ra = REGION_BY_ID[rt.a[0]];
    const rb = REGION_BY_ID[rt.b[0]];
    const firstVia = rt.via?.[0] ?? [rb.wx, rb.wz];
    const lastVia = rt.via?.[rt.via.length - 1] ?? [ra.wx, ra.wz];
    const A = roadEnd(rt.a, firstVia);
    const B = roadEnd(rt.b, lastVia);
    const ctrl: Array<[number, number]> = [A, ...(rt.via ?? []), B];
    const pts: Array<[number, number]> = [];
    for (let k = 0; k < ctrl.length - 1; k++) {
      const [x0, z0] = ctrl[k];
      const [x1, z1] = ctrl[k + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.ceil(len / 42));
      const px = -(z1 - z0) / (len || 1);
      const pz = (x1 - x0) / (len || 1);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        // Gentle meanders, none at the ends so roads meet the towns cleanly
        const env = Math.sin(t * Math.PI);
        const wob =
          k === 0 && i === 0
            ? 0
            : (Math.sin(t * 6.1 + ri * 1.7 + k) * 0.6 + Math.sin(t * 13.3 + ri * 3.1) * 0.25) * Math.min(38, len * 0.05) * env;
        pts.push([x0 + (x1 - x0) * t + px * wob, z0 + (z1 - z0) * t + pz * wob]);
      }
    }
    pts.push(B);
    WORLD_ROADS.push(pts);
    for (let i = 0; i < pts.length - 1; i++) {
      ROAD_SEGS.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
    }
  }
  for (let si = 0; si < ROAD_SEGS.length; si++) indexRoadSeg(si);
}

function indexRoadSeg(si: number): void {
  const pad = 8;
  {
    const [ax, az, bx, bz] = ROAD_SEGS[si];
    const cx0 = Math.floor((Math.min(ax, bx) - pad) / ROAD_CELL);
    const cx1 = Math.floor((Math.max(ax, bx) + pad) / ROAD_CELL);
    const cz0 = Math.floor((Math.min(az, bz) - pad) / ROAD_CELL);
    const cz1 = Math.floor((Math.max(az, bz) + pad) / ROAD_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = cellKey(cx, cz);
        let list = roadGrid.get(key);
        if (!list) roadGrid.set(key, (list = []));
        list.push(si);
      }
    }
  }
}
buildRoads();

/** Town lanes: paved like roads, but not drawn on the map as long roads. Call at start-up. */
export function addLaneSegments(segs: Array<[number, number, number, number]>): void {
  for (const sg of segs) {
    ROAD_SEGS.push(sg);
    indexRoadSeg(ROAD_SEGS.length - 1);
  }
}

/** Distance to the nearest wide-world road (999 when none is close). */
export function worldRoadDistance(x: number, z: number): number {
  const list = roadGrid.get(cellKey(Math.floor(x / ROAD_CELL), Math.floor(z / ROAD_CELL)));
  if (!list) return 999;
  let minD = 999;
  for (let i = 0; i < list.length; i++) {
    const s = ROAD_SEGS[list[i]];
    const d = distToSegment(x, z, s[0], s[1], s[2], s[3]);
    if (d < minD) minD = d;
  }
  return minD;
}

function worldRoadFactor(x: number, z: number): number {
  const d = worldRoadDistance(x, z);
  return d > 6 ? 0 : 1 - smoothstep(2.1, 4.8, d);
}

// ---- Level pads (set by poiLayout.ts) ---------------------------------------------------------

export interface FlatPad {
  x: number;
  z: number;
  r: number;
  h: number;
  /** How far the levelling fades out past r (set by setFlatPads) */
  fall?: number;
}
const PAD_CELL = 128;
const padGrid = new Map<number, FlatPad[]>();
/** Register places where the land should be level (hamlets, camps...). Call once at start-up. */
export function setFlatPads(pads: FlatPad[]): void {
  padGrid.clear();
  for (const pd of pads) {
    pd.fall = pd.r > 60 ? pd.r * 0.3 : 18;
    const reach = pd.r + pd.fall;
    for (let cx = Math.floor((pd.x - reach) / PAD_CELL); cx <= Math.floor((pd.x + reach) / PAD_CELL); cx++)
      for (let cz = Math.floor((pd.z - reach) / PAD_CELL); cz <= Math.floor((pd.z + reach) / PAD_CELL); cz++) {
        const key = cellKey(cx, cz);
        let list = padGrid.get(key);
        if (!list) padGrid.set(key, (list = []));
        list.push(pd);
      }
  }
}

// ---- Base land ------------------------------------------------------------------------------

export interface LandSample {
  h: number;
  /** Strongest kind of land here */
  kind: LandKind;
  seed: number;
  /** 0..1, how wooded */
  forest: number;
  road: number;
  ocean: boolean;
}

const _kh = { big: 0, detail: 0 };
const _w: number[] = new Array(BIOME_SEEDS.length).fill(0);
const BLEND = 230;
/** Width of the gentle apron of land around each hand-built region */
const REGION_APRON = 190;
/** Ground height each region's apron settles to (about the height of the region's own edge) */
const REGION_PAD: Record<string, number> = {
  spire: 3.4,
  overlook: 4.5,
  brackenford: 2.2,
  windcrest: 3.6,
  ember: 3.6,
  lake: 2.4,
  whisper: 2.6,
  chimes: 2.4,
  highcrown: 3.2,
  wilds: 3,
  wizard: 1.6,
  desert: 3,
  quarry: 3.4,
  coast: 1.2,
  circle: 3,
  frost: 19,
  fen: 0.6,
};

/** The ground height the land settles to around a region. */
export function regionPadHeight(id: string): number {
  return REGION_PAD[id] ?? 3;
}

function sampleLand(x: number, z: number, out: LandSample): LandSample {
  // Warp so biome borders wander instead of making straight lines
  const wx = x + (fbm2(x * 0.0021 + 5.5, z * 0.0021 - 2.5, 2) - 0.5) * 520;
  const wz = z + (fbm2(x * 0.0021 - 8.5, z * 0.0021 + 3.5, 2) - 0.5) * 520;
  let dmin = Infinity;
  for (let i = 0; i < BIOME_SEEDS.length; i++) {
    const s = BIOME_SEEDS[i];
    const d = Math.hypot(wx - s.x, wz - s.z);
    _w[i] = d;
    if (d < dmin) dmin = d;
  }
  let sumW = 0;
  let big = 0;
  let detail = 0;
  let forest = 0;
  let bestW = -1;
  let best = 0;
  for (let i = 0; i < BIOME_SEEDS.length; i++) {
    const t = 1 - (_w[i] - dmin) / BLEND;
    if (t <= 0) {
      _w[i] = 0;
      continue;
    }
    const w = t * t;
    _w[i] = w;
    kindHeight(BIOME_SEEDS[i].kind, x, z, _kh);
    big += _kh.big * w;
    detail += _kh.detail * w;
    forest += FOREST_DENSITY[BIOME_SEEDS[i].kind] * w;
    sumW += w;
    if (w > bestW) {
      bestW = w;
      best = i;
    }
  }
  big /= sumW;
  detail /= sumW;
  forest /= sumW;

  // Lakes in the green lands
  const k = BIOME_SEEDS[best].kind;
  if (k === 'meadow' || k === 'forest' || k === 'plains' || k === 'hills' || k === 'swamp') {
    const L = fbm2(x * 0.0031 + 17.3, z * 0.0031 - 9.1, 2);
    // Only in low ground, so lakes never sit at the bottom of deep pits in the hills
    const lake = smoothstep(0.672, 0.715, L) * (1 - smoothstep(7, 14, big));
    if (lake > 0) {
      big = lerp(big, -3.2, lake);
      detail *= 1 - lake;
    }
  }

  // Settle the land into a broad apron around each hand-built region so it meets the region's
  // own ground gently instead of with a cliff
  for (let i = 0; i < REGIONS.length; i++) {
    const rg = REGIONS[i];
    const dx = x - rg.wx;
    const dz = z - rg.wz;
    const inner = worldR(rg) * 1.02;
    const outer = inner + REGION_APRON;
    if (Math.abs(dx) > outer || Math.abs(dz) > outer) continue;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= outer) continue;
    const f = 1 - smoothstep(inner, outer, d);
    const pad = REGION_PAD[rg.id] ?? 3;
    big = lerp(big, pad, f);
    detail *= 1 - f * 0.7;
  }

  // Roads smooth out the bumps and ride over water on causeways
  const road = worldRoadFactor(x, z);
  let h = big + detail * (1 - road * 0.92);
  if (road > 0) h = Math.max(h, lerp(h, 0.9, road));

  // Level ground for hamlets, farms, ruins and camps
  const pads = padGrid.get(cellKey(Math.floor(x / PAD_CELL), Math.floor(z / PAD_CELL)));
  if (pads) {
    for (let i = 0; i < pads.length; i++) {
      const pd = pads[i];
      const d = Math.hypot(x - pd.x, z - pd.z);
      const fall = pd.fall ?? 18;
      if (d < pd.r + fall) h = lerp(h, pd.h, 1 - smoothstep(pd.r, pd.r + fall, d));
    }
  }

  // The coast and the open sea
  const r = Math.hypot(x, z);
  const c = shoreRadius(Math.atan2(z, x)) - r;
  const shoreBase = c >= 0 ? 0.45 + c * 0.004 : Math.max(-16, 0.45 + c * 0.09);
  const tShore = smoothstep(0, 140, c);
  h = lerp(shoreBase, h, tShore);

  out.h = h;
  out.kind = k;
  out.seed = best;
  out.forest = forest * tShore;
  out.road = c > 0 ? road : 0;
  out.ocean = c < 0;
  return out;
}

const _ls: LandSample = { h: 0, kind: 'meadow', seed: 0, forest: 0, road: 0, ocean: false };

/** The wide-world land on its own, ignoring hand-built regions (for maps and far scenery). */
export function landAt(x: number, z: number): LandSample {
  return sampleLand(x, z, _ls);
}

// ---- Combined world queries -------------------------------------------------------------------

/** Ground height anywhere in the real world (regions, wide world, or pocket rooms). */
/**
 * How much of a region's design land shows at a world point. Besides fading out at the region's
 * edge, it fades where the design map belongs to a neighbouring region, so one region never
 * shows a neighbour's hills, plaza or lake around its rim.
 */
function regionWeight(reg: RegionDef, x: number, z: number): number {
  const w = rawRegionWeight(reg, x, z);
  if (w <= 0) return 0;
  const d = regionToDesign(reg, x, z);
  if (designRegion(d.x, d.z) === reg) return w;
  const self = Math.hypot(d.x - reg.cx, d.z - reg.cz) / reg.r;
  let best = Infinity;
  for (let i = 0; i < REGIONS.length; i++) {
    const o = REGIONS[i];
    if (o === reg) continue;
    const n = Math.hypot(d.x - o.cx, d.z - o.cz) / o.r;
    if (n < best) best = n;
  }
  return w * smoothstep(-0.3, 0, best - self);
}

/* Ground height as it is DRAWN. The streamed ground is a grid of flat triangles, so in hollows
   and on ridges it sits a little above or below the smooth height function. Everything that
   stands on the ground (Wren, the stag, foes, props, grass) asks this function, so it returns
   the height of the triangle under the point instead, from a cache of the grid's corner heights.
   That keeps feet on the visible surface instead of sinking into it. */
let groundStep = 0;
const groundCache = new Map<number, number>();

/** Called by the terrain streamer: size of one cell of the near ground grid (0 = smooth). */
export function setGroundGrid(step: number): void {
  if (step === groundStep) return;
  groundStep = step;
  groundCache.clear();
}

function gridCorner(i: number, j: number): number {
  const key = (i + 8192) * 16384 + (j + 8192);
  let h = groundCache.get(key);
  if (h === undefined) {
    if (groundCache.size > 250000) groundCache.clear();
    h = smoothTerrainHeight(i * groundStep, j * groundStep);
    groundCache.set(key, h);
  }
  return h;
}

export function getTerrainHeight(x: number, z: number): number {
  if (x > POCKET_X) return pocketFloorFn ? pocketFloorFn(x, z) : 0;
  if (groundStep <= 0) return smoothTerrainHeight(x, z);
  const gx = x / groundStep;
  const gz = z / groundStep;
  const i = Math.floor(gx);
  const j = Math.floor(gz);
  const u = gx - i;
  const v = gz - j;
  // same split as the ground mesh: triangles (a, c, b) and (b, c, d), diagonal b-c
  const hb = gridCorner(i + 1, j);
  const hc = gridCorner(i, j + 1);
  if (u + v <= 1) {
    const ha = gridCorner(i, j);
    return ha + u * (hb - ha) + v * (hc - ha);
  }
  const hd = gridCorner(i + 1, j + 1);
  return hd + (1 - u) * (hc - hd) + (1 - v) * (hb - hd);
}

/** The smooth height function the ground grid is sampled from. */
export function smoothTerrainHeight(x: number, z: number): number {
  if (x > POCKET_X) return pocketFloorFn ? pocketFloorFn(x, z) : 0;
  const reg = worldRegion(x, z);
  if (reg) {
    const w = regionWeight(reg, x, z);
    if (w >= 1) return designTerrainHeight(...dxz(reg, x, z));
    const base = sampleLand(x, z, _ls).h;
    if (w <= 0) return base;
    return lerp(base, designTerrainHeight(...dxz(reg, x, z)), w);
  }
  return sampleLand(x, z, _ls).h;
}

export function getTerrainNormal(x: number, z: number): { x: number; y: number; z: number } {
  const eps = 0.55;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return { x: nx * inv, y: ny * inv, z: nz * inv };
}

export function landBiome(s: LandSample): BiomeId {
  const h = s.h;
  if (h < WATER_Y + 0.08) return 'lake';
  if (s.kind === 'swamp') return 'swamp';
  if (h < WATER_Y + 0.75 && s.kind !== 'desert') return 'shore';
  switch (s.kind) {
    case 'desert':
      return 'desert';
    case 'wilds':
      return 'wilds';
    case 'canyon':
      return 'canyon';
    case 'alpine':
      return h > 58 ? 'snow' : h > 24 ? 'peak' : 'highland';
    case 'hills':
      return h > 36 ? 'peak' : 'highland';
    default:
      return h > 15 ? 'highland' : 'meadow';
  }
}

export function getBiomeAt(x: number, z: number): BiomeId {
  if (x > POCKET_X) return 'village';
  const reg = worldRegion(x, z);
  if (reg && regionWeight(reg, x, z) > 0.5) return designBiomeAt(...dxz(reg, x, z));
  const s = sampleLand(x, z, _ls);
  if (reg) s.h = getTerrainHeight(x, z);
  return landBiome(s);
}

export function getRoadFactor(x: number, z: number): number {
  if (x > POCKET_X) return 0;
  const reg = worldRegion(x, z);
  const wr = worldRoadFactor(x, z);
  if (reg) {
    const w = regionWeight(reg, x, z);
    if (w > 0) return Math.max(designRoadFactor(...dxz(reg, x, z)) * w, wr * (1 - w));
  }
  return wr;
}

/** Landmarks in the real world (fast travel, maps, region names). */
export const LANDMARKS: Landmark[] = DESIGN_LANDMARKS.map((lm) => {
  const p = toWorld(lm.x, lm.z);
  return { ...lm, x: p.x, z: p.z };
});

const TOWN_ZONES: Array<{ x: number; z: number; r: number; name: string }> = [];
/** The outer quarters of the big towns, so the banner names the town there. */
export function setTownZones(zones: Array<{ x: number; z: number; r: number; name: string }>): void {
  TOWN_ZONES.length = 0;
  TOWN_ZONES.push(...zones);
}

function dxz(reg: RegionDef, x: number, z: number): [number, number] {
  const d = regionToDesign(reg, x, z);
  return [d.x, d.z];
}

export function getRegionName(x: number, z: number): string {
  if (x > POCKET_X) return pocketNameFn ? pocketNameFn(x, z) : 'Indoors';
  for (let i = 0; i < LANDMARKS.length; i++) {
    const lm = LANDMARKS[i];
    if (Math.hypot(x - lm.x, z - lm.z) <= lm.radius + 4) return lm.name;
  }
  const reg = worldRegion(x, z);
  if (reg && regionWeight(reg, x, z) > 0.5) {
    const n = designRegionName(...dxz(reg, x, z));
    if (reg.id === 'brackenford') {
      // The town's river and fields, not the sea or the Spire next door on the design map
      if (n === 'Southern Sea Coast' || n === 'Azure Mirror Lake') return 'River Bracken';
      if (n !== 'Brackenford Keep') return 'Brackenford';
    }
    return n;
  }
  for (const t of TOWN_ZONES) if (Math.hypot(x - t.x, z - t.z) < t.r) return t.name;
  const s = sampleLand(x, z, _ls);
  if (s.ocean) return 'The Open Sea';
  if (s.h < WATER_Y) return 'A Quiet Lake';
  return BIOME_SEEDS[s.seed].name;
}

/** True inside a town, village or city (district zones and village/city landmarks), for music. */
export function isTownAt(x: number, z: number): boolean {
  for (const t of TOWN_ZONES) if (Math.hypot(x - t.x, z - t.z) < t.r) return true;
  for (let i = 0; i < LANDMARKS.length; i++) {
    const lm = LANDMARKS[i];
    if ((lm.kind === 'village' || lm.kind === 'city') && Math.hypot(x - lm.x, z - lm.z) <= lm.radius + 6) return true;
  }
  return false;
}

/** Name of the region a real-world point belongs to, if any (for quests and music). */
export function regionIdAt(x: number, z: number): string | null {
  const r: RegionDef | null = worldRegion(x, z);
  return r ? r.id : null;
}
export { REGIONS };

export interface WorldPoint {
  h: number;
  biome: BiomeId;
  road: number;
  /** 0..1 how wooded the wide-world land is here (0 inside hand-built regions) */
  forest: number;
  kind: LandKind;
  /** 0..1 how much of a hand-built region shows here */
  region: number;
  /** Design-map coordinates when inside a region (for region-specific colouring) */
  dx: number;
  dz: number;
}

/** Everything the terrain and flora builders need about one point, in one go. */
export function sampleWorldPoint(x: number, z: number, out: WorldPoint): WorldPoint {
  const reg = worldRegion(x, z);
  const w = reg ? regionWeight(reg, x, z) : 0;
  let land: LandSample | null = null;
  if (w < 1) land = sampleLand(x, z, _ls);
  if (reg && w > 0) {
    const dd = regionToDesign(reg, x, z);
    const dx = dd.x;
    const dz = dd.z;
    const dh = designTerrainHeight(dx, dz);
    out.h = land ? lerp(land.h, dh, w) : dh;
    out.dx = dx;
    out.dz = dz;
    out.road = Math.max(designRoadFactor(dx, dz) * w, land ? land.road * (1 - w) : 0);
    if (w > 0.5) out.biome = designBiomeAt(dx, dz);
    else {
      land!.h = out.h;
      out.biome = landBiome(land!);
    }
  } else {
    out.h = land!.h;
    out.dx = NaN;
    out.dz = NaN;
    out.road = land!.road;
    out.biome = landBiome(land!);
  }
  out.region = w;
  out.forest = land ? land.forest * (1 - w) : 0;
  out.kind = land ? land.kind : 'meadow';
  return out;
}
