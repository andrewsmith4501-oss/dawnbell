import { describe, expect, it } from 'vitest';
import { addWeapon, cook, createGear, eat, equippedWeapon, loadGear, wearWeapon, WEAPONS, MAX_WEAPONS, tickBuffs, dropWeapon } from './gear';

describe('gear', () => {
  it('starts with the unbreakable Warden blade', () => {
    const g = createGear();
    expect(equippedWeapon(g).id).toBe('warden');
    for (let i = 0; i < 100; i++) expect(wearWeapon(g)).toBe('ok');
  });

  it('wears out and breaks a found weapon, then falls back', () => {
    const g = createGear();
    addWeapon(g, 'club');
    g.equipped = 1;
    let res = 'ok';
    let warned = false;
    for (let i = 0; i < WEAPONS.club.durability; i++) {
      res = wearWeapon(g);
      if (res === 'worn') warned = true;
    }
    expect(warned).toBe(true);
    expect(res).toBe('broke');
    expect(g.weapons.length).toBe(1);
    expect(equippedWeapon(g).id).toBe('warden');
  });

  it('caps the pack and keeps the Warden blade', () => {
    const g = createGear();
    for (let i = 0; i < 10; i++) addWeapon(g, 'iron');
    expect(g.weapons.length).toBe(MAX_WEAPONS);
    expect(dropWeapon(g, 0)).toBe(false);
    expect(dropWeapon(g, 2)).toBe(true);
  });

  it('cooks with apples from the main inventory and applies buffs', () => {
    const g = createGear();
    g.pantry.sunleaf = 1;
    expect(cook(g, 'sunbrew', 0).ok).toBe(false);
    const r = cook(g, 'sunbrew', 2);
    expect(r).toEqual({ ok: true, apples: 1 });
    expect(g.pantry.sunleaf).toBe(0);
    const d = eat(g, 'sunbrew');
    expect(d?.heal).toBe(4);
    expect(g.buffs.stamina).toBe(180);
    tickBuffs(g, 200);
    expect(g.buffs.stamina).toBeUndefined();
  });

  it('loads junk safely', () => {
    const g = loadGear({ weapons: [{ id: 'nope', dur: 3 }, { id: 'spear', dur: 5 }], equipped: 9, pantry: { brightcap: 'x' } });
    expect(g.weapons.map((w) => w.id)).toEqual(['warden', 'spear']);
    expect(g.equipped).toBe(1);
    expect(g.pantry.brightcap).toBe(0);
  });
});
