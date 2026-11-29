// Weapons that wear out, wild ingredients and campfire cooking.
// Pure data + rules (no three.js) so it can be unit-tested and saved as plain JSON.

export type WeaponId = 'warden' | 'iron' | 'long' | 'spear' | 'ember' | 'club' | 'bone';
export type IngredientId = 'apple' | 'brightcap' | 'sunleaf' | 'emberpod' | 'mintleaf';
export type DishId = 'skewer' | 'stew' | 'sunbrew' | 'chili' | 'cooler' | 'feast';
export type BuffId = 'stamina' | 'warm' | 'cool' | 'might';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  kind: 'sword' | 'spear' | 'club';
  /** Damage multiplier on the sword's base hit */
  power: number;
  /** Extra reach in metres */
  reach: number;
  /** Swings that land before it breaks (0 = never breaks) */
  durability: number;
  /** Model node in wren.glb (Sword is the Warden's Blade) */
  model: string;
  blurb: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  warden: { id: 'warden', name: "Warden's Blade", kind: 'sword', power: 1, reach: 0, durability: 0, model: 'Sword', blurb: 'Your trusty blade. It never breaks, but it is no heavy hitter.' },
  iron: { id: 'iron', name: 'Iron Shortsword', kind: 'sword', power: 1.35, reach: 0, durability: 24, model: 'W_iron', blurb: 'Plain smithy work. Quick and dependable.' },
  long: { id: 'long', name: "Royal Guard's Longsword", kind: 'sword', power: 2.1, reach: 0.35, durability: 30, model: 'W_long', blurb: 'Carried by King Edric\'s guard. Long, heavy and keen.' },
  spear: { id: 'spear', name: "Hunter's Spear", kind: 'spear', power: 1.25, reach: 1.1, durability: 22, model: 'W_spear', blurb: 'Strikes from further away than any sword.' },
  ember: { id: 'ember', name: 'Emberforged Spear', kind: 'spear', power: 2.2, reach: 1.1, durability: 26, model: 'W_ember', blurb: 'Its head still glows from the forge. Long reach, big hits.' },
  club: { id: 'club', name: 'Oak Cudgel', kind: 'club', power: 1.6, reach: -0.15, durability: 16, model: 'W_club', blurb: 'Slow, but it knocks foes flat.' },
  bone: { id: 'bone', name: 'Gloom-bone Club', kind: 'club', power: 2.0, reach: -0.1, durability: 14, model: 'W_bone', blurb: 'Taken from the Gloom. Hits hard, splinters fast.' },
};

export const INGREDIENTS: Record<IngredientId, { name: string; blurb: string; model: string | null }> = {
  apple: { name: 'Wild Apple', blurb: 'Sweet and filling. Grows under orchard trees.', model: null },
  brightcap: { name: 'Brightcap', blurb: 'An orange mushroom from shady woods.', model: 'F_brightcap' },
  sunleaf: { name: 'Sunleaf', blurb: 'A golden herb from open meadows. Puts a spring in your step.', model: 'F_sunleaf' },
  emberpod: { name: 'Emberpod', blurb: 'A fiery pepper from dry, hot lands. Warms you right through.', model: 'F_emberpod' },
  mintleaf: { name: 'Mintleaf', blurb: 'A cool sprig from high, cold places. Keeps you fresh in the heat.', model: 'F_mintleaf' },
};

export interface DishDef {
  id: DishId;
  name: string;
  needs: Partial<Record<IngredientId, number>>;
  /** Half-hearts restored */
  heal: number;
  buff?: { id: BuffId; seconds: number };
  /** Instantly refill stamina */
  refill?: boolean;
  blurb: string;
}

export const DISHES: DishDef[] = [
  { id: 'skewer', name: 'Hearty Skewer', needs: { apple: 1 }, heal: 6, blurb: 'Restores 3 hearts.' },
  { id: 'stew', name: 'Brightcap Stew', needs: { brightcap: 2 }, heal: 8, refill: true, blurb: 'Restores 4 hearts and refills your stamina.' },
  { id: 'sunbrew', name: 'Sunleaf Brew', needs: { sunleaf: 1, apple: 1 }, heal: 4, buff: { id: 'stamina', seconds: 180 }, blurb: 'Restores 2 hearts. Stamina drains far slower for 3 minutes.' },
  { id: 'chili', name: 'Emberpod Chili', needs: { emberpod: 1, brightcap: 1 }, heal: 4, buff: { id: 'warm', seconds: 240 }, blurb: 'Restores 2 hearts. Keeps the cold away for 4 minutes.' },
  { id: 'cooler', name: 'Mintleaf Cooler', needs: { mintleaf: 1, apple: 1 }, heal: 4, buff: { id: 'cool', seconds: 240 }, blurb: 'Restores 2 hearts. Keeps the heat away for 4 minutes.' },
  { id: 'feast', name: "Warden's Feast", needs: { apple: 1, brightcap: 1, sunleaf: 1, emberpod: 1 }, heal: 14, buff: { id: 'might', seconds: 150 }, blurb: 'Restores 7 hearts. Your hits land harder for 2½ minutes.' },
];
export const DISH_BY_ID = Object.fromEntries(DISHES.map((d) => [d.id, d])) as Record<DishId, DishDef>;

export const MAX_WEAPONS = 6;

export interface HeldWeapon {
  id: WeaponId;
  /** Swings left (ignored for unbreakable ones) */
  dur: number;
}

export interface GearState {
  weapons: HeldWeapon[];
  equipped: number;
  pantry: Record<IngredientId, number>;
  dishes: Partial<Record<DishId, number>>;
  /** Seconds left on each food effect */
  buffs: Partial<Record<BuffId, number>>;
  /** Forage spots already picked (so they don't come straight back) */
  picked: string[];
}

export function createGear(): GearState {
  return {
    weapons: [{ id: 'warden', dur: 0 }],
    equipped: 0,
    pantry: { apple: 0, brightcap: 0, sunleaf: 0, emberpod: 0, mintleaf: 0 },
    dishes: {},
    buffs: {},
    picked: [],
  };
}

/** Read a saved gear block, tolerating anything missing or malformed. */
export function loadGear(raw: unknown): GearState {
  const g = createGear();
  if (!raw || typeof raw !== 'object') return g;
  const r = raw as Partial<GearState>;
  if (Array.isArray(r.weapons)) {
    const ws = r.weapons.filter((w) => w && typeof w.id === 'string' && w.id in WEAPONS).map((w) => ({ id: w.id, dur: Math.max(0, Number(w.dur) || 0) }));
    if (!ws.some((w) => w.id === 'warden')) ws.unshift({ id: 'warden', dur: 0 });
    g.weapons = ws.slice(0, MAX_WEAPONS);
  }
  g.equipped = Math.min(Math.max(0, Number(r.equipped) || 0), g.weapons.length - 1);
  if (r.pantry) for (const k of Object.keys(g.pantry) as IngredientId[]) g.pantry[k] = Math.max(0, Number(r.pantry[k]) || 0);
  if (r.dishes) for (const d of DISHES) if (r.dishes[d.id]) g.dishes[d.id] = Math.max(0, Number(r.dishes[d.id]) || 0);
  if (r.buffs) for (const k of ['stamina', 'warm', 'cool', 'might'] as BuffId[]) if (r.buffs[k]) g.buffs[k] = Math.max(0, Number(r.buffs[k]) || 0);
  if (Array.isArray(r.picked)) g.picked = r.picked.filter((p) => typeof p === 'string').slice(-400);
  return g;
}

export function equippedWeapon(g: GearState): WeaponDef {
  return WEAPONS[g.weapons[g.equipped]?.id ?? 'warden'];
}

/** Add a weapon. Returns false (and leaves the gear alone) when the pack is full. */
export function addWeapon(g: GearState, id: WeaponId): boolean {
  if (g.weapons.length >= MAX_WEAPONS) return false;
  g.weapons.push({ id, dur: WEAPONS[id].durability });
  return true;
}

/** Wear the equipped weapon by one landed swing. Returns what happened. */
export function wearWeapon(g: GearState): 'ok' | 'worn' | 'broke' {
  const w = g.weapons[g.equipped];
  if (!w) return 'ok';
  const def = WEAPONS[w.id];
  if (!def.durability) return 'ok';
  w.dur -= 1;
  if (w.dur <= 0) {
    g.weapons.splice(g.equipped, 1);
    // Switch to the strongest weapon left
    let best = 0;
    g.weapons.forEach((x, i) => {
      if (WEAPONS[x.id].power > WEAPONS[g.weapons[best].id].power) best = i;
    });
    g.equipped = best;
    return 'broke';
  }
  return w.dur === Math.ceil(def.durability * 0.2) ? 'worn' : 'ok';
}

export function dropWeapon(g: GearState, index: number): boolean {
  const w = g.weapons[index];
  if (!w || w.id === 'warden') return false;
  g.weapons.splice(index, 1);
  if (g.equipped >= g.weapons.length || g.equipped === index) g.equipped = 0;
  else if (g.equipped > index) g.equipped -= 1;
  return true;
}

export function canCook(g: GearState, d: DishDef, apples: number): boolean {
  for (const [k, n] of Object.entries(d.needs) as Array<[IngredientId, number]>) {
    const have = k === 'apple' ? apples : g.pantry[k];
    if (have < n) return false;
  }
  return true;
}

/** Cook a dish. Apples live in the main inventory, so the new apple count is returned. */
export function cook(g: GearState, id: DishId, apples: number): { ok: boolean; apples: number } {
  const d = DISH_BY_ID[id];
  if (!d || !canCook(g, d, apples)) return { ok: false, apples };
  for (const [k, n] of Object.entries(d.needs) as Array<[IngredientId, number]>) {
    if (k === 'apple') apples -= n;
    else g.pantry[k] -= n;
  }
  g.dishes[id] = (g.dishes[id] ?? 0) + 1;
  return { ok: true, apples };
}

/** Eat a dish: returns its effects, or null if there is none left. */
export function eat(g: GearState, id: DishId): DishDef | null {
  const n = g.dishes[id] ?? 0;
  if (n <= 0) return null;
  g.dishes[id] = n - 1;
  const d = DISH_BY_ID[id];
  if (d.buff) g.buffs[d.buff.id] = Math.max(g.buffs[d.buff.id] ?? 0, d.buff.seconds);
  return d;
}

export function tickBuffs(g: GearState, dt: number): void {
  for (const k of Object.keys(g.buffs) as BuffId[]) {
    const v = (g.buffs[k] ?? 0) - dt;
    if (v <= 0) delete g.buffs[k];
    else g.buffs[k] = v;
  }
}

/** Which weapon (if any) a defeated foe leaves behind. */
export function weaponDrop(kind: string, roll: number): WeaponId | null {
  const table: Record<string, Array<[WeaponId, number]>> = {
    gloom: [['bone', 0.35], ['club', 0.2]],
    rat: [['club', 0.25]],
    ratking: [['bone', 0.6], ['spear', 0.3]],
    knight: [['long', 0.35], ['iron', 0.35]],
    captain: [['long', 0.6], ['ember', 0.25]],
    royal: [['long', 0.45], ['spear', 0.45]],
    wraith: [['ember', 0.4]],
    crab: [['spear', 0.18]],
    beetle: [['iron', 0.15]],
    sentinel: [['ember', 1]],
  };
  let acc = 0;
  for (const [id, p] of table[kind] ?? []) {
    acc += p;
    if (roll < acc) return id;
  }
  return null;
}

/** What grows in a biome (one forage spot per cell; null = nothing here). */
export function forageFor(biome: string, h: number, roll: number): IngredientId | null {
  if (biome === 'desert' || biome === 'canyon') return roll < 0.5 ? 'emberpod' : null;
  if (biome === 'snow' || biome === 'peak' || h > 34) return roll < 0.5 ? 'mintleaf' : null;
  if (biome === 'swamp' || biome === 'wilds') return roll < 0.45 ? 'brightcap' : null;
  if (biome === 'highland') return roll < 0.3 ? 'mintleaf' : roll < 0.55 ? 'sunleaf' : null;
  if (biome === 'meadow' || biome === 'village' || biome === 'lake') return roll < 0.35 ? 'sunleaf' : roll < 0.6 ? 'brightcap' : null;
  if (biome === 'shore') return roll < 0.25 ? 'emberpod' : null;
  return null;
}
