import { ACHIEVEMENTS } from '../../data/missions.ts';
import type { City } from '../../sim/City.ts';
import { bar, button, h, icon, num, price } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

export function missions(ui: Ui): Panel {
  const city = ui.game.city as City;
  const claim = (id: string): void => {
    if (!ui.game.attempt(city.claimMission(id))) return;
    ui.game.audio.play('coin');
    ui.refreshPanel(true);
  };
  const list = (): HTMLElement[] => {
    const open = city.openMissions();
    if (open.length === 0) return [h('p', { class: 'note' }, city.state.stage < 4 ? 'All missions here are done. New ones arrive with the next stage.' : 'Every mission is complete. Well done, Mayor!')];
    return open.map(({ def, value, done }) => h('div', { class: `row ${done ? 'ready' : ''}` },
      icon(done ? 'gift' : 'scroll'),
      h('span', { class: 'row-text' }, h('b', {}, def.name), h('small', {}, def.description),
        done ? null : h('span', { class: 'track' }, bar(value / def.target, 'gold'), h('small', {}, `${num(value)} / ${num(def.target)}`)),
        h('small', { class: 'reward' }, icon('coin', 1), price(def.reward.money), icon('flask', 1), String(def.reward.tech))),
      done ? button('Collect', () => claim(def.id), { class: 'green', id: `claim-${def.id}` }) : null));
  };
  const badges = (): HTMLElement[] => ACHIEVEMENTS.map((a) => {
    const got = city.state.achievements.includes(a.id);
    return h('div', { class: `row ${got ? 'done' : 'locked'}` }, icon(got ? 'trophy' : 'lock'), h('span', { class: 'row-text' }, h('b', {}, a.name), h('small', {}, a.description)), got ? icon('check') : null);
  });
  return {
    id: 'missions', title: 'Missions', icon: 'scroll',
    key: () => `${ui.tab.missions}|${city.state.achievements.length}|${ui.tab.missions === 'missions' ? city.openMissions().map((m) => `${m.def.id}${m.done}${num(m.value)}`).join() : ''}`,
    render: () => [
      h('div', { class: 'tabs two', role: 'tablist' }, ([['missions', 'Missions', 'scroll'], ['achievements', `Achievements ${city.state.achievements.length}/${ACHIEVEMENTS.length}`, 'trophy']] as const).map(([id, label, pic]) => h('button', {
        type: 'button', role: 'tab', class: 'tab', 'data-id': `tab-${id}`, 'aria-selected': String(ui.tab.missions === id), onclick: () => { ui.tab.missions = id; ui.refreshPanel(true); },
      }, icon(pic), h('span', {}, label)))),
      h('div', { class: 'rows' }, ui.tab.missions === 'missions' ? list() : badges()),
    ],
  };
}
