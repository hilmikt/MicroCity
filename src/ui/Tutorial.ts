import type { City } from '../sim/City.ts';
import { button, h, icon } from './dom.ts';
import type { Ui } from './Ui.ts';

interface Step {
  title: string;
  text: string;
  /** Toolbar or HUD element to point at. */
  point?: string;
  done?: (city: City, ui: Ui) => boolean;
  next?: string;
}
const has = (c: City, ...ids: string[]): number => c.state.buildings.filter((b) => ids.includes(b.def)).length;
export const TUTORIAL_OVER = 99;

const STEPS: readonly Step[] = [
  { title: 'Welcome, Mayor!', text: 'The Town Hall is open and you have $10,000. Drag the map to look around. Pinch or scroll to zoom.', next: 'Start' },
  { title: 'Give people a home', text: 'Open Build and place two Small Houses next to the road.', point: '.tool-build', done: (c) => has(c, 'small_house', 'family_house') >= 2 },
  { title: 'Fresh water', text: 'Add a Water Well. You will find it under Services.', point: '.tool-build', done: (c) => has(c, 'water_well') >= 1 },
  { title: 'Something to eat', text: 'Place a Small Farm beside the road. It takes 2x2 tiles.', point: '.tool-build', done: (c) => has(c, 'small_farm', 'fishing_dock') >= 1 },
  { title: 'Make time fly', text: 'Building takes a few hours. Speed time up with 2x or 4x.', point: '.speed', done: (c, ui) => ui.game.clock.speed > 1 || c.state.stats.builtTotal >= 4 },
  { title: 'Open a shop', text: 'New citizens pay tax and go shopping. Build a Grocery Store.', point: '.tool-build', done: (c) => has(c, 'grocery_store', 'general_store') >= 1 },
  { title: 'Room to grow', text: 'Choose Roads and drag from the end of the road to lay at least three more tiles.', point: '.tool-roads', done: (c) => c.state.stats.roadsBuilt >= 3 },
  { title: 'Collect rewards', text: 'Missions pay money and tech points. Collect one when it is ready.', point: '.tool-missions', done: (c) => c.state.missionsClaimed.length >= 1 },
  { title: 'It is all yours', text: 'Reach 50 happy citizens and a steady profit to become a Town. City shows what is missing.', point: '.tool-overview', next: 'Finish' },
];

/** Short guided start. Steps complete by themselves when the player does the thing. */
export class Tutorial {
  readonly el: HTMLElement;
  private readonly ui: Ui;
  private shown = -1;
  private pointed: Element | null = null;

  constructor(ui: Ui) {
    this.ui = ui;
    this.el = h('aside', { class: 'tutorial', hidden: true, 'aria-live': 'polite' });
  }

  private advance(to: number): void {
    const city = this.ui.game.city;
    if (!city) return;
    city.state.tutorial = to >= STEPS.length ? TUTORIAL_OVER : to;
    this.ui.game.saves.request();
    this.refresh();
  }

  refresh(): void {
    const city = this.ui.game.city;
    const at = city && !this.ui.game.inMenu ? city.state.tutorial : TUTORIAL_OVER;
    const step = STEPS[at];
    if (!city || !step) {
      this.el.hidden = true;
      this.shown = -1;
      this.aim(null);
      return;
    }
    if (step.done?.(city, this.ui)) { this.ui.game.audio.play('good'); this.advance(at + 1); return; }
    this.aim(step.point ?? null);
    if (this.shown === at) return;
    this.shown = at;
    this.el.hidden = false;
    this.el.replaceChildren(
      h('div', { class: 'tut-head' }, icon('star', 1), h('b', {}, step.title), h('small', {}, `${at + 1}/${STEPS.length}`)),
      h('p', {}, step.text),
      h('div', { class: 'tut-actions' }, button('Skip tour', () => this.advance(STEPS.length), { class: 'link', id: 'tut-skip' }), step.next ? button(step.next, () => this.advance(at + 1), { class: 'green', id: 'tut-next' }) : null));
  }

  private aim(selector: string | null): void {
    const el = selector ? this.ui.root.querySelector(selector) : null;
    if (el === this.pointed) return;
    this.pointed?.classList.remove('hint-here');
    el?.classList.add('hint-here');
    this.pointed = el;
  }
}
