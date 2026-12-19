import { BUILDINGS, CATEGORIES } from '../../data/buildings.ts';
import type { BuildingDef } from '../../data/types.ts';
import { City } from '../../sim/City.ts';
import { duration, h, icon, price } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

const PLAYER = BUILDINGS.filter((b) => !b.unique);

export function catalogue(ui: Ui): Panel {
  const city = ui.game.city as City;
  const list = (): BuildingDef[] => PLAYER.filter((b) => b.category === ui.tab.build);
  const card = (def: BuildingDef): HTMLElement => {
    const locked = city.lockReason(def);
    const cost = city.priceOf(def);
    const poor = city.state.treasury < cost;
    const pick = (): void => {
      if (locked) { ui.toast(locked, 'info', 'lock'); return; }
      if (poor) { ui.game.attempt({ ok: false, reason: `${def.name} costs ${price(cost)}.` }); return; }
      ui.game.startPlacing(def);
    };
    return h('button', { type: 'button', class: `card ${locked ? 'locked' : poor ? 'poor' : ''}`, 'data-id': `card-${def.id}`, onclick: pick, 'aria-label': `${def.name}, ${locked ?? price(cost)}` },
      h('span', { class: 'card-pic' }, ui.picture(`${def.sprite}_1_0`, 92, 72), h('span', { class: 'size' }, `${def.size[0]}x${def.size[1]}`), locked ? h('span', { class: 'card-lock' }, icon('lock')) : null),
      h('span', { class: 'card-text' },
        h('b', {}, def.name),
        locked ? h('small', { class: 'why' }, locked) : h('span', { class: 'cost' }, icon('coin', 1), price(cost)),
        h('small', {}, City.preview(def).slice(0, 3).map((r) => h('span', { class: 'fact' }, `${r.label} ${r.value}`))),
        locked ? null : h('small', { class: 'dim' }, `Builds in ${duration(def.buildHours)}. Upkeep ${price(def.maintenance)} a day`)));
  };
  return {
    id: 'build', title: 'Build', icon: 'build',
    key: () => `${ui.tab.build}|${city.state.stage}|${city.state.research.length}|${list().map((d) => Number(city.state.treasury >= city.priceOf(d))).join('')}|${city.state.modifiers.length}`,
    render: () => [
      h('div', { class: 'tabs', role: 'tablist' }, CATEGORIES.map((c) => h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(c.id === ui.tab.build), 'data-id': `tab-${c.id}`, class: 'tab',
        onclick: () => { ui.tab.build = c.id; ui.refreshPanel(true); },
      }, icon(c.icon), h('span', {}, c.name)))),
      h('div', { class: 'cards' }, list().map(card)),
    ],
  };
}
