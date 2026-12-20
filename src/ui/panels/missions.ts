import { starsFor, twistDef, type ChallengeDef } from '../../data/challenges.ts';
import { COMBOS } from '../../data/combos.ts';
import { ACHIEVEMENTS } from '../../data/missions.ts';
import { stageDef } from '../../data/stages.ts';
import type { City } from '../../sim/City.ts';
import { bar, button, h, icon, money, num, price, starRow } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

export function missions(ui: Ui): Panel {
  const city = ui.game.city as City;
  const claim = (id: string): void => {
    if (!ui.game.attempt(city.claimMission(id))) return;
    ui.game.audio.play('coin');
    ui.refreshPanel(true);
  };
  /** The goals and rules of the day, in place of missions. */
  const rules = (c: ChallengeDef): HTMLElement[] => {
    const twist = twistDef(city.state.challenge?.twist ?? '');
    const show = (unit: string, v: number): string => (unit === 'money' ? money(v) : unit === 'percent' ? `${Math.floor(v)}%` : num(Math.floor(v)));
    const stars = starsFor(c, city.day);
    return [
      h('p', { class: 'note' }, c.blurb),
      ...city.challengeProgress().map((g) => h('div', { class: `row ${g.met ? 'done' : ''}` }, icon(g.met ? 'check' : c.icon),
        h('span', { class: 'row-text' }, h('b', {}, g.label), h('span', { class: 'track' }, bar(g.value / g.target, g.met ? 'good' : 'gold'), h('small', {}, `${show(g.unit, g.value)} / ${show(g.unit, g.target)}`))))),
      h('div', { class: 'row' }, starRow(city.state.finished ? 0 : stars), h('span', { class: 'row-text' },
        h('b', {}, city.state.finished ? 'Challenge complete' : `Day ${city.day}`),
        h('small', {}, city.state.finished ? 'Play on for fun, or return to the menu.' : stars === 3 ? `Three stars until the end of day ${c.days[0]}` : stars === 2 ? `Two stars until the end of day ${c.days[1]}` : 'One star, whenever you finish'))),
      ...c.rules.map((r) => h('div', { class: 'row' }, icon('scroll'), h('span', { class: 'row-text' }, h('small', {}, r)))),
      ...(twist ? [h('div', { class: 'row' }, icon(twist.icon), h('span', { class: 'row-text' }, h('b', {}, 'Bonus of the day'), h('small', {}, twist.text)))] : []),
    ];
  };
  const list = (): HTMLElement[] => {
    if (city.challenge) return rules(city.challenge);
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
  /** The collection: what has been found, what can be tried, what comes later. */
  const combos = (): HTMLElement[] => [
    h('p', { class: 'note' }, 'Some buildings do better side by side. Every combo you find pays once and keeps earning while it stands.'),
    ...COMBOS.map((c) => {
      const found = city.state.combos.includes(c.id);
      const active = city.grid.combos.get(c.id)?.size ?? 0;
      const later = c.stage > city.state.stage && !found;
      return h('div', { class: `row ${found ? 'done' : later ? 'locked' : ''}` }, icon(later ? 'lock' : c.icon),
        h('span', { class: 'row-text' }, h('b', {}, c.name), h('small', {}, c.recipe),
          h('small', { class: 'reward' }, later ? `From the ${stageDef(c.stage).name} stage` : `+${Math.round(c.bonus * 100)}% for everyone in it${active ? `, ${active} buildings now` : ''}`)),
        found ? icon('check') : null);
    }),
  ];
  const TABS = { missions: list, combos, achievements: badges } as const;
  const tab = (): keyof typeof TABS => (ui.tab.missions in TABS && !(city.challenge && ui.tab.missions === 'achievements') ? ui.tab.missions as keyof typeof TABS : 'missions');
  return {
    id: 'missions', title: city.challenge ? 'Challenge' : 'Missions', icon: 'scroll',
    key: () => `${city.challenge ? `${city.day}${city.state.finished}${city.challengeProgress().map((g) => Math.floor(g.value)).join()}` : ''}|${ui.tab.missions}|${city.state.stage}|${city.state.combos.length}|${ui.tab.missions === 'combos' ? [...city.grid.combos].map(([id, m]) => id + m.size).join() : ''}|${city.state.achievements.length}|${ui.tab.missions === 'missions' ? city.openMissions().map((m) => `${m.def.id}${m.done}${num(m.value)}`).join() : ''}`,
    render: () => [
      h('div', { class: 'tabs', role: 'tablist' }, ([['missions', 'Missions', 'scroll'], ['combos', 'Combos', 'link', `${city.state.combos.length}/${COMBOS.length}`], ['achievements', 'Awards', 'trophy', `${city.state.achievements.length}/${ACHIEVEMENTS.length}`]] as const).filter(([id]) => !city.challenge || id !== 'achievements').map(([id, label, pic, count]) => h('button', {
        type: 'button', role: 'tab', class: 'tab', 'data-id': `tab-${id}`, 'aria-selected': String(tab() === id), onclick: () => { ui.tab.missions = id; ui.refreshPanel(true); },
      }, icon(pic), h('span', {}, city.challenge && id === 'missions' ? 'Goals' : label, count ? h('small', {}, count) : null)))),
      h('div', { class: 'rows' }, TABS[tab()]()),
    ],
  };
}
