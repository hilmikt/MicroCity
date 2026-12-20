import { BUILDINGS, portrait } from '../data/buildings.ts';
import { eventDef } from '../data/events.ts';
import { DEFAULT_MAP, MAPS, mapDef, type MapId } from '../data/maps.ts';
import { STAGES, type StageDef } from '../data/stages.ts';
import type { LoadResult } from '../platform/SaveManager.ts';
import { button, h, icon, price } from './dom.ts';
import type { Ui } from './Ui.ts';

interface Dialog {
  id: string;
  el: HTMLElement;
  /** What Escape does. Null when a choice is required. */
  back: (() => void) | null;
  returnTo: HTMLElement | null;
}

const CITY_NAMES = ['Riverbend', 'Maple Bay', 'Sunny Hollow', 'Oakridge', 'Pebble Cove', 'Willow Creek', 'Amberfield', 'Northlake'];

/** Modal windows. Time stands still while any is open. */
export class Dialogs {
  private readonly ui: Ui;
  private readonly layer: HTMLElement;
  private stack: Dialog[] = [];
  private queue: (() => void)[] = [];

  constructor(ui: Ui, root: HTMLElement) {
    this.ui = ui;
    this.layer = h('div', { class: 'dialogs', hidden: true });
    root.append(this.layer);
    this.layer.addEventListener('keydown', (e) => this.trap(e));
  }

  get isOpen(): boolean { return this.stack.length > 0; }
  get top(): string | null { return this.stack[this.stack.length - 1]?.id ?? null; }

  /** Everything behind an open window ignores focus, taps and screen readers. */
  private freezeRest(on: boolean): void {
    for (const el of this.ui.root.children) if (el !== this.layer) (el as HTMLElement).inert = on;
  }

  /** Keeps Tab inside the window. */
  private trap(e: KeyboardEvent): void {
    if (e.key !== 'Tab') return;
    const top = this.stack[this.stack.length - 1];
    const all = top ? [...top.el.querySelectorAll<HTMLElement>('button, input')].filter((x) => x.offsetParent !== null) : [];
    const first = all[0];
    const last = all[all.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  private open(id: string, className: string, label: string, back: (() => void) | null, ...content: (Node | null)[]): void {
    const el = h('div', { class: `dialog ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, 'data-dialog': id }, ...content);
    this.stack.forEach((d) => { d.el.hidden = true; });
    this.stack.push({ id, el, back, returnTo: document.activeElement as HTMLElement | null });
    this.layer.append(el);
    this.layer.hidden = false;
    this.freezeRest(true);
    this.layer.className = `dialogs layer-${id}`;
    this.ui.game.scene.pointer.cancel();
    this.ui.game.clock.hold('dialog');
    (el.querySelector<HTMLElement>('[data-focus]') ?? el.querySelector<HTMLElement>('button:not([aria-disabled=true])'))?.focus({ preventScroll: true });
  }
  close(): void {
    const d = this.stack.pop();
    if (!d) return;
    d.el.remove();
    const under = this.stack[this.stack.length - 1];
    if (under) { under.el.hidden = false; this.layer.className = `dialogs layer-${under.id}`; return; }
    this.layer.hidden = true;
    this.freezeRest(false);
    this.ui.game.clock.release('dialog');
    if (d.returnTo?.isConnected) d.returnTo.focus({ preventScroll: true });
    this.queue.shift()?.();
  }
  closeAll(): void { this.queue = []; while (this.stack.length) this.close(); }
  /** Escape. Returns true when a dialog handled it. */
  back(): boolean {
    const top = this.stack[this.stack.length - 1];
    if (!top) return false;
    top.back?.();
    return true;
  }
  /** Shows a message now, or after the open one is dismissed. */
  private later(show: () => void): void {
    if (this.ui.game.inMenu) return;
    if (this.isOpen) this.queue.push(show); else show();
  }
  private heading(pic: string, text: string): HTMLElement { return h('header', {}, icon(pic, 3), h('h2', {}, text)); }
  private footer(...buttons: HTMLElement[]): HTMLElement { return h('div', { class: 'row-buttons' }, buttons); }

  // ---- Menus ----------------------------------------------------------------

  menu(): void {
    this.closeAll();
    const { game } = this.ui;
    const city = game.city;
    const play = city ? button(h('span', {}, h('b', {}, 'Continue'), h('small', {}, `${city.state.name}, day ${city.day}`)), () => game.enterCity(), { class: 'green big', icon: 'play', id: 'continue' }) : null;
    if (play) play.dataset['focus'] = '1';
    this.open('menu', 'main-menu', 'Main menu', null,
      h('h1', { class: 'logo' }, 'MicroCity'),
      h('p', { class: 'tagline' }, 'Small plots. Big plans.'),
      h('div', { class: 'menu-buttons' }, play,
        button('New City', () => this.newCity(), { class: city ? 'blue big' : 'green big', icon: 'build', id: 'new-city' }),
        button('How to Play', () => this.help(), { class: 'blue big', icon: 'scroll', id: 'help' }),
        button('Settings', () => this.settings(), { class: 'blue big', icon: 'gear', id: 'settings' })),
      game.platform.persistent ? null : h('p', { class: 'hint' }, 'Progress is kept only while this page is open.'));
  }

  newCity(): void {
    const { game } = this.ui;
    let name = CITY_NAMES[Math.floor(Math.random() * CITY_NAMES.length)] as string;
    let map: MapId = DEFAULT_MAP;
    const about = h('div', { class: 'map-about', 'aria-live': 'polite' });
    const choices = h('div', { class: 'maps', role: 'radiogroup', 'aria-label': 'Map' }, MAPS.map((m) =>
      h('button', { type: 'button', role: 'radio', class: 'map', 'data-id': `map-${m.id}`, 'data-map': m.id, 'aria-label': m.name, title: m.name, onclick: () => pick(m.id) }, this.ui.mapPicture(m.id, 64, 36))));
    const pick = (id: MapId): void => {
      map = id;
      const m = mapDef(id);
      for (const b of choices.children) b.setAttribute('aria-checked', String((b as HTMLElement).dataset['map'] === id));
      about.replaceChildren(
        h('b', {}, m.name, h('span', { class: `level ${m.difficulty.toLowerCase()}` }, m.difficulty)), h('p', {}, m.blurb),
        h('small', {}, icon('check', 1), m.good), h('small', {}, icon('warn', 1), m.bad));
    };
    pick(map);
    const input = h('input', { type: 'text', maxlength: 18, value: name, 'aria-label': 'City name', autocomplete: 'off', spellcheck: 'false', 'data-id': 'city-name' });
    const start = (): void => game.newCity(input.value.trim().slice(0, 18) || name, map);
    const suggest = (): void => { name = CITY_NAMES[(CITY_NAMES.indexOf(name) + 1) % CITY_NAMES.length] as string; input.value = name; };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
    const go = button('Found the City', start, { class: 'green', icon: 'check', id: 'found' });
    go.dataset['focus'] = '1';
    this.open('new', 'dialog-new', 'New city', () => this.close(),
      this.heading('home', 'New City'),
      game.city ? h('p', { class: 'caution' }, icon('warn', 1), h('span', {}, `This replaces ${game.city.state.name}. It cannot be undone.`)) : null,
      h('label', { class: 'field' }, h('span', {}, 'What will you call it?'), h('span', { class: 'field-row' }, input, button('', suggest, { icon: 'rotate', class: 'square blue', label: 'Suggest another name' }))),
      h('div', { class: 'field' }, h('span', {}, 'Where will it stand?'), choices),
      about,
      this.footer(button('Back', () => this.close(), { class: 'grey' }), go));
  }

  pause(): void {
    if (this.isOpen || this.ui.game.inMenu) return;
    const { game } = this.ui;
    this.open('pause', '', 'Paused', () => this.close(),
      this.heading('pause', 'Paused'),
      h('div', { class: 'menu-buttons' },
        button('Resume', () => this.close(), { class: 'green big', icon: 'play', id: 'resume' }),
        button('How to Play', () => this.help(), { class: 'blue big', icon: 'scroll' }),
        button('Settings', () => this.settings(), { class: 'blue big', icon: 'gear', id: 'pause-settings' }),
        button('Main Menu', () => game.showMenu(), { class: 'grey big', icon: 'home', id: 'main-menu' })),
      h('p', { class: 'hint' }, game.platform.persistent ? 'Your city saves by itself.' : 'Progress is kept only while this page is open.'));
  }

  settings(): void {
    const { game } = this.ui;
    const s = game.settings;
    const apply = (): void => { game.applySettings(); game.saves.request(); };
    const slider = (key: 'music' | 'sound', label: string, pic: string): HTMLElement => {
      const out = h('b', {}, `${Math.round(s[key] * 100)}%`);
      const move = (e: Event): void => { s[key] = Number((e.target as HTMLInputElement).value) / 100; out.textContent = `${Math.round(s[key] * 100)}%`; apply(); };
      return h('label', { class: 'field slider' }, icon(pic), h('span', {}, label),
        h('input', { type: 'range', min: 0, max: 100, step: 10, value: Math.round(s[key] * 100), 'aria-label': label, 'data-id': `set-${key}`, oninput: move, onchange: () => game.audio.play('click') }), out);
    };
    const toggle = (key: 'dayNight' | 'weather', label: string, pic: string): HTMLElement => {
      const b = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(s[key]), 'aria-label': label, 'data-id': `set-${key.toLowerCase()}` }, h('span', {}));
      b.addEventListener('click', () => { s[key] = !s[key]; b.setAttribute('aria-checked', String(s[key])); apply(); });
      return h('div', { class: 'field slider' }, icon(pic), h('span', {}, label), b);
    };
    const done = button('Done', () => this.close(), { class: 'green', icon: 'check', id: 'settings-done' });
    done.dataset['focus'] = '1';
    this.open('settings', '', 'Settings', () => this.close(),
      this.heading('gear', 'Settings'),
      slider('music', 'Music', 'music'), slider('sound', 'Sounds', 'sound'),
      h('div', { class: 'switches' }, toggle('dayNight', 'Day and night', 'moon'), toggle('weather', 'Weather and seasons', 'snow')),
      h('p', { class: 'hint' }, `Version ${__APP_VERSION__}. Built with Phaser.`),
      this.footer(done));
  }

  help(): void {
    const tip = (pic: string, title: string, text: string): HTMLElement => h('div', { class: 'row' }, icon(pic), h('span', { class: 'row-text' }, h('b', {}, title), h('small', {}, text)));
    this.open('help', 'tall', 'How to play', () => this.close(),
      this.heading('scroll', 'How to Play'),
      h('div', { class: 'rows scroll', tabindex: 0 },
        tip('land', 'Look around', 'Drag to move the map. Pinch or scroll to zoom. Tap a building for details.'),
        tip('road', 'Start with roads', 'Buildings only work next to a road that leads to the Town Hall.'),
        tip('home', 'Homes bring people', 'Citizens move in when they are happy, and they pay tax.'),
        tip('food', 'Cover the basics', 'Farms, water and, from the Town stage, electricity. A shortage slows everything.'),
        tip('shop', 'Earn money', 'Shops need customers and workers. Factories sell goods, but prices fall if you make too many.'),
        tip('happy', 'Keep spirits up', 'Parks, clinics, clean streets, jobs and fair taxes raise happiness.'),
        tip('link', 'Find combos', 'Buildings that fit together earn more side by side. The Missions panel lists them all.'),
        tip('chat', 'Listen to people', 'A heart over a home is a wish. Grant it for a reward, or leave it. There is no penalty.'),
        tip('star', 'Landmarks', 'Built in three phases. A finished one helps the whole city for good, and there is only one of each.'),
        tip('water', 'Bridges', 'Drag a road across water to build a bridge. It costs more, but opens new land.'),
        tip('flask', 'Research and land', 'Spend tech points on upgrades and buy land marked with a sign.'),
        tip('warn', 'In trouble?', 'Close buildings, change the tax rate or take a loan. The council helps out if the city stays in debt.'),
        tip('build', 'Keyboard', 'Arrows move, + and - zoom, Space stops time, 1 2 3 set the speed, B opens Build, R turns a building.')),
      this.footer(button('Got it', () => this.close(), { class: 'green', icon: 'check', id: 'help-done' })));
  }

  /** The save could not be read when the game started. */
  loadProblem(result: LoadResult, retry: () => void): void {
    const unavailable = result.status === 'unavailable';
    this.open('load', '', 'Saved city problem', null,
      this.heading('warn', unavailable ? 'Saved city not found' : 'Saved city is damaged'),
      h('p', {}, unavailable ? 'Your saved city could not be loaded. It has not been changed. Try again, or start a new one.' : 'The saved data could not be read. You can try again or start a new city.'),
      this.footer(
        button('New City', () => this.close(), { class: 'grey', id: 'load-new' }),
        button('Try Again', () => { this.closeAll(); retry(); }, { class: 'green', icon: 'rotate', id: 'load-retry' })));
  }

  // ---- City moments ---------------------------------------------------------

  event(): void {
    this.later(() => {
      const city = this.ui.game.city;
      const e = city?.state.pendingEvent ? eventDef(city.state.pendingEvent) : undefined;
      if (!city || !e) return;
      const choose = (i: number): void => {
        if (!this.ui.game.attempt(city.resolveEvent(i))) return;
        this.ui.game.audio.play('good');
        this.close();
        if (e.id === 'tourism') this.ui.game.celebrate(8);
      };
      this.open('event', e.tone, e.name, null,
        this.heading(e.icon, e.name), h('p', {}, e.description),
        h('div', { class: 'choices' }, e.choices.map((c, i) => {
          const cost = city.eventMoney(c.cost);
          return button([
            h('span', {}, h('b', {}, c.label), h('small', {}, c.detail)),
            h('span', { class: 'cost' }, cost > 0 ? `-${price(cost)}` : c.gain ? `+${price(city.eventMoney(c.gain))}` : 'Free'),
          ], () => choose(i), { class: `choice ${i === 0 ? 'green' : 'blue'}`, disabled: cost > city.state.treasury, id: `choice-${i}` });
        })));
    });
  }

  stage(s: StageDef): void {
    this.later(() => {
      const fresh = BUILDINGS.filter((b) => b.stage === s.stage && !b.unique).slice(0, 8);
      const next = STAGES[s.stage];
      const done = (): void => { this.close(); this.ui.game.celebrate(7); };
      this.open('stage', 'celebrate', `${s.name} reached`, done,
        h('div', { class: 'ribbon' }, icon('star', 3), h('h2', {}, `You are now a ${s.name}!`), icon('star', 3)),
        h('p', {}, s.tagline),
        h('h3', {}, 'New to build'),
        h('div', { class: 'gallery' }, fresh.map((b) => h('figure', {}, this.ui.picture(portrait(b), 76, 64), h('figcaption', {}, b.name)))),
        s.stage === 2 ? h('p', { class: 'tip' }, icon('power', 1), h('span', {}, 'Buildings now use electricity. Build a Power Station soon.')) : null,
        next ? h('p', { class: 'hint' }, `Next goal: ${next.name}. Open City to see what it takes.`) : null,
        this.footer(button('Keep Building', done, { class: 'green', icon: 'build', id: 'stage-ok' })));
    });
  }

  finished(): void {
    this.later(() => {
      const city = this.ui.game.city;
      if (!city) return;
      const done = (): void => { this.close(); this.ui.game.celebrate(14); };
      this.open('finished', 'celebrate', 'Metropolis complete', done,
        h('div', { class: 'ribbon' }, icon('trophy', 3), h('h2', {}, 'Metropolis Complete!'), icon('trophy', 3)),
        h('p', {}, `${city.state.name} took ${city.day} days to grow from a single road into a city of ${city.state.population.toLocaleString('en-US')} people.`),
        h('p', {}, 'You have reached the last goal in the game. Your city stays open, so keep building as long as you like.'),
        this.footer(button('Stay a While', done, { class: 'green', icon: 'city', id: 'finished-ok' })));
    });
  }

  crisis(): void {
    this.later(() => {
      this.open('crisis', 'bad', 'Out of money', () => this.close(),
        this.heading('warn', 'Out of Money'),
        h('p', {}, 'The treasury is empty, so nothing new can be built. The city keeps running.'),
        h('p', {}, 'Shut down buildings you can spare, change the tax rate, or take a loan. If the debt lasts three days, the regional council steps in.'),
        this.footer(button('Later', () => this.close(), { class: 'grey' }), button('Open Economy', () => { this.close(); this.ui.show('economy'); }, { class: 'green', icon: 'chart', id: 'crisis-economy' })));
    });
  }
  relief(amount: number): void {
    this.later(() => {
      this.open('relief', 'good', 'Council relief', () => this.close(),
        this.heading('gift', 'Council Relief'),
        h('p', {}, `The regional council paid off the debt and added a little to restart: ${price(amount)}.`),
        h('p', {}, 'Keep income above upkeep from here.'),
        this.footer(button('Thank You', () => this.close(), { class: 'green', icon: 'check', id: 'relief-ok' })));
    });
  }
}
