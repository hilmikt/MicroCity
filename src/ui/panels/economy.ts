import type { City } from '../../sim/City.ts';
import { TAX_MIN } from '../../sim/state.ts';
import { button, h, icon, money, num, price, signed } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

const DAYS_SHOWN = 14;

export function economy(ui: Ui): Panel {
  const city = ui.game.city as City;
  const line = (label: string, v: number, kind: 'in' | 'out'): HTMLElement | null =>
    Math.round(v) === 0 ? null : h('div', { class: `line ${kind}` }, h('span', {}, label), h('b', {}, `${kind === 'in' ? '+' : '-'}${price(v)}`));

  const chart = (): HTMLElement => {
    const days = city.state.history.slice(-DAYS_SHOWN);
    if (days.length === 0) return h('p', { class: 'note' }, 'The first daily report arrives at midnight.');
    const profit = days.map((d) => d.income - d.expenses);
    const peak = Math.max(1, ...profit.map(Math.abs));
    const latest = profit[profit.length - 1] as number;
    return h('figure', { class: 'chart' },
      h('figcaption', {}, h('span', {}, `Profit, last ${days.length} ${days.length === 1 ? 'day' : 'days'}`), h('b', {}, `Yesterday ${signed(latest)}`)),
      h('div', { class: 'bars', role: 'img', 'aria-label': `Daily profit: ${profit.map((p) => signed(p)).join(', ')}` },
        profit.map((p, i) => h('span', { class: p >= 0 ? 'up' : 'down', title: `Day ${days[i]?.day}: ${signed(p)}` }, h('i', { style: `height:${Math.max(4, Math.round((Math.abs(p) / peak) * 100))}%` })))));
  };

  return {
    id: 'economy', title: 'Economy', icon: 'chart',
    key: () => {
      const s = city.state;
      return [Math.round(s.treasury), Math.round(city.metrics.net), s.taxRate, s.history.length, s.loan?.remaining, s.finance.status, s.foodPrice.toFixed(2), s.goodsPrice.toFixed(2)].join('|');
    },
    render: () => {
      const s = city.state;
      const m = city.metrics;
      const rate = Math.round(s.taxRate * 100);
      const setTax = (v: number): void => { city.setTax(v / 100); ui.game.saves.request(); ui.refreshPanel(true); };
      const value = h('b', { class: 'tax-value' }, `${rate}%`);
      const slide = (e: Event): void => { const v = (e.target as HTMLInputElement).value; city.setTax(Number(v) / 100); value.textContent = `${v}%`; };
      const mood = Math.round(m.happinessAdjust.tax);
      const offer = city.loanOffer();
      const stat = (pic: string, label: string, v: string): HTMLElement => h('div', { class: 'stat' }, icon(pic, 1), h('span', {}, label), h('b', {}, v));
      return [
        h('div', { class: `banner ${s.finance.status}` }, icon('coin', 3), h('div', {}, h('b', {}, price(s.treasury)),
          h('small', {}, `${signed(m.net)} a day${s.finance.status === 'crisis' ? '. In crisis' : s.finance.status === 'warning' ? '. Running low' : ''}`))),
        h('h3', {}, 'Tax rate'),
        h('div', { class: 'stepper' },
          button('', () => setTax(rate - 1), { icon: 'minus', class: 'square blue', label: 'Lower tax', id: 'tax-down', disabled: s.taxRate <= TAX_MIN }),
          h('input', { type: 'range', min: TAX_MIN * 100, max: Math.round(city.maxTax * 100), step: 1, value: rate, 'aria-label': 'Tax rate in percent', 'data-id': 'tax', oninput: slide, onchange: (e: Event) => setTax(Number((e.target as HTMLInputElement).value)) }),
          button('', () => setTax(rate + 1), { icon: 'plus', class: 'square blue', label: 'Raise tax', id: 'tax-up', disabled: s.taxRate >= city.maxTax }),
          value),
        h('p', { class: 'note' }, mood === 0 ? 'Citizens think this is fair.' : mood > 0 ? `Low taxes add ${mood} happiness.` : `High taxes cost ${-mood} happiness.`),
        city.challenge?.maxTax ? h('p', { class: 'note' }, `This challenge allows ${Math.round(city.maxTax * 100)}% at most.`) : null,
        h('h3', {}, 'Each day'),
        h('div', { class: 'ledger' },
          line('Taxes', m.income.tax, 'in'), line('Shops and offices', m.income.commercial, 'in'), line('Industry', m.income.industrial, 'in'), line('Farm sales', m.income.agriculture, 'in'),
          line('Building upkeep', m.expenses.maintenance, 'out'), line('Roads', m.expenses.roads, 'out'), line('Loan repayment', m.expenses.loan, 'out'),
          h('div', { class: 'line total' }, h('span', {}, 'Profit'), h('b', {}, signed(m.net)))),
        chart(),
        h('h3', {}, 'Markets'),
        h('div', { class: 'stats' },
          stat('food', 'Food price', `$${s.foodPrice.toFixed(2)}`), stat('factory', 'Goods price', `$${s.goodsPrice.toFixed(2)}`),
          stat('shop', 'Customers', `${num(Math.min(m.customers.capacity, m.customers.demand))} of ${num(m.customers.demand)}`),
          stat('factory', 'Goods made', `${num(m.goods.supply)} of ${num(m.goods.demand)}`)),
        h('p', { class: 'note' }, 'Prices fall when the city makes more than it can use.'),
        h('h3', {}, 'Loan'),
        s.loan
          ? h('div', { class: 'loan' }, h('p', {}, `${price(s.loan.remaining)} left, ${price(s.loan.daily)} a day.`),
            button('Repay it all', () => { if (ui.game.attempt(city.repayLoan())) ui.refreshPanel(true); }, { icon: 'coin', class: 'blue', disabled: s.treasury < s.loan.remaining, id: 'repay' }))
          : h('div', { class: 'loan' }, h('p', {}, `Borrow ${money(offer.amount)} and repay ${price(offer.total)} over ${offer.days} days.`),
            button(`Borrow ${money(offer.amount)}`, () => { if (ui.game.attempt(city.takeLoan())) { ui.game.audio.play('coin'); ui.refreshPanel(true); } }, { icon: 'coin', class: 'blue', id: 'borrow' })),
      ];
    },
  };
}
