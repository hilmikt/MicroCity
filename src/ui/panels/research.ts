import { RESEARCH } from '../../data/research.ts';
import { STAGES } from '../../data/stages.ts';
import type { City } from '../../sim/City.ts';
import { h, icon } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

export function research(ui: Ui): Panel {
  const city = ui.game.city as City;
  return {
    id: 'research', title: 'Research', icon: 'flask',
    key: () => `${Math.floor(city.state.tech * 10)}|${city.state.research.length}|${city.state.stage}`,
    render: () => [
      h('div', { class: 'banner' }, icon('flask', 3), h('div', {}, h('b', {}, `${Math.floor(city.state.tech)} tech ${Math.floor(city.state.tech) === 1 ? 'point' : 'points'}`), h('small', {}, `+${city.metrics.techPerDay.toFixed(1)} a day from the Town Hall, schools and universities`))),
      ...STAGES.filter((s) => RESEARCH.some((r) => r.stage === s.stage)).flatMap((s) => [
        h('h3', {}, s.name),
        h('div', { class: 'rows' }, RESEARCH.filter((r) => r.stage === s.stage).map((r) => {
          const done = city.state.research.includes(r.id);
          const can = city.canResearch(r);
          return h('button', {
            type: 'button', class: `row ${done ? 'done' : can.ok ? 'ready' : 'locked'}`, 'data-id': `research-${r.id}`,
            onclick: () => { if (!done && ui.game.attempt(city.research(r.id))) ui.refreshPanel(true); },
          }, icon(r.icon), h('span', { class: 'row-text' }, h('b', {}, r.name), h('small', {}, r.description), done || can.ok ? null : h('small', { class: 'why' }, can.reason)),
          done ? icon('check') : h('span', { class: 'cost' }, icon('flask', 1), String(r.cost)));
        })),
      ]),
    ],
  };
}
