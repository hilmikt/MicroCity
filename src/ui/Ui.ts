import { buildingDef } from '../data/buildings.ts';
import { stageDef } from '../data/stages.ts';
import type { GameView, Game } from '../app/Game.ts';
import type { MapId } from '../data/maps.ts';
import { TERRAIN, frameInfo, pageKey, terrainKey } from '../render/atlas.ts';
import type { CityEvent } from '../sim/City.ts';
import type { Building } from '../sim/state.ts';
import { Dialogs } from './Dialogs.ts';
import { button, h, icon, thumbnail } from './dom.ts';
import { Hud } from './Hud.ts';
import { buildingPanel } from './panels/building.ts';
import { catalogue } from './panels/catalogue.ts';
import { economy } from './panels/economy.ts';
import { missions } from './panels/missions.ts';
import { overview } from './panels/overview.ts';
import { requestPanel } from './panels/request.ts';
import { research } from './panels/research.ts';
import { zonePanel } from './panels/zone.ts';
import { ToolBar } from './ToolBar.ts';
import { Tutorial } from './Tutorial.ts';

export interface Panel {
  id: string;
  title: string;
  icon: string;
  /** Changes whenever the content would look different. Cheap: called several times a second. */
  key(): string;
  render(): (Node | null)[];
  /** Returning false closes the panel, for example when its building is gone. */
  alive?(): boolean;
  onClose?(): void;
}
export type DrawerId = 'build' | 'economy' | 'research' | 'missions' | 'overview';

/** Owns every DOM element of the interface. */
export class Ui implements GameView {
  readonly game: Game;
  readonly root: HTMLElement;
  readonly dialogs: Dialogs;
  readonly hud: Hud;
  readonly tools: ToolBar;
  readonly tutorial: Tutorial;
  /** Remembered between openings. */
  tab = { build: 'residential', missions: 'missions' };
  private panel: Panel | null = null;
  private panelKey = '';
  private readonly drawer: HTMLElement;
  private readonly body: HTMLElement;
  private readonly head: HTMLElement;
  private readonly toasts: HTMLElement;
  private readonly saveNote: HTMLElement;
  private pressing = false;
  private lastRefresh = 0;
  private notes: { text: string; at: number }[] = [];

  constructor(game: Game, root: HTMLElement) {
    this.game = game;
    this.root = root;
    game.view = this;
    this.hud = new Hud(this);
    this.tools = new ToolBar(this);
    this.tutorial = new Tutorial(this);
    this.head = h('header', { class: 'panel-head' });
    this.body = h('div', { class: 'panel-body' });
    this.drawer = h('section', { class: 'drawer', hidden: true, role: 'region' }, this.head, this.body);
    this.toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    this.saveNote = h('div', { class: 'save-note', hidden: true }, icon('save', 1), h('span', {}, 'Saved'));
    root.append(this.hud.el, this.tutorial.el, this.drawer, this.tools.el, this.toasts, this.saveNote);
    this.dialogs = new Dialogs(this, root);
    // Content is never swapped while a finger is down, or taps would be lost.
    root.addEventListener('pointerdown', () => { this.pressing = true; game.audio.unlock(); });
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { this.pressing = false; });
    game.scene?.game.canvas.addEventListener('pointerdown', () => game.audio.unlock());
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b && !b.dataset['quiet']) game.audio.play('click');
    });
    window.addEventListener('keydown', (e) => this.key(e));
  }

  /** Building picture for panels and cards. */
  picture(frame: string, w: number, hh: number): HTMLCanvasElement {
    const f = frameInfo(frame);
    return thumbnail(this.game.scene.textures.get(pageKey(f.page)).getSourceImage() as HTMLImageElement, f, w, hh);
  }

  /** A whole map, seen from far away. */
  mapPicture(map: MapId, w: number, hh: number): HTMLCanvasElement {
    return thumbnail(this.game.scene.textures.get(terrainKey(map)).getSourceImage() as HTMLImageElement, { page: 0, x: 0, y: 0, w: TERRAIN.w, h: TERRAIN.h, ax: 0, ay: 0 }, w, hh, true);
  }

  // ---- Panels ---------------------------------------------------------------

  get openPanel(): string | null { return this.panel?.id ?? null; }

  toggle(id: DrawerId): void {
    if (this.panel?.id === id) { this.close(); return; }
    this.show(id);
  }
  show(id: DrawerId): void {
    if (this.game.scene.mode.kind !== 'view') this.game.setMode({ kind: 'view' });
    const make = { build: catalogue, economy, research, missions, overview }[id];
    this.open(make(this));
  }
  open(panel: Panel): void {
    this.panel?.onClose?.();
    if (panel.id !== 'building') this.game.scene.select(null);
    this.panel = panel;
    this.panelKey = '';
    this.drawer.hidden = false;
    this.drawer.className = `drawer drawer-${panel.id}`;
    this.drawer.setAttribute('aria-label', panel.title);
    this.root.classList.add('has-drawer');
    this.refreshPanel(true);
    this.body.scrollTop = 0;
    this.tools.refresh();
  }
  close(): void {
    if (!this.panel) return;
    const p = this.panel;
    this.panel = null;
    p.onClose?.();
    this.game.scene.select(null);
    this.drawer.hidden = true;
    this.root.classList.remove('has-drawer');
    this.tools.refresh();
  }
  /** Redraw now, for example after a tab change. */
  refreshPanel(force = false): void {
    const p = this.panel;
    if (!p) return;
    if (p.alive && !p.alive()) { this.close(); return; }
    const key = p.key();
    if (!force && (key === this.panelKey || this.pressing)) return;
    this.panelKey = key;
    const focus = (document.activeElement as HTMLElement | null)?.dataset['id'];
    const top = this.body.scrollTop;
    this.head.replaceChildren(icon(p.icon), h('h2', {}, p.title), button('', () => this.close(), { class: 'square ghost', icon: 'close', label: 'Close', id: 'close' }));
    this.body.replaceChildren(...p.render().filter((n): n is Node => n !== null));
    this.body.scrollTop = top;
    if (focus) this.drawer.querySelector<HTMLElement>(`[data-id="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  // ---- GameView -------------------------------------------------------------

  frame(): void {
    const now = performance.now();
    if (now - this.lastRefresh < 200) return;
    this.lastRefresh = now;
    if (this.game.inMenu) return;
    this.hud.refresh();
    this.tools.refresh();
    this.refreshPanel();
    this.tutorial.refresh();
  }

  cityChanged(): void {
    this.close();
    this.root.classList.toggle('in-menu', this.game.inMenu);
    if (this.game.inMenu) { this.dialogs.menu(); return; }
    this.dialogs.closeAll();
    this.hud.refresh();
    this.tools.refresh();
    this.tutorial.refresh();
    if (this.game.city?.state.pendingEvent) this.dialogs.event();
  }

  modeChanged(): void {
    if (this.game.scene.mode.kind !== 'view') this.close();
    this.root.classList.toggle('placing', this.game.scene.mode.kind !== 'view');
    this.tools.modeChanged();
  }
  ghostMoved(): void { this.tools.refreshMode(); }
  roadPreview(tiles: { x: number; y: number }[], remove: boolean): void { this.tools.roadPreview(tiles, remove); }

  buildingTapped(b: Building): void {
    this.game.audio.play('open');
    this.open(buildingPanel(this, b.id));
    this.game.scene.select(b.id);
    // Glide to the middle of the part of the map that the panel leaves free.
    const r = this.drawer.getBoundingClientRect();
    const d = this.game.scene.rig.density;
    const side = r.width < window.innerWidth * 0.7;
    const right = side ? r.left : window.innerWidth;
    const bottom = side ? this.tools.el.getBoundingClientRect().top : r.top;
    const top = this.hud.el.getBoundingClientRect().bottom;
    this.game.scene.focusBuilding(b, ((right - window.innerWidth) / 2) * d, ((top + bottom - window.innerHeight) / 2) * d);
  }
  zoneTapped(id: number): void { this.game.audio.play('open'); this.open(zonePanel(this, id)); }
  groundTapped(): void { this.close(); }
  requestTapped(): void {
    if (!this.game.city?.state.request || this.game.scene.mode.kind !== 'view') return;
    this.game.audio.play('open');
    this.open(requestPanel(this));
  }

  toast(text: string, tone: 'info' | 'good' | 'bad' = 'info', name?: string): void {
    const now = performance.now();
    this.notes = this.notes.filter((n) => now - n.at < 1500);
    if (this.notes.some((n) => n.text === text)) return;
    this.notes.push({ text, at: now });
    const el = h('div', { class: `toast ${tone}` }, name ? icon(name) : null, h('span', {}, text));
    this.toasts.append(el);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, 3200);
  }

  saveStatus(status: 'saving' | 'saved' | 'failed'): void {
    if (status === 'saving') return;
    const label = this.saveNote.querySelector('span') as HTMLElement;
    label.textContent = status === 'saved' ? 'Saved' : 'Not saved yet, retrying';
    this.saveNote.classList.toggle('bad', status === 'failed');
    this.saveNote.hidden = false;
    this.saveNote.classList.remove('show');
    void this.saveNote.offsetWidth;
    this.saveNote.classList.add('show');
  }

  cityEvent(e: CityEvent): void {
    const toast = (text: string, tone: 'info' | 'good' | 'bad', name: string): void => this.toast(text, tone, name);
    switch (e.type) {
      case 'completed': {
        const { landmark, name } = buildingDef(e.building.def);
        if (!landmark) toast(e.upgrade ? `${this.game.nameOf(e.building)} is now level ${e.building.level}` : `${name} is open`, 'good', 'check');
        else if (e.building.level < 3) toast(`${name}: ${landmark.phases[e.building.level - 1]} done, next ${landmark.phases[e.building.level]}`, 'good', 'star');
        else { toast(`${name} is finished! ${landmark.reward}`, 'good', 'star'); this.game.celebrate(9); }
        break;
      }
      case 'mission': toast(`Mission complete: ${e.mission.name}`, 'good', 'scroll'); break;
      case 'achievement': toast(`Achievement: ${e.achievement.name}`, 'good', 'trophy'); break;
      case 'research': toast(`${e.research.name} researched`, 'good', 'flask'); break;
      case 'zone': toast(`${e.zone.name} is yours`, 'good', 'land'); break;
      case 'combo': toast(`New combo: ${e.combo.name} +${Math.round(e.combo.bonus * 100)}%`, 'good', 'link'); break;
      case 'request':
        if (e.phase === 'new') toast(`A citizen has a wish: ${e.def.title}`, 'info', 'chat');
        else if (e.phase === 'done') toast(e.def.thanks, 'good', 'chat');
        break;
      case 'relief': this.dialogs.relief(e.amount); break;
      case 'stage': this.dialogs.stage(stageDef(e.stage)); break;
      case 'finished': this.dialogs.finished(); break;
      case 'challenge': this.dialogs.challengeDone(e.challenge, e.stars); break;
      case 'day': {
        const c = this.game.city?.challenge;
        if (!c || this.game.city?.state.finished) break;
        if (e.day === c.days[0] + 1) toast('Now playing for two stars', 'info', 'star');
        else if (e.day === c.days[1] + 1) toast('One star is still yours. Take all the time you need', 'info', 'star');
        break;
      }
      case 'event': this.dialogs.event(); break;
      case 'finance':
        if (e.status === 'warning') toast('Money is running low. Check Economy.', 'bad', 'warn');
        else if (e.status === 'crisis') this.dialogs.crisis();
        else toast('Finances are stable again', 'good', 'coin');
        break;
      default: break;
    }
  }

  // ---- Keyboard ---------------------------------------------------------------

  private key(e: KeyboardEvent): void {
    if (this.game.sleeping || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      // Never preventDefault here: Escape also leaves full screen.
      if (this.dialogs.back()) return;
      if (this.game.inMenu) return;
      if (this.game.scene.mode.kind !== 'view') this.game.setMode({ kind: 'view' });
      else if (this.panel) this.close();
      else this.dialogs.pause();
      return;
    }
    if (this.dialogs.isOpen || this.game.inMenu) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT') return;
    const step = 90 * this.game.scene.rig.density;
    const rig = this.game.scene.rig;
    const onButton = target.tagName === 'BUTTON';
    switch (e.key.toLowerCase()) {
      case 'arrowleft': case 'a': rig.pan(step, 0); break;
      case 'arrowright': case 'd': rig.pan(-step, 0); break;
      case 'arrowup': case 'w': rig.pan(0, step); break;
      case 'arrowdown': case 's': rig.pan(0, -step); break;
      case '+': case '=': rig.zoomStep(1); break;
      case '-': case '_': rig.zoomStep(-1); break;
      case ' ': if (onButton) return; this.game.setSpeed(0); break;
      case '1': this.game.setSpeed(1); break;
      case '2': this.game.setSpeed(2); break;
      case '3': case '4': this.game.setSpeed(4); break;
      case 'b': this.toggle('build'); break;
      case 'r': this.game.rotateGhost(); break;
      case 'enter': if (onButton || this.game.scene.mode.kind !== 'place') return; this.game.confirmPlacement(); break;
      default: return;
    }
    e.preventDefault();
  }

  buildingName(id: string): string { return buildingDef(id).name; }
}
