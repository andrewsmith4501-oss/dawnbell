// The satchel: weapons (equip / drop), food (eat) and, at a campfire pot, cooking.
// Self-contained DOM overlay plus a small always-on chip showing the weapon in hand,
// how worn it is, and any food effects running.
import {
  DISHES,
  INGREDIENTS,
  WEAPONS,
  canCook,
  type BuffId,
  type DishId,
  type GearState,
  type IngredientId,
} from '../game/gear';

export interface SatchelHost {
  gear(): GearState;
  apples(): number;
  meals(): number;
  canOpen(): boolean;
  cook(id: DishId): void;
  eat(id: DishId | 'meal' | 'apple'): void;
  equip(index: number): void;
  drop(index: number): void;
  opened(open: boolean): void;
}

const BUFF_LABEL: Record<BuffId, [string, string]> = {
  stamina: ['Sunleaf vigour', '#ffd84a'],
  warm: ['Warm', '#ff8a4a'],
  cool: ['Cool', '#6ee0d0'],
  might: ['Might', '#ff5a6a'],
};

const KIND_ICON: Record<string, string> = {
  sword: '<path d="M5 19l3-3M7 15l2 2M8.5 15.5L19 5V3h-2L6.5 13.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  spear: '<path d="M4 20L17 7M15 5l4-1-1 4-3 1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  club: '<path d="M5 19l6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="15" cy="9" rx="4.2" ry="5.5" transform="rotate(45 15 9)" fill="currentColor"/>',
};

function svg(inner: string, size = 18): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${inner}</svg>`;
}

export class Satchel {
  private root: HTMLDivElement;
  private chip: HTMLDivElement;
  private open_ = false;
  private atFire = false;
  private tab: 'pack' | 'cook' = 'pack';
  private tempEdge: HTMLDivElement;
  /** Temperature Wren feels (-2 freezing .. 2 scorching) and whether food/fire protects her */
  temp = { level: 0, safe: false };

  constructor(private host: SatchelHost) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root = document.createElement('div');
    this.root.className = 'satchel';
    this.root.hidden = true;
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.chip = document.createElement('div');
    this.chip.className = 'gear-chip';
    this.chip.hidden = true;
    this.chip.addEventListener('click', () => this.toggle());
    const mount = document.getElementById('ui-mount') ?? document.body;
    this.tempEdge = document.createElement('div');
    this.tempEdge.className = 'temp-edge';
    mount.appendChild(this.tempEdge);
    mount.appendChild(this.root);
    mount.appendChild(this.chip);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB' && !e.repeat) {
        if (this.open_) this.close();
        else if (this.host.canOpen()) this.open('pack', false);
      } else if (this.open_ && (e.code === 'Escape' || e.code === 'KeyE')) {
        e.stopImmediatePropagation();
        this.close();
      }
    }, true);
    this.addHudButton();
  }

  get isOpen(): boolean {
    return this.open_;
  }

  private addHudButton(): void {
    const tryAdd = () => {
      const bar = document.querySelector('.hud-top-right');
      if (!bar) return false;
      if (bar.querySelector('#btn-satchel')) return true;
      const b = document.createElement('button');
      b.id = 'btn-satchel';
      b.className = 'icon-btn';
      b.tabIndex = -1;
      b.title = 'Satchel (B)';
      b.setAttribute('aria-label', 'Satchel');
      b.innerHTML = svg('<path d="M6 8h12l1 11a1 1 0 01-1 1H6a1 1 0 01-1-1L6 8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 016 0v2M9 12h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>', 19);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggle();
      });
      const journal = bar.querySelector('#btn-journal');
      bar.insertBefore(b, journal ?? bar.firstChild);
      return true;
    };
    if (!tryAdd()) {
      const t = setInterval(() => {
        if (tryAdd()) clearInterval(t);
      }, 500);
    }
  }

  toggle(): void {
    if (this.open_) this.close();
    else if (this.host.canOpen()) this.open('pack', false);
  }

  open(tab: 'pack' | 'cook', atFire: boolean): void {
    this.tab = tab;
    this.atFire = atFire;
    this.open_ = true;
    this.root.hidden = false;
    this.host.opened(true);
    this.render();
  }

  close(): void {
    if (!this.open_) return;
    this.open_ = false;
    this.root.hidden = true;
    this.host.opened(false);
  }

  /** Update the always-on weapon chip (call from the HUD tick). */
  updateChip(show: boolean): void {
    this.chip.hidden = !show;
    const t = this.temp.level;
    const harsh = show && t !== 0 && !this.temp.safe;
    this.tempEdge.style.opacity = harsh ? String(0.35 + Math.abs(t) * 0.25) : '0';
    this.tempEdge.dataset.kind = t < 0 ? 'cold' : 'hot';
    if (!show) return;
    const g = this.host.gear();
    const w = g.weapons[g.equipped];
    const def = WEAPONS[w?.id ?? 'warden'];
    const frac = def.durability ? Math.max(0, w.dur / def.durability) : 1;
    const col = frac > 0.5 ? '#7ed86a' : frac > 0.2 ? '#f0c65a' : '#e64a45';
    const buffs = (Object.keys(g.buffs) as BuffId[])
      .map((b) => `<span class="gear-buff" style="--c:${BUFF_LABEL[b][1]}">${BUFF_LABEL[b][0]} ${fmt(g.buffs[b] ?? 0)}</span>`)
      .join('');
    const html =
      `<div class="gear-weapon">${svg(KIND_ICON[def.kind])}<span>${def.name}</span></div>` +
      (def.durability ? `<div class="gear-bar"><i style="width:${(frac * 100).toFixed(0)}%;background:${col}"></i></div>` : '') +
      buffs +
      (t !== 0
        ? `<span class="gear-buff" style="--c:${t < 0 ? '#9ad8ff' : '#ffae6a'}">${['Freezing', 'Cold', '', 'Hot', 'Scorching'][t + 2]}${this.temp.safe ? ' (protected)' : ''}</span>`
        : '');
    if (this.chip.innerHTML !== html) this.chip.innerHTML = html;
  }

  render(): void {
    if (!this.open_) return;
    const g = this.host.gear();
    const apples = this.host.apples();
    const tabs = `<div class="sat-tabs">
      <button data-tab="pack" class="${this.tab === 'pack' ? 'on' : ''}">Satchel</button>
      <button data-tab="cook" class="${this.tab === 'cook' ? 'on' : ''}">${this.atFire ? 'Cook' : 'Recipes'}</button>
      <button data-close="1" class="sat-x" aria-label="Close">✕</button></div>`;
    let body = '';
    if (this.tab === 'pack') {
      const weapons = g.weapons
        .map((w, i) => {
          const d = WEAPONS[w.id];
          const frac = d.durability ? w.dur / d.durability : 1;
          const col = frac > 0.5 ? '#7ed86a' : frac > 0.2 ? '#f0c65a' : '#e64a45';
          return `<div class="sat-row ${i === g.equipped ? 'eq' : ''}">
            <div class="sat-ico">${svg(KIND_ICON[d.kind], 22)}</div>
            <div class="sat-main"><b>${d.name}</b><small>${d.blurb}</small>
              <div class="sat-stats">Power ${d.power.toFixed(1)}× · ${d.kind}${d.durability ? ` · <span style="color:${col}">${w.dur}/${d.durability} swings left</span>` : ' · never breaks'}</div></div>
            <div class="sat-acts">${i === g.equipped ? '<span class="sat-tag">In hand</span>' : `<button data-equip="${i}">Equip</button>`}
              ${w.id !== 'warden' ? `<button class="ghost" data-drop="${i}">Drop</button>` : ''}</div></div>`;
        })
        .join('');
      const food: string[] = [];
      if (this.host.meals() > 0) food.push(this.foodRow('meal', 'Hearty Skewer', this.host.meals(), 'Restores 3 hearts.'));
      for (const d of DISHES) {
        if (d.id === 'skewer') continue;
        const n = g.dishes[d.id] ?? 0;
        if (n > 0) food.push(this.foodRow(d.id, d.name, n, d.blurb));
      }
      if (apples > 0) food.push(this.foodRow('apple', 'Wild Apple', apples, 'Restores 1 heart. Better cooked!'));
      const pantry = (Object.keys(INGREDIENTS) as IngredientId[])
        .map((k) => `<span class="sat-ing"><b>${k === 'apple' ? apples : g.pantry[k]}</b> ${INGREDIENTS[k].name}</span>`)
        .join('');
      body = `<h3>Weapons <small>${g.weapons.length}/6</small></h3>${weapons}
        <h3>Food</h3>${food.join('') || '<p class="sat-empty">Nothing to eat. Cook ingredients at a campfire pot.</p>'}
        <h3>Ingredients</h3><div class="sat-pantry">${pantry}</div>`;
    } else {
      body = `<p class="sat-hint">${this.atFire ? 'Pick a recipe to cook over the fire.' : 'Find a campfire with a cooking pot to cook these.'}</p>` +
        DISHES.map((d) => {
          const can = canCook(g, d, apples);
          const needs = (Object.entries(d.needs) as Array<[IngredientId, number]>)
            .map(([k, n]) => {
              const have = k === 'apple' ? apples : g.pantry[k];
              return `<span class="${have >= n ? 'ok' : 'no'}">${n} ${INGREDIENTS[k].name}</span>`;
            })
            .join(' + ');
          return `<div class="sat-row"><div class="sat-main"><b>${d.name}</b><small>${d.blurb}</small><div class="sat-stats">${needs}</div></div>
            <div class="sat-acts">${this.atFire ? `<button data-cook="${d.id}" ${can ? '' : 'disabled'}>Cook</button>` : ''}</div></div>`;
        }).join('');
    }
    this.root.innerHTML = `<div class="sat-panel">${tabs}<div class="sat-body">${body}</div>
      <div class="sat-foot">B or ✕ to close${this.atFire ? '' : ' · H eats the best healing food'}</div></div>`;
  }

  private foodRow(id: string, name: string, n: number, blurb: string): string {
    return `<div class="sat-row"><div class="sat-main"><b>${name} <span class="sat-n">×${n}</span></b><small>${blurb}</small></div>
      <div class="sat-acts"><button data-eat="${id}">Eat</button></div></div>`;
  }

  private onClick(e: Event): void {
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!t) {
      if (e.target === this.root) this.close();
      return;
    }
    const d = t.dataset;
    if (d.close) return this.close();
    if (d.tab) this.tab = d.tab as 'pack' | 'cook';
    else if (d.equip) this.host.equip(Number(d.equip));
    else if (d.drop) this.host.drop(Number(d.drop));
    else if (d.eat) this.host.eat(d.eat as DishId);
    else if (d.cook) this.host.cook(d.cook as DishId);
    this.render();
  }
}

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

const CSS = `
.satchel{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:rgba(6,8,10,.45);pointer-events:auto;font-family:var(--body)}
.sat-panel{width:min(560px,94vw);max-height:min(86vh,640px);display:flex;flex-direction:column;background:var(--wood-panel);border:2px solid rgba(240,198,90,.6);border-radius:12px;color:var(--ink);box-shadow:0 10px 40px rgba(0,0,0,.6)}
.sat-tabs{display:flex;gap:6px;padding:10px 10px 0}
.sat-tabs button{font-family:var(--display);font-size:15px;padding:7px 14px;border-radius:8px 8px 0 0;border:2px solid rgba(240,198,90,.35);border-bottom:none;background:transparent;color:var(--ink-dim)}
.sat-tabs button.on{background:rgba(240,198,90,.14);color:var(--gold);border-color:var(--gold)}
.sat-tabs .sat-x{margin-left:auto;border-radius:8px;border:2px solid rgba(240,198,90,.35);min-width:40px}
.sat-body{overflow:auto;padding:4px 14px 10px;border-top:2px solid rgba(240,198,90,.35)}
.sat-body h3{font-family:var(--display);color:var(--gold);font-size:15px;margin:14px 0 6px;letter-spacing:.04em}
.sat-body h3 small{color:var(--ink-dim);font-size:12px}
.sat-row{display:flex;align-items:center;gap:10px;padding:8px;border-radius:8px;background:rgba(255,255,255,.04);margin-bottom:6px}
.sat-row.eq{outline:2px solid rgba(240,198,90,.7);background:rgba(240,198,90,.08)}
.sat-ico{width:34px;height:34px;display:grid;place-items:center;border-radius:8px;background:rgba(0,0,0,.35);color:var(--gold)}
.sat-main{flex:1;min-width:0}
.sat-main b{display:block;font-size:14px}
.sat-main small{display:block;color:var(--ink-dim);font-size:12px;line-height:1.35}
.sat-stats{font-size:12px;margin-top:3px;color:var(--ink-dim)}
.sat-stats .ok{color:#9ae08a}.sat-stats .no{color:#e88a7a}
.sat-n{color:var(--gold);font-weight:600}
.sat-acts{display:flex;flex-direction:column;gap:5px;align-items:stretch}
.sat-acts button{font-family:var(--display);font-size:14px;padding:6px 12px;border-radius:7px;border:2px solid var(--gold);background:rgba(240,198,90,.18);color:var(--ink);min-width:70px;min-height:34px}
.sat-acts button.ghost{border-color:rgba(240,198,90,.35);background:transparent;color:var(--ink-dim)}
.sat-acts button:disabled{opacity:.4}
.sat-tag{font-size:12px;color:var(--gold);text-align:center}
.sat-pantry{display:flex;flex-wrap:wrap;gap:6px}
.sat-ing{font-size:13px;padding:5px 9px;border-radius:999px;background:rgba(255,255,255,.06)}
.sat-ing b{color:var(--gold)}
.sat-empty,.sat-hint{color:var(--ink-dim);font-size:13px;margin:10px 0}
.sat-foot{font-size:12px;color:var(--ink-dim);padding:6px 14px 10px;text-align:right}
.gear-chip{position:absolute;left:calc(18px + env(safe-area-inset-left,0px));bottom:calc(132px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:4px;padding:6px 9px;border-radius:8px;background:var(--wood-soft);border:2px solid rgba(240,198,90,.45);color:var(--ink);font-family:var(--body);font-size:12px;pointer-events:auto;max-width:210px;cursor:pointer}
.gear-weapon{display:flex;align-items:center;gap:6px;font-weight:600;color:var(--gold)}
.gear-weapon span{color:var(--ink)}
.gear-bar{height:5px;border-radius:3px;background:rgba(0,0,0,.5);overflow:hidden}
.gear-bar i{display:block;height:100%}
.gear-buff{font-size:11px;color:var(--c)}
.temp-edge{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity 1.2s;z-index:5}
.temp-edge[data-kind=cold]{background:radial-gradient(ellipse at center,transparent 55%,rgba(160,210,255,.55) 100%)}
.temp-edge[data-kind=hot]{background:radial-gradient(ellipse at center,transparent 55%,rgba(255,140,60,.45) 100%)}
@media (max-height:500px){.gear-chip{bottom:auto;top:calc(56px + env(safe-area-inset-top,0px));left:calc(10px + env(safe-area-inset-left,0px));font-size:11px;padding:4px 7px}.sat-panel{max-height:92vh}}
`;
