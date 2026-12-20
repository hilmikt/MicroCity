import { STAGES, stageDef } from '../../data/stages.ts';
import { CLIMATES, SEASON_NAMES, WEATHER } from '../../data/weather.ts';
import { climateOf, seasonOn, weatherNow } from '../../sim/weather.ts';
import type { ModifierKey } from '../../data/types.ts';
import { perkLines } from '../../meta/profile.ts';
import type { City } from '../../sim/City.ts';
import type { HappinessKey, Metrics } from '../../sim/metrics.ts';
import type { Modifier } from '../../sim/state.ts';
import { bar, duration, h, icon, num, percent, price, signed, toneOf } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

const NEEDS: readonly [key: HappinessKey, pic: string, label: string, advice: string][] = [
  ['food', 'food', 'Food', 'Build more farms or a Fishing Dock.'],
  ['water', 'water', 'Water', 'Build more wells or a Water Plant.'],
  ['electricity', 'power', 'Electricity', 'Build another Power Station.'],
  ['employment', 'work', 'Jobs', 'Build shops or factories so people can find work.'],
  ['healthcare', 'health', 'Healthcare', 'Build a Clinic or a Hospital.'],
  ['recreation', 'park', 'Recreation', 'Build a park.'],
  ['sanitation', 'clean', 'Sanitation', 'Build a Sanitation Depot.'],
];
const LABEL: Partial<Record<ModifierKey, string>> = {
  power: 'power', commerce: 'shops', tax: 'taxes', growth: 'arrivals', buildSpeed: 'building speed', health: 'healthcare',
};
/** For these, smaller is better. */
const LOWER_IS_BETTER: readonly ModifierKey[] = ['buildCost', 'maintenance', 'powerUse', 'jobs'];

function modifierChip(x: Modifier): HTMLElement {
  const points = x.key === 'happiness';
  const up = points ? x.value > 0 : LOWER_IS_BETTER.includes(x.key) ? x.value < 1 : x.value > 1;
  const amount = points ? `${x.value > 0 ? '+' : ''}${x.value}` : `${x.value > 1 ? '+' : ''}${Math.round((x.value - 1) * 100)}%`;
  return h('span', { class: up ? 'plus' : 'minus' }, `${x.source}: ${LABEL[x.key] ?? x.key} ${amount}, ${duration(x.hours)}`);
}

export function overview(ui: Ui): Panel {
  const city = ui.game.city as City;
  const advice = (m: Metrics): string => {
    const full = city.state.population >= m.housing * 0.9;
    if (full && city.state.stage === 4 && !city.state.finished && city.state.happiness >= 70) {
      return 'Short on space? Clear a few small homes and put up a Skyscraper. One full tower houses 3,600 people.';
    }
    const worst = [...NEEDS].sort((a, b) => m.happiness[a[0]] - m.happiness[b[0]])[0];
    if (worst && m.happiness[worst[0]] < 0.8) return worst[3];
    if (full) return 'Homes are full. Build more to keep growing.';
    if (m.happinessAdjust.tax < -5) return 'Lower taxes would cheer people up.';
    return 'The city is doing well. Keep expanding.';
  };
  const show = (unit: string, v: number): string => (unit === 'money' ? price(v) : unit === 'percent' ? `${Math.floor(v)}%` : num(Math.floor(v)));
  return {
    id: 'overview', title: 'City Overview', icon: 'city',
    key: () => {
      const s = city.state;
      const m = city.metrics;
      return [s.stage, s.finished, weatherNow(s), city.day, s.population, m.housing, Math.round(s.happiness), Math.round(m.happinessTarget), Math.round(m.net / 10), s.modifiers.map((x) => x.hours).join(), ...Object.values(m.happiness).map(percent), m.jobs].join('|');
    },
    render: () => {
      const s = city.state;
      const m = city.metrics;
      const here = stageDef(s.stage);
      const legacy = perkLines(s.legacy);
      const next = STAGES[s.stage];
      const a = m.happinessAdjust;
      const extras = ([['Taxes', a.tax], ['Pollution', a.pollution], ['Money troubles', a.finance], ['Buses', a.transit], ['City effects', a.other]] as const).filter(([, v]) => Math.round(v) !== 0);
      const stat = (pic: string, label: string, v: string): HTMLElement => h('div', { class: 'stat' }, icon(pic, 1), h('span', {}, label), h('b', {}, v));
      return [
        h('div', { class: 'banner' }, icon('city', 3), h('div', {}, h('b', {}, `${s.name}, ${here.name}`), h('small', {}, here.tagline))),
        h('p', { class: 'sky-line' }, icon(WEATHER[weatherNow(s)].icon), h('span', {}, h('b', {}, `${CLIMATES[climateOf(s)].seasons ? `${SEASON_NAMES[seasonOn(city.day)]}. ` : ''}${WEATHER[weatherNow(s)].name}`), h('small', {}, WEATHER[weatherNow(s)].note))),
        h('p', { class: 'place-line' }, icon('land'), h('span', {}, h('b', {}, city.map.name), h('small', {}, `${city.map.good}. ${city.map.bad}.`))),
        h('h3', {}, s.finished && !s.challenge ? 'All goals reached' : next ? `To become a ${next.name}` : 'To complete your Metropolis'),
        s.finished && !s.challenge
          ? h('p', { class: 'note' }, 'You have finished every stage. Keep building for as long as you like.')
          : h('div', { class: 'goals' }, city.stageProgress().map((r) => h('div', { class: `goal ${r.met ? 'met' : ''}` },
            r.met ? icon('check', 1) : h('span', { class: 'dot' }), h('span', {}, r.label), h('b', {}, `${show(r.unit, r.value)} / ${show(r.unit, r.target)}`), bar(r.value / r.target, r.met ? 'good' : 'gold')))),
        h('p', { class: 'tip' }, icon('star', 1), h('span', {}, advice(m))),
        h('h3', {}, `Happiness ${Math.round(s.happiness)}%, heading for ${Math.round(m.happinessTarget)}%`),
        h('div', { class: 'needs' }, NEEDS.map(([key, pic, label]) => h('div', { class: 'need' }, icon(pic, 1), h('span', {}, label), bar(m.happiness[key], toneOf(m.happiness[key])), h('b', {}, percent(m.happiness[key]))))),
        extras.length ? h('div', { class: 'chips' }, extras.map(([label, v]) => h('span', { class: v > 0 ? 'plus' : 'minus' }, `${label} ${v > 0 ? '+' : '-'}${Math.abs(Math.round(v))}`))) : null,
        h('h3', {}, 'People and work'),
        h('div', { class: 'stats' },
          stat('home', 'Homes filled', `${num(s.population)} of ${num(m.housing)}`), stat('work', 'Workers', num(m.workforce)), stat('factory', 'Jobs', num(m.jobs)),
          stat('flask', 'Education', percent(m.services.education)), stat('food', 'Food stored', `${num(s.food)} of ${num(m.food.storage)}`), stat('coin', 'Daily profit', signed(m.net))),
        legacy.length ? h('h3', {}, 'Your legacy') : null,
        legacy.length ? h('div', { class: 'chips' }, legacy.map((t) => h('span', { class: 'plus' }, t))) : null,
        s.modifiers.length ? h('h3', {}, 'Happening now') : null,
        s.modifiers.length ? h('div', { class: 'chips' }, s.modifiers.map(modifierChip)) : null,
      ];
    },
  };
}
