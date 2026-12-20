import { buildingDef } from '../../data/buildings.ts';
import { citizenName, requestDef, type RequestDef } from '../../data/requests.ts';
import type { City } from '../../sim/City.ts';
import { button, duration, h, icon, price } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

/** What a citizen asked for, and the shortest way to make it happen. */
export function requestPanel(ui: Ui): Panel {
  const city = ui.game.city as City;
  const first = city.state.request;
  const def = requestDef(first?.id ?? '') as RequestDef;
  const home = (): ReturnType<City['byId']> => city.byId(city.state.request?.building ?? -1);
  const options = (): ReturnType<typeof buildingDef>[] => (def.of ?? []).map(buildingDef).filter((d) => city.isUnlocked(d));
  return {
    id: 'request', title: def.title, icon: 'chat',
    alive: () => city.state.request !== null && city.state.request === first && home() !== undefined,
    key: () => `${city.state.request?.hours}|${city.state.stage}|${options().map((d) => city.state.treasury >= city.priceOf(d)).join()}`,
    render: () => {
      const r = city.state.request;
      const b = home();
      if (!r || !b) return [];
      const name = citizenName(b.id);
      return [
        h('div', { class: 'hero' }, def.sprite ? ui.picture(`${def.sprite}_0`, 64, 52) : ui.picture(`${buildingDef(b.def).sprite}_${b.level}_${b.rot}`, 96, 80),
          h('div', { class: 'quote' }, h('p', {}, `“${def.text}”`), h('small', {}, `${name}, ${buildingDef(b.def).name}`))),
        h('p', { class: 'tip' }, icon(def.icon, 1), h('span', {}, def.task)),
        h('div', { class: 'stats' },
          h('div', { class: 'stat' }, icon('gift', 1), h('span', {}, 'Thank-you'), h('b', { class: 'reward' }, price(city.requestMoney(def)), icon('flask', 1), String(city.requestTech()))),
          h('div', { class: 'stat' }, icon('sun', 1), h('span', {}, 'Waits for'), h('b', {}, duration(r.hours)))),
        h('div', { class: 'actions' },
          def.kind === 'near' ? options().slice(0, 2).map((d) => button(`Build ${d.name}`, () => ui.game.startPlacing(d, b), { class: 'green wide', icon: 'build', id: `wish-${d.id}`, disabled: city.state.treasury < city.priceOf(d) })) : null,
          def.kind === 'upgrade' ? button('Open this home', () => ui.buildingTapped(b), { class: 'green wide', icon: 'home', id: 'wish-home' }) : null,
          button(def.kind === 'find' ? 'Look around here' : 'Show me where', () => { if (def.kind === 'find') ui.close(); ui.game.scene.focusBuilding(b); }, { class: 'blue wide', icon: 'eye', id: 'wish-show' })),
        h('p', { class: 'note' }, 'No harm done if you are busy. Someone else will have a wish soon.'),
      ];
    },
  };
}
