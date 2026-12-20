import { BUILDINGS, portrait } from '../data/buildings.ts';
import type { ChallengeDef } from '../data/challenges.ts';
import { eventDef } from '../data/events.ts';
import { CITY_MEDALS, NEW_MAP_MEDALS, PERKS, PERK_LEVELS } from '../data/legacy.ts';
import { DEFAULT_MAP, MAPS, mapDef, type MapId } from '../data/maps.ts';
import { STAGES, type StageDef } from '../data/stages.ts';
import { dailyFor, dateKey, longDate, openDates, shortDate } from '../meta/daily.ts';
import { perkLines, perkPrice } from '../meta/profile.ts';
import type { LoadResult } from '../platform/SaveManager.ts';
import { button, h, icon, num, price, starRow } from './dom.ts';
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
    const today = dailyFor(dateKey(new Date()));
    const won = game.profile.stars[today.date] ?? 0;
    const { medals } = game.profile;
    // Nothing can be saved until the old save was read or given up, so nothing is offered that could get lost.
    const { locked } = game.saves;
    this.open('menu', 'main-menu', 'Main menu', null,
      h('h1', { class: 'logo' }, 'MicroCity'),
      h('p', { class: 'tagline' }, 'Small plots. Big plans.'),
      h('div', { class: 'menu-buttons' }, play,
        button('New City', () => this.newCity(), { class: city ? 'blue big' : 'green big', icon: 'build', id: 'new-city' }),
        locked ? null : button([h('span', {}, h('b', {}, 'Daily Challenge'), h('small', {}, today.challenge.name)), won ? starRow(won) : null], () => this.daily(), { class: 'gold big', icon: 'sun', id: 'daily' }),
        locked ? null : button([h('span', {}, 'Legacy'), medals ? h('span', { class: 'badge' }, String(medals)) : null], () => this.legacy(), { class: 'blue big third', icon: 'trophy', id: 'legacy' }),
        button('Help', () => this.help(), { class: 'blue big third', icon: 'scroll', id: 'help', label: 'How to play' }),
        button('Settings', () => this.settings(), { class: 'blue big third', icon: 'gear', id: 'settings' })),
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
        h('small', {}, icon('check', 1), m.good), h('small', {}, icon('warn', 1), m.bad),
        ...(game.profile.maps.includes(id) ? [h('small', {}, icon('trophy', 1), 'You have finished a city here')] : []));
    };
    const perks = perkLines(game.profile.perks);
    pick(map);
    const input = h('input', { type: 'text', maxlength: 18, value: name, 'aria-label': 'City name', autocomplete: 'off', spellcheck: 'false', 'data-id': 'city-name' });
    const start = (): void => game.newCity(input.value.trim().slice(0, 18) || name, map);
    const suggest = (): void => { name = CITY_NAMES[(CITY_NAMES.indexOf(name) + 1) % CITY_NAMES.length] as string; input.value = name; };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
    const go = button('Found the City', start, { class: 'green', icon: 'check', id: 'found' });
    go.dataset['focus'] = '1';
    this.open('new', 'dialog-new', 'New city', () => this.close(),
      this.heading('home', perks.length ? 'New City+' : 'New City'),
      game.city ? h('p', { class: 'caution' }, icon('warn', 1), h('span', {}, `This replaces ${game.city.state.name}. It cannot be undone.`)) : null,
      h('label', { class: 'field' }, h('span', {}, 'What will you call it?'), h('span', { class: 'field-row' }, input, button('', suggest, { icon: 'rotate', class: 'square blue', label: 'Suggest another name' }))),
      h('div', { class: 'field' }, h('span', {}, 'Where will it stand?'), choices),
      about,
      perks.length ? h('p', { class: 'tip legacy-line' }, icon('trophy', 1), h('span', {}, `Your legacy: ${perks.join(', ')}.`)) : null,
      this.footer(button('Back', () => this.close(), { class: 'grey' }), go));
  }

  // ---- Daily challenge and legacy ---------------------------------------------

  /** Today's challenge, with the last days to catch up on. */
  daily(picked?: string): void {
    const { game } = this.ui;
    const dates = openDates(dateKey(new Date()));
    const { trial } = game;
    const runDate = trial?.state.challenge?.date;
    const over = trial?.state.finished === true;
    // A challenge that was started in time can be finished at any time.
    if (runDate && !over && !dates.includes(runDate)) dates.push(runDate);
    const body = h('div', { class: 'daily' });
    const foot = h('div', { class: 'row-buttons' });
    const days = h('div', { class: 'dates', role: 'radiogroup', 'aria-label': 'Day' }, dates.map((d, i) =>
      h('button', { type: 'button', role: 'radio', class: 'date', 'data-id': `date-${i}`, 'data-date': d, onclick: () => pick(d) }, h('b', {}, i === 0 ? 'Today' : shortDate(d).split(',')[0] ?? ''), starRow(game.profile.stars[d] ?? 0))));
    const pick = (date: string): void => {
      const { challenge: c, twist } = dailyFor(date);
      for (const b of days.children) b.setAttribute('aria-checked', String((b as HTMLElement).dataset['date'] === date));
      const best = game.profile.stars[date] ?? 0;
      const show = (g: ChallengeDef['goals'][number]): string => (g.unit === 'money' ? price(g.target) : g.unit === 'percent' ? `${g.target}%` : num(g.target));
      const line = (pic: string, text: string): HTMLElement => h('small', {}, icon(pic, 1), h('span', {}, text));
      body.replaceChildren(
        h('div', { class: 'daily-head' }, this.ui.mapPicture(c.map, 96, 54), h('div', {}, h('small', {}, longDate(date)), h('b', {}, c.name))),
        h('p', {}, c.blurb),
        h('div', { class: 'map-about' }, h('b', {}, 'Reach'), ...c.goals.map((g) => line('check', `${g.label}: ${show(g)}`)),
          h('b', {}, 'Rules'), ...c.rules.map((r) => line('scroll', r)), line(twist.icon, `Bonus of the day: ${twist.text}`)),
        h('div', { class: 'star-table' }, starRow(3), h('span', {}, `by day ${c.days[0]}`), starRow(2), h('span', {}, `by day ${c.days[1]}`), starRow(1), h('span', {}, 'any time. You cannot lose')));
      const start = (): void => game.startChallenge(date);
      const open = runDate === date;
      const go = open && !over
        ? button('Continue', () => game.enterCity(trial), { class: 'green', icon: 'play', id: 'daily-go' })
        : button(best ? 'Play Again' : 'Start', start, { class: 'green', icon: 'play', id: 'daily-go' });
      foot.replaceChildren(button('Back', () => this.close(), { class: 'grey', id: 'daily-back' }),
        !open ? '' : over ? button('Visit', () => game.enterCity(trial), { class: 'blue', icon: 'city', id: 'daily-visit' }) : button('Start Over', start, { class: 'grey', icon: 'rotate', id: 'daily-restart' }), go);
      warning.hidden = !trial || over || open;
    };
    const warning = h('p', { class: 'caution' }, icon('warn', 1), h('span', {}, `Starting this ends your open challenge, ${trial?.state.name ?? ''}.`));
    this.open('daily', 'tall', 'Daily challenge', () => this.close(),
      this.heading('sun', 'Daily Challenge'), h('div', { class: 'daily scroll', tabindex: 0 }, days, warning, body), foot);
    pick(picked ?? (runDate && dates.includes(runDate) ? runDate : dates[0] as string));
    foot.querySelector<HTMLElement>('[data-id=daily-go]')?.focus({ preventScroll: true });
  }

  challengeDone(c: ChallengeDef, stars: number): void {
    const { lastMedals } = this.ui.game;
    this.later(() => {
      const city = this.ui.game.city;
      if (!city) return;
      const stay = (): void => { this.close(); this.ui.game.celebrate(8); };
      this.open('challenge', 'celebrate', 'Challenge complete', stay,
        h('div', { class: 'ribbon' }, h('h2', {}, 'Challenge Complete!')),
        h('div', { class: 'big-stars' }, starRow(stars, 3)),
        h('p', {}, `${c.name} took you ${city.day} ${city.day === 1 ? 'day' : 'days'}.${stars < 3 ? ` Finish by day ${c.days[stars === 1 ? 1 : 0]} for another star.` : ' Nobody does it better.'}`),
        h('p', { class: 'tip' }, icon('trophy', 1), h('span', {}, lastMedals ? `+${lastMedals} ${lastMedals === 1 ? 'medal' : 'medals'} for your legacy. A new challenge opens every day.` : 'You already have the medals for this result.')),
        this.footer(button('Keep Playing', stay, { class: 'grey', id: 'challenge-stay' }), button('Main Menu', () => this.ui.game.showMenu(), { class: 'green', icon: 'home', id: 'challenge-menu' })));
    });
  }

  /** Where medals turn into permanent bonuses. */
  legacy(): void {
    const { game } = this.ui;
    const p = game.profile;
    const purse = h('b', {});
    const rows = h('div', { class: 'rows scroll', tabindex: 0 });
    const draw = (): void => {
      purse.textContent = String(p.medals);
      rows.replaceChildren(...PERKS.map((perk) => {
        const level = p.perks[perk.id] ?? 0;
        const cost = perkPrice(p, perk.id);
        const buy = (): void => {
          if (!game.buyPerk(perk.id)) { this.ui.toast(`You need ${cost} medals for this`, 'bad', 'trophy'); return; }
          draw();
          rows.querySelector<HTMLElement>(`[data-id=perk-${perk.id}]`)?.focus({ preventScroll: true });
        };
        return h('div', { class: `row ${level ? 'done' : ''}` }, icon(perk.icon),
          h('span', { class: 'row-text' }, h('b', {}, perk.name, h('span', { class: 'pips', role: 'img', 'aria-label': `Level ${level} of ${PERK_LEVELS}` }, perk.levels.map((_, i) => h('i', { class: i < level ? 'on' : '' })))),
            level ? h('small', {}, perk.levels[level - 1]) : null,
            cost === null ? null : h('small', { class: 'dim' }, `${level ? 'Next: ' : ''}${perk.levels[level]}`)),
          cost === null ? icon('check') : button(String(cost), buy, { class: 'green', icon: 'trophy', id: `perk-${perk.id}`, label: `Improve ${perk.name} for ${cost} medals`, disabled: p.medals < cost }));
      }));
    };
    draw();
    const done = button('Done', () => this.close(), { class: 'green', icon: 'check', id: 'legacy-done' });
    done.dataset['focus'] = '1';
    this.open('legacy', 'tall', 'Legacy', () => { this.close(); },
      h('header', {}, icon('trophy', 3), h('h2', {}, 'Legacy'), h('span', { class: 'purse' }, icon('trophy', 1), purse)),
      h('p', { class: 'hint' }, `Bonuses for every city you found from now on. Earn medals with daily stars (1 each) and finished cities (${CITY_MEDALS}, and ${NEW_MAP_MEDALS} more on a new map).`),
      rows, this.footer(done));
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
        tip('sun', 'Daily Challenge', 'A short game with its own rules, new every day. The last seven days stay open, so you never miss out.'),
        tip('trophy', 'Legacy', 'Stars and finished cities earn medals. Spend them on bonuses that help every new city.'),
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
      h('p', {}, unavailable ? 'Your saved city could not be loaded. It has not been changed. Try again, or start a new city. That replaces the saved one, and the medals with it.' : 'The saved data could not be read. You can try again or start a new city.'),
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
    const { lastMedals } = this.ui.game;
    this.later(() => {
      const city = this.ui.game.city;
      if (!city) return;
      const done = (): void => { this.close(); this.ui.game.celebrate(14); };
      this.open('finished', 'celebrate', 'Metropolis complete', done,
        h('div', { class: 'ribbon' }, icon('trophy', 3), h('h2', {}, 'Metropolis Complete!'), icon('trophy', 3)),
        h('p', {}, `${city.state.name} took ${city.day} days to grow from a single road into a city of ${city.state.population.toLocaleString('en-US')} people.`),
        lastMedals ? h('p', { class: 'tip' }, icon('trophy', 1), h('span', {}, `+${lastMedals} medals for your legacy. Spend them, and your next city starts stronger.`)) : null,
        h('p', {}, 'Your city stays open, so keep building as long as you like. Or try another map.'),
        this.footer(button('Legacy', () => { this.close(); this.legacy(); }, { class: 'blue', icon: 'trophy', id: 'finished-legacy' }), button('Stay a While', done, { class: 'green', icon: 'city', id: 'finished-ok' })));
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
