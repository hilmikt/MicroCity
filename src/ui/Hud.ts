import { requestDef } from '../data/requests.ts';
import { stageDef } from '../data/stages.ts';
import { WEATHER } from '../data/weather.ts';
import { weatherNow } from '../sim/weather.ts';
import type { City } from '../sim/City.ts';
import { SPEEDS } from '../sim/SimClock.ts';
import { clamp } from '../sim/state.ts';
import { duration, h, icon, money, num, signed } from './dom.ts';
import type { DrawerId, Ui } from './Ui.ts';

interface Chip { el: HTMLElement; main: HTMLElement; sub: HTMLElement | null; pic: HTMLElement }

/** How close all goals of a challenge are together. Never shows 100 before the last one is met. */
export const challengePercent = (city: City): number => {
  const goals = city.challengeProgress();
  const share = goals.reduce((n, g) => n + clamp(g.value / g.target, 0, 1), 0) / Math.max(1, goals.length);
  return Math.min(99, Math.floor(share * 100));
};

/** Top bar: money, people and supplies, plus the clock and speed control. */
export class Hud {
  readonly el: HTMLElement;
  private readonly ui: Ui;
  private readonly chips: Record<'money' | 'people' | 'happy' | 'food' | 'water' | 'power', Chip>;
  private readonly clock: HTMLElement;
  private readonly day: HTMLElement;
  private readonly sky: HTMLElement;
  private readonly speed: HTMLButtonElement[] = [];
  private readonly stage: HTMLElement;
  private readonly wish: HTMLButtonElement;
  private readonly wishText = h('b', {});
  private readonly wishTime = h('small', {});
  private last: Record<string, string> = {};

  constructor(ui: Ui) {
    this.ui = ui;
    const chip = (name: string, label: string, panel: DrawerId, sub: boolean): Chip => {
      const main = h('b', {});
      const small = sub ? h('small', {}) : null;
      const pic = h('span', { class: 'pic' }, icon(name));
      const el = h('button', { type: 'button', class: `chip chip-${name}`, 'aria-label': label, title: label, onclick: () => ui.toggle(panel) }, pic, h('span', { class: 'chip-text' }, main, small));
      return { el, main, sub: small, pic };
    };
    this.chips = {
      money: chip('coin', 'Treasury and daily profit', 'economy', true),
      people: chip('people', 'Population', 'overview', true),
      happy: chip('happy', 'Happiness', 'overview', false),
      food: chip('food', 'Food', 'overview', true),
      water: chip('water', 'Water', 'overview', true),
      power: chip('power', 'Electricity', 'overview', true),
    };
    this.day = h('b', {});
    this.clock = h('small', {});
    this.sky = h('span', { class: 'pic' }, icon('sun'));
    this.stage = h('span', { class: 'city-tag' });
    this.wish = h('button', { type: 'button', class: 'wish', hidden: true, 'data-quiet': '1', onclick: () => ui.requestTapped() }, icon('chat'), h('span', {}, this.wishText, this.wishTime));
    const c = this.chips;
    const time = h('div', { class: 'chip chip-time' }, this.sky, h('span', { class: 'chip-text' }, this.day, this.clock));
    const menu = h('button', { type: 'button', class: 'chip chip-menu', 'aria-label': 'Pause menu', onclick: () => ui.dialogs.pause() }, icon('gear'));
    const speeds = h('div', { class: 'speed', role: 'group', 'aria-label': 'Game speed' });
    const add = (label: string, content: Node | string, act: () => void): void => {
      const b = h('button', { type: 'button', 'data-quiet': '1', 'aria-label': label, onclick: act }, content);
      this.speed.push(b);
      speeds.append(b);
    };
    add('Pause time', icon('pause'), () => { ui.game.setSpeed(0); this.refresh(); });
    for (const s of SPEEDS) add(`Speed ${s}x`, `${s}x`, () => { ui.game.setSpeed(s); this.refresh(); });
    this.el = h('div', { class: 'hud' },
      h('div', { class: 'hud-row' }, c.money.el, c.people.el, c.happy.el, h('span', { class: 'hud-break' }), c.food.el, c.water.el, c.power.el, time, menu),
      this.stage, this.wish, speeds);
  }

  private set(key: string, value: string, apply: (v: string) => void): void {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply(value);
  }
  private tone(c: Chip, key: string, tone: string): void {
    this.set(`${key}-tone`, tone, (v) => { c.el.dataset['tone'] = v; });
  }

  refresh(): void {
    const { city, clock } = this.ui.game;
    if (!city) return;
    const s = city.state;
    const m = city.metrics;
    const c = this.chips;
    const text = (key: string, el: HTMLElement | null, v: string): void => { if (el) this.set(key, v, (t) => { el.textContent = t; }); };
    text('money', c.money.main, money(s.treasury));
    text('net', c.money.sub, `${signed(m.net)}/day`);
    this.tone(c.money, 'money', s.finance.status === 'crisis' ? 'low' : s.finance.status === 'warning' ? 'mid' : m.net < 0 ? 'mid' : 'good');
    text('pop', c.people.main, num(s.population));
    text('homes', c.people.sub, `of ${num(m.housing)}`);
    const happy = Math.round(s.happiness);
    text('happy', c.happy.main, `${happy}%`);
    this.tone(c.happy, 'happy', happy >= 60 ? 'good' : happy >= 45 ? 'mid' : 'low');
    this.set('face', happy >= 50 ? 'happy' : 'sad', (v) => c.happy.pic.replaceChildren(icon(v)));
    const pair = (key: 'food' | 'water' | 'power', have: number, need: number, cover: number): void => {
      text(key, c[key].main, num(have));
      text(`${key}-use`, c[key].sub, `need ${num(need)}`);
      this.tone(c[key], key, need <= 0 ? 'good' : cover >= 0.999 ? 'good' : cover > 0.7 ? 'mid' : 'low');
    };
    pair('food', m.food.production, m.food.consumption, m.food.coverage);
    pair('water', m.water.supply, m.water.demand, m.water.coverage);
    pair('power', m.power.supply, m.power.demand, m.power.coverage);
    text('day', this.day, `Day ${city.day}`);
    const hour = Math.floor(city.hour);
    text('clock', this.clock, `${String(hour).padStart(2, '0')}:${String(Math.floor((city.hour % 1) * 6) * 10).padStart(2, '0')}`);
    const weather = WEATHER[weatherNow(s)];
    this.set('sky', weather.icon !== 'sun' ? weather.icon : hour >= 6 && hour < 19 ? 'sun' : 'moon', (v) => { this.sky.replaceChildren(icon(v)); this.sky.title = weather.name; });
    const wish = s.request ? requestDef(s.request.id) : undefined;
    this.set('wish-on', wish ? '1' : '', (v) => { this.wish.hidden = !v; });
    if (wish && s.request) {
      text('wish', this.wishText, wish.title);
      text('wish-time', this.wishTime, duration(s.request.hours));
    }
    text('stage', this.stage, `${s.name} · ${city.challenge ? (s.finished ? 'Done' : `${challengePercent(city)}%`) : stageDef(s.stage).name}`);
    this.set('speed', clock.paused ? 'p' : String(clock.speed), (v) => {
      this.speed.forEach((b, i) => {
        const on = i === 0 ? v === 'p' : v === String(SPEEDS[i - 1]);
        b.setAttribute('aria-pressed', String(on));
      });
    });
  }
}
