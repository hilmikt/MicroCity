import { LEVELS, MAX_LEVEL, buildingDef } from '../../data/buildings.ts';
import type { City } from '../../sim/City.ts';
import { TICKS_PER_HOUR } from '../../sim/state.ts';
import { bar, button, duration, h, icon, num, percent, price } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

const PLURAL: [keyof ReturnType<typeof buildingDef>, string, string][] = [
  ['food', 'food', 'Food made'], ['water', 'water', 'Water supplied'], ['power', 'power', 'Power supplied'], ['customers', 'shop', 'Customers served'],
  ['industry', 'factory', 'Goods made'], ['health', 'health', 'Patients covered'], ['education', 'flask', 'Students covered'], ['sanitation', 'clean', 'Citizens cleaned for'], ['recreation', 'park', 'Visitors welcomed'],
];

export function buildingPanel(ui: Ui, id: number): Panel {
  const city = ui.game.city as City;
  let confirming = false;
  const get = (): ReturnType<City['byId']> => city.byId(id);
  const def = buildingDef((get() as { def: string }).def);

  const problems = (): string[] => {
    const b = get();
    const r = city.metrics.reports.get(id);
    if (!b || !r || b.status === 'building') return [];
    const out: string[] = [];
    if (!r.connected) out.push('No road to the Town Hall, so nothing works here.');
    if (b.off) out.push('Shut down. It costs 30% of its usual upkeep.');
    if (!r.operating) return out;
    if (r.jobs > 0 && r.staffing < 0.95) out.push(`Only ${percent(r.staffing)} staffed. The city needs more workers.`);
    if (r.powerUse > 0 && city.metrics.power.coverage < 0.95) out.push(`Power covers ${percent(city.metrics.power.coverage)} of demand.`);
    if (r.waterUse > 0 && city.metrics.water.coverage < 0.95) out.push(`Water covers ${percent(city.metrics.water.coverage)} of demand.`);
    if (def.residents && (city.grid.desirability.get(id) ?? 1) < 0.85) out.push('Factories nearby make these homes less attractive.');
    if (def.industry && city.state.goodsPrice < 0.7) out.push('Goods prices are low because the market is full.');
    if (def.customers && city.metrics.customers.capacity > city.metrics.customers.demand * 1.3) out.push('There are more shops than customers.');
    return out;
  };
  const stat = (pic: string, label: string, value: string): HTMLElement => h('div', { class: 'stat' }, icon(pic, 1), h('span', {}, label), h('b', {}, value));

  return {
    id: 'building', title: def.name, icon: 'city',
    alive: () => get() !== undefined,
    key: () => {
      const b = get();
      const r = city.metrics.reports.get(id);
      if (!b || !r) return '';
      return [b.level, b.status, b.off, confirming, Math.floor((b.left / Math.max(1, b.total)) * 20), Math.round(r.output), Math.round(r.revenue), r.residents, percent(r.staffing), r.jobs, r.comboBonus, city.canUpgrade(b).ok,
        city.state.treasury >= city.upgradeCost(b), city.refundFor(b), city.upgradeCost(b), problems().length].join('|');
    },
    render: () => {
      const b = get();
      const r = city.metrics.reports.get(id);
      if (!b || !r) return [];
      const working = b.status !== 'building';
      const hours = b.left / TICKS_PER_HOUR / city.modifier('buildSpeed');
      const stats: HTMLElement[] = [];
      if (working) {
        if (def.residents) {
          stats.push(stat('people', 'Residents', `${num(r.residents)} of ${num(Math.round(def.residents * (LEVELS.output[b.level - 1] as number)))}`));
          const d = city.grid.desirability.get(id) ?? 1;
          stats.push(stat('park', 'Neighborhood', d >= 1.15 ? 'Lovely' : d >= 0.95 ? 'Pleasant' : d >= 0.8 ? 'Plain' : 'Grim'));
        }
        for (const [key, pic, label] of PLURAL) if (def[key]) stats.push(stat(pic, label, key === 'power' ? num(r.output) : `${num(r.output)}/day`));
        if (def.tech) stats.push(stat('flask', 'Tech points', `${(def.tech * (LEVELS.output[b.level - 1] as number) * r.efficiency).toFixed(1)}/day`));
        if (r.revenue > 0) stats.push(stat('coin', def.residents ? 'Taxes paid' : 'Earns', `${price(r.revenue)}/day`));
        stats.push(stat('coin', 'Maintenance', `${price(r.maintenance)}/day`));
        if (r.jobs) stats.push(stat('work', 'Staff', `${num(Math.round(r.jobs * r.staffing))} of ${num(r.jobs)}`));
        if (r.powerUse) stats.push(stat('power', 'Uses power', num(r.powerUse)));
        if (r.waterUse) stats.push(stat('water', 'Uses water', num(r.waterUse)));
        if (Math.abs(r.landBonus - 1) > 0.001) stats.push(stat('land', r.landBonus > 1 ? 'Land bonus' : 'Poor land', `${r.landBonus > 1 ? '+' : ''}${Math.round((r.landBonus - 1) * 100)}%`));
        for (const c of city.combosOf(id)) stats.push(stat('link', c.name, `+${Math.round(c.bonus * 100)}%`));
        if (r.operating && !def.residents) stats.push(stat('chart', 'Efficiency', percent(r.efficiency)));
      }
      const can = city.canUpgrade(b);
      const cost = city.upgradeCost(b);
      const gain = b.level < MAX_LEVEL ? Math.round(((LEVELS.output[b.level] as number) / (LEVELS.output[b.level - 1] as number) - 1) * 100) : 0;
      const sight = def.landmark;
      const word = sight ? 'Phase' : 'Level';
      const next = sight?.phases[b.level];
      const picture = b.status === 'building' ? `site_${def.size[0]}_1` : `${def.sprite}_${b.level}_${b.rot}`;
      return [
        h('div', { class: 'hero' }, ui.picture(picture, 120, 96), h('div', {},
          h('div', { class: 'levels', 'aria-label': `${word} ${b.level} of ${MAX_LEVEL}` }, h('b', {}, sight && b.level === MAX_LEVEL ? 'Finished' : `${word} ${b.level}`), Array.from({ length: MAX_LEVEL }, (_, i) => h('span', { class: i < b.level ? 'pip on' : 'pip' }))),
          h('p', {}, def.description))),
        b.status !== 'active' ? h('div', { class: 'progress' }, h('b', {}, sight ? `Phase ${b.status === 'building' ? 1 : b.level + 1}: ${sight.phases[b.status === 'building' ? 0 : b.level]}` : b.status === 'building' ? 'Under construction' : `Upgrading to level ${b.level + 1}`), bar(1 - b.left / Math.max(1, b.total), 'gold'), h('small', {}, `${duration(hours)} left`)) : null,
        sight ? h('p', { class: 'tip' }, icon('star', 1), h('span', {}, b.level < MAX_LEVEL || b.status === 'building' ? `When finished: ${sight.reward}` : `${sight.reward}, for as long as it is open`)) : null,
        problems().length ? h('ul', { class: 'problems' }, problems().map((p) => h('li', {}, icon('warn', 1), h('span', {}, p)))) : null,
        stats.length ? h('div', { class: 'stats' }, stats) : null,
        def.unique ? h('p', { class: 'note' }, 'Grows by itself when the city reaches a new stage.') : h('div', { class: 'actions' },
          b.level < MAX_LEVEL && b.status !== 'building' ? h('button', {
            type: 'button', class: 'btn green wide', 'data-id': 'upgrade', 'aria-disabled': String(!can.ok || city.state.treasury < cost),
            onclick: () => { if (ui.game.attempt(city.upgrade(id))) ui.refreshPanel(true); },
          }, icon('up'), h('span', {}, h('b', {}, `${sight ? `Phase ${b.level + 1}` : 'Upgrade'} ${price(cost)}`), h('small', {}, !can.ok ? can.reason : next ?? `+${gain}% output`))) : null,
          b.level >= MAX_LEVEL && !sight ? h('p', { class: 'note' }, 'Top level reached.') : null,
          b.status === 'active' ? button(b.off ? 'Reopen' : 'Shut Down', () => { if (ui.game.attempt(city.toggleOpen(id))) ui.refreshPanel(true); }, { icon: b.off ? 'play' : 'pause', class: 'blue', id: 'toggle' }) : null,
          confirming
            ? h('div', { class: 'confirm' }, h('span', {}, `Demolish and get ${price(city.refundFor(b))} back?`), button('Keep', () => { confirming = false; ui.refreshPanel(true); }, { class: 'grey', id: 'keep' }), button('Demolish', () => { ui.game.attempt(city.demolish(id)); ui.close(); }, { class: 'red', id: 'demolish-yes' }))
            : button('Demolish', () => { confirming = true; ui.refreshPanel(true); }, { icon: 'trash', class: 'red', id: 'demolish' })),
      ];
    },
  };
}
