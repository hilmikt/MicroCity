import { BRIDGE_COST, ROAD_COST, portrait } from '../data/buildings.ts';
import { MISSIONS } from '../data/missions.ts';
import { RESEARCH } from '../data/research.ts';
import { tileIndex } from '../data/world.ts';
import { button, h, icon, price } from './dom.ts';
import { challengePercent } from './Hud.ts';
import type { DrawerId, Ui } from './Ui.ts';

const TOOLS: readonly [id: DrawerId | 'roads', label: string, pic: string][] = [
  ['build', 'Build', 'build'], ['roads', 'Roads', 'road'], ['economy', 'Economy', 'chart'],
  ['research', 'Research', 'flask'], ['missions', 'Missions', 'scroll'], ['overview', 'City', 'city'],
];

/** Bottom toolbar. While a tool is active it is replaced by that tool's controls. */
export class ToolBar {
  readonly el: HTMLElement;
  private readonly ui: Ui;
  private readonly main: HTMLElement;
  private readonly mode: HTMLElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly badges = new Map<string, HTMLElement>();
  private info: HTMLElement | null = null;
  private confirm: HTMLButtonElement | null = null;
  private preview = '';

  constructor(ui: Ui) {
    this.ui = ui;
    this.main = h('nav', { class: 'tools', 'aria-label': 'City tools' });
    for (const [id, label, pic] of TOOLS) {
      const badge = h('span', { class: 'badge', hidden: true });
      const b = h('button', { type: 'button', class: `tool tool-${id}`, 'aria-label': label, onclick: () => (id === 'roads' ? ui.game.setMode({ kind: 'road' }) : ui.toggle(id)) }, icon(pic), h('span', {}, label), badge);
      this.buttons.set(id, b);
      this.badges.set(id, badge);
      this.main.append(b);
    }
    this.mode = h('div', { class: 'mode-bar', hidden: true });
    this.el = h('footer', { class: 'bottom' }, this.mode, this.main);
  }

  refresh(): void {
    for (const [id, b] of this.buttons) b.setAttribute('aria-pressed', String(this.ui.openPanel === id));
    const city = this.ui.game.city;
    if (!city) return;
    const set = (id: string, n: number, unit = ''): void => {
      const el = this.badges.get(id) as HTMLElement;
      el.hidden = n === 0;
      const t = n + unit;
      if (el.textContent !== t) el.textContent = t;
    };
    if (city.challenge) set('missions', city.state.finished ? 0 : challengePercent(city), '%');
    else set('missions', MISSIONS.reduce((n, m) => n + Number(city.state.missionsDone.includes(m.id) && !city.state.missionsClaimed.includes(m.id)), 0));
    set('research', RESEARCH.reduce((n, r) => n + Number(city.canResearch(r).ok), 0));
    this.refreshMode();
  }

  modeChanged(): void {
    const { game } = this.ui;
    const m = game.scene.mode;
    this.main.hidden = m.kind !== 'view';
    this.mode.hidden = m.kind === 'view';
    this.info = null;
    this.confirm = null;
    this.preview = '';
    if (m.kind === 'view') { this.mode.replaceChildren(); return; }
    this.info = h('div', { class: 'mode-info' });
    const done = button('Done', () => game.setMode({ kind: 'view' }), { icon: 'close', class: 'grey' });
    if (m.kind === 'place') {
      this.confirm = button('Build', () => game.confirmPlacement(), { icon: 'check', class: 'green' });
      this.confirm.dataset['quiet'] = '1';
      const turn = button('Turn', () => game.rotateGhost(), { icon: 'rotate', class: 'blue' });
      turn.dataset['quiet'] = '1';
      this.mode.replaceChildren(h('div', { class: 'mode-title' }, this.ui.picture(portrait(m.def), 56, 48), this.info), h('div', { class: 'mode-actions' }, done, turn, this.confirm));
    } else {
      const pick = (kind: 'road' | 'unroad', label: string, pic: string): HTMLButtonElement => {
        const b = button(label, () => game.setMode({ kind }), { icon: pic, class: m.kind === kind ? 'gold' : 'blue' });
        b.setAttribute('aria-pressed', String(m.kind === kind));
        return b;
      };
      this.mode.replaceChildren(h('div', { class: 'mode-title' }, icon(m.kind === 'road' ? 'road' : 'trash'), this.info), h('div', { class: 'mode-actions' }, done, pick('road', 'Lay', 'road'), pick('unroad', 'Remove', 'trash')));
    }
    this.refreshMode();
  }

  roadPreview(tiles: { x: number; y: number }[], remove: boolean): void {
    const city = this.ui.game.city;
    if (!city || tiles.length === 0) this.preview = '';
    else if (remove) {
      const n = tiles.filter((t) => city.grid.road[tileIndex(t.x, t.y)]).length;
      this.preview = `Remove ${n} ${n === 1 ? 'tile' : 'tiles'}`;
    } else {
      const good = tiles.filter((t) => city.canRoad(t.x, t.y).ok);
      const wet = good.filter((t) => city.map.terrain[tileIndex(t.x, t.y)] === 'water').length;
      this.preview = `${good.length} ${good.length === 1 ? 'tile' : 'tiles'}${wet ? `, ${wet} on a bridge` : ''}: ${price(good.reduce((n, t) => n + city.roadCost(t.x, t.y), 0))}`;
    }
    this.refreshMode();
  }

  refreshMode(): void {
    const { game } = this.ui;
    const m = game.scene?.mode;
    const city = game.city;
    if (!m || m.kind === 'view' || !this.info || !city) return;
    let title: string;
    let line: string;
    let bad = false;
    if (m.kind === 'place') {
      const spot = city.canPlace(m.def, m.x, m.y, m.rot);
      const cost = city.priceAt(m.def, m.x, m.y, m.rot);
      const clearing = cost - city.priceOf(m.def);
      const afford = city.state.treasury >= cost;
      bad = !spot.ok || !afford;
      title = `${m.def.name} ${price(cost)}`;
      const land = game.landBonus(m.def.id, m.x, m.y, m.rot);
      const gains = spot.ok ? city.combosAt(m.def, m.x, m.y, m.rot).map((c) => `${c.name} +${Math.round(c.bonus * 100)}%`) : [];
      if (Math.abs(land - 1) > 0.001) gains.unshift(`${land > 1 ? 'Land bonus +' : 'Poor land '}${Math.round((land - 1) * 100)}%`);
      if (spot.ok && city.grantsRequest(m.def, m.x, m.y, m.rot)) gains.unshift('Grants the request');
      const bonus = gains.slice(0, 2).join(', ');
      line = !spot.ok ? spot.reason : !afford ? 'Not enough money.' : bonus || (clearing > 0 ? `Includes ${price(clearing)} to clear the land` : 'Good spot');
      this.confirm?.setAttribute('aria-disabled', String(bad));
    } else {
      title = m.kind === 'road' ? `Roads ${price(ROAD_COST)} a tile` : 'Remove roads';
      line = this.preview || (m.kind === 'road' ? `Drag to lay. Bridges cost ${price(BRIDGE_COST)} a tile.` : 'Tap or drag over roads.');
    }
    const key = `${title}|${line}|${bad}`;
    if (this.info.dataset['key'] === key) return;
    this.info.dataset['key'] = key;
    this.info.replaceChildren(h('b', {}, title), h('small', { class: bad ? 'bad' : '' }, line));
  }
}
