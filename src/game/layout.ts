// The map of Gallowmark at full scale.
//
// Every town and area was first built on a small "design map" (about 380 m across).
// The old starting valley is split into its landmarks (spire, Brackenford, the shrine lands,
// the lake) so the start is no longer crowded.
// Each region keeps its hand-built layout from that design map, but is moved out to its own
// spot on a much larger continent (about 4.5 km across), so the land between them can be
// filled with forests, hills, roads, hamlets and ruins.
//
// Region content (buildings, quests, people) is written in design coordinates; toWorld()
// moves a design point to where it really is, and toDesign() goes back.

export interface RegionDef {
  id: string;
  name: string;
  /** Centre of the region on the design map */
  cx: number;
  cz: number;
  /** Radius of hand-built content on the design map */
  r: number;
  /** Where the centre sits in the real world */
  wx: number;
  wz: number;
  /** Spread: how much further apart things stand in the real world than on the design map
   * (buildings keep their size, only the gaps between them grow). Default 1. */
  s?: number;
}

export const REGIONS: RegionDef[] = [
  // The old starting valley, split into its landmarks so each has room around it
  { id: 'spire', name: 'The Whisperwood', cx: 0, cz: 2, r: 21, wx: 0, wz: 0 },
  { id: 'overlook', name: 'Awakening Overlook', cx: 0, cz: 45, r: 26, wx: -30, wz: 270 },
  { id: 'brackenford', name: 'Brackenford', cx: 36, cz: 26, r: 36, wx: 520, wz: 330, s: 1.8 },
  { id: 'windcrest', name: 'Windcrest Bluff', cx: -42, cz: -27, r: 27, wx: -420, wz: -170 },
  { id: 'ember', name: 'Emberstone Canyon', cx: 47, cz: -13, r: 23, wx: 400, wz: -230 },
  { id: 'lake', name: 'Azure Mirror Lake', cx: 2, cz: -54, r: 30, wx: -20, wz: -430 },
  { id: 'whisper', name: 'Whisperwood Camp', cx: -24, cz: 16, r: 11, wx: -260, wz: 180 },
  { id: 'chimes', name: 'Resonance Bells', cx: -7, cz: 23, r: 9, wx: -150, wz: 110 },
  { id: 'highcrown', name: 'Highcrown', cx: -6, cz: -106, r: 26, wx: -90, wz: -780 },
  { id: 'wilds', name: 'The Ashen Wilds', cx: 32, cz: -150, r: 32, wx: 300, wz: -1430 },
  { id: 'wizard', name: "Wizards' Sea Tower", cx: -96, cz: 96, r: 40, wx: -830, wz: 880 },
  { id: 'desert', name: 'Sunscorch Desert', cx: 106, cz: 66, r: 44, wx: 960, wz: 700 },
  { id: 'quarry', name: 'Dwarven Ore Quarry', cx: 108, cz: -28, r: 24, wx: 740, wz: -250 },
  { id: 'coast', name: 'The Saltmarrow Coast', cx: 162, cz: -2, r: 34, wx: 1500, wz: 40 },
  { id: 'circle', name: 'Druidic Stone Circle', cx: -84, cz: 6, r: 16, wx: -560, wz: 90 },
  { id: 'frost', name: 'Frostpeak Ridge', cx: -138, cz: -22, r: 32, wx: -1180, wz: -300 },
  { id: 'fen', name: 'The Gloaming Fen', cx: -104, cz: -80, r: 33, wx: -780, wz: -720 },
];

export const REGION_BY_ID: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

/** Inside this fraction of a region's radius the land is exactly the hand-built design land. */
export const REGION_CORE = 0.92;
/** Past this fraction the land is fully the wide-world land. */
export const REGION_EDGE = 1.32;

/** Interiors and dungeons live far out in the pocket strip; they are the same in both spaces. */
export const POCKET_X = 40000;

/** Design-map strips that belong to a particular region even though another centre is nearer. */
const OVERRIDES: Array<{ x0: number; x1: number; z0: number; z1: number; id: string }> = [
  // The low stone border ditch of the Ashen Wilds
  { x0: 10, x1: 120, z0: -125.5, z1: -123, id: 'wilds' },
  // The Stillstone socket puzzle: its boulder sits on the overlook, so the socket and its chest go there too
  { x0: 5, x1: 17.6, z0: 25, z1: 40, id: 'overlook' },
];

/** Which region a design-map point belongs to (always returns one, nearest if outside all). */
export function designRegion(x: number, z: number): RegionDef {
  for (let i = 0; i < OVERRIDES.length; i++) {
    const o = OVERRIDES[i];
    if (x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1) return REGION_BY_ID[o.id];
  }
  let best = REGIONS[0];
  let bestN = Infinity;
  for (let i = 0; i < REGIONS.length; i++) {
    const r = REGIONS[i];
    const n = Math.hypot(x - r.cx, z - r.cz) / r.r;
    if (n < bestN) {
      bestN = n;
      best = r;
    }
  }
  return best;
}

/** True if a design point is inside some region's hand-built radius. */
export function designInsideRegion(x: number, z: number, frac = 1): boolean {
  const r = designRegion(x, z);
  return Math.hypot(x - r.cx, z - r.cz) <= r.r * frac;
}

/** How much a region is spread out in the real world (1 = not at all). */
export function regionScale(r: RegionDef): number {
  return r.s ?? 1;
}

/** A region's radius in the real world. */
export function worldR(r: RegionDef): number {
  return r.r * (r.s ?? 1);
}

/** Design point -> real world, for a known region. */
export function regionToWorld(r: RegionDef, x: number, z: number): { x: number; z: number } {
  const s = r.s ?? 1;
  return { x: r.wx + (x - r.cx) * s, z: r.wz + (z - r.cz) * s };
}

/** Real world -> design point, for a known region. */
export function regionToDesign(r: RegionDef, x: number, z: number): { x: number; z: number } {
  const s = r.s ?? 1;
  return { x: r.cx + (x - r.wx) / s, z: r.cz + (z - r.wz) / s };
}

/** Move a design-map point to the real world. Pocket rooms are unchanged. */
export function toWorld(x: number, z: number): { x: number; z: number } {
  if (x > POCKET_X) return { x, z };
  return regionToWorld(designRegion(x, z), x, z);
}

/** The region whose real-world area contains this point (within REGION_EDGE), or null. */
export function worldRegion(x: number, z: number): RegionDef | null {
  for (let i = 0; i < REGIONS.length; i++) {
    const r = REGIONS[i];
    const dx = x - r.wx;
    const dz = z - r.wz;
    const lim = worldR(r) * REGION_EDGE;
    if (dx * dx + dz * dz < lim * lim) return r;
  }
  return null;
}

/** How much of the design land shows at this real-world point (1 inside the core, 0 outside). */
export function regionWeight(r: RegionDef, x: number, z: number): number {
  const d = Math.hypot(x - r.wx, z - r.wz) / worldR(r);
  if (d <= REGION_CORE) return 1;
  if (d >= REGION_EDGE) return 0;
  const t = (d - REGION_CORE) / (REGION_EDGE - REGION_CORE);
  return 1 - t * t * (3 - 2 * t);
}

/** Real world back to the design map. Null when the point is out in the wide world. */
export function toDesign(x: number, z: number): { x: number; z: number; region: RegionDef } | null {
  if (x > POCKET_X) return { x, z, region: REGIONS[0] };
  const r = worldRegion(x, z);
  if (!r) return null;
  const d = regionToDesign(r, x, z);
  return { x: d.x, z: d.z, region: r };
}
