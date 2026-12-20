import * as Phaser from 'phaser';
import { AudioEngine } from '../audio/AudioEngine.ts';
import { buildingDef } from '../data/buildings.ts';
import { DEFAULT_MAP, type MapId } from '../data/maps.ts';
import type { PerkId } from '../data/legacy.ts';
import { challengeCity, dailyFor } from '../meta/daily.ts';
import { buyPerk, emptyProfile, foundCity, recordStars, rewardCity, type Profile } from '../meta/profile.ts';
import type { BuildingDef } from '../data/types.ts';
import { AdManager } from '../platform/ads/AdManager.ts';
import type { PlatformAdapter } from '../platform/PlatformAdapter.ts';
import { SaveManager, type LoadResult } from '../platform/SaveManager.ts';
import { DEFAULT_SETTINGS, type Settings } from '../platform/saveCodec.ts';
import { CityScene, type Mode } from '../render/CityScene.ts';
import { City, type CityEvent, type Result } from '../sim/City.ts';
import { outputBonusAt } from '../sim/grid.ts';
import { SimClock, type Speed } from '../sim/SimClock.ts';
import type { Building } from '../sim/state.ts';
import { createDemoCity } from './demoCity.ts';

/** What the interface has to react to. Implemented by the UI, injected so the game does not depend on it. */
export interface GameView {
  cityEvent(e: CityEvent): void;
  cityChanged(): void;
  modeChanged(): void;
  buildingTapped(b: Building): void;
  zoneTapped(id: number): void;
  groundTapped(): void;
  requestTapped(): void;
  ghostMoved(): void;
  roadPreview(tiles: { x: number; y: number }[], remove: boolean): void;
  toast(text: string, tone?: 'info' | 'good' | 'bad', icon?: string): void;
  saveStatus(status: 'saving' | 'saved' | 'failed'): void;
  frame(): void;
}

const VISUAL_PACE: Record<Speed, number> = { 1: 1, 2: 1.6, 4: 2.4 };
const AUTOSAVE_MS = 30_000;

/** Connects simulation, rendering, sound, saving and interface. */
export class Game {
  readonly platform: PlatformAdapter;
  readonly saves: SaveManager;
  readonly audio: AudioEngine;
  readonly ads: AdManager;
  readonly clock: SimClock;
  settings: Settings = { ...DEFAULT_SETTINGS };
  /** The city on screen: the player's own one, or the challenge. */
  city: City | null = null;
  /** The player's own city. */
  main: City | null = null;
  /** The challenge that was started last. */
  trial: City | null = null;
  profile: Profile = emptyProfile();
  /** Medals won by the last finished city or challenge. */
  lastMedals = 0;
  scene!: CityScene;
  phaser!: Phaser.Game;
  view!: GameView;
  /** True while the main menu shows the showcase city. */
  inMenu = true;
  private demo: City | null = null;
  private sinceSave = 0;
  private bestSent = 0;
  private asleep = false;
  private unsubscribe: (() => void) | null = null;
  private frameTimes: number[] = [];
  private density = 1;
  private lowPower = false;

  constructor(platform: PlatformAdapter) {
    this.platform = platform;
    this.saves = new SaveManager(platform, () => ({
      settings: this.settings, city: this.main?.state ?? null, trial: this.trial?.state ?? null, profile: this.profile,
    }));
    this.saves.onStatus = (s) => this.view.saveStatus(s);
    this.audio = new AudioEngine(platform.isAudioEnabled());
    this.ads = new AdManager(() => this.city);
    this.clock = new SimClock(() => this.city?.step());
    this.clock.hold('menu');
    platform.onAudioEnabledChange((on) => this.audio.setHostEnabled(on));
    platform.onPause(() => this.sleep());
    platform.onResume(() => this.wake());
  }

  // ---- Boot ---------------------------------------------------------------

  /** Starts Phaser and resolves once every asset is loaded. */
  startRenderer(parent: HTMLElement): Promise<void> {
    return new Promise((resolve) => {
      this.scene = new CityScene({
        ready: () => resolve(),
        frame: (ms) => this.frame(ms),
        tapBuilding: (b) => this.view.buildingTapped(b),
        tapZone: (id) => this.view.zoneTapped(id),
        tapGround: () => this.view.groundTapped(),
        tapRequest: (found) => { if (found) this.attempt(this.city?.findAnimal() ?? { ok: true }); else this.view.requestTapped(); },
        ghost: () => this.view.ghostMoved(),
        placeHere: () => { this.confirmPlacement(); },
        roads: (tiles, remove) => this.applyRoads(tiles, remove),
        roadPreview: (tiles, remove) => this.view.roadPreview(tiles, remove),
        cancelTool: () => { if (this.scene.mode.kind !== 'view') this.setMode({ kind: 'view' }); },
      });
      this.phaser = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        width: 320,
        height: 240,
        backgroundColor: '#8fc7dc',
        pixelArt: true,
        roundPixels: false,
        powerPreference: 'high-performance',
        banner: false,
        disableContextMenu: true,
        audio: { noAudio: true },
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scale: { mode: Phaser.Scale.NONE },
        fps: { smoothStep: false },
        scene: this.scene,
      });
      this.watchSize(parent);
    });
  }

  private watchSize(parent: HTMLElement): void {
    const fit = (): void => {
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      // The host may start with an empty viewport and size it later.
      if (w < 1 || h < 1) return;
      this.density = Math.min(this.lowPower ? 1 : 2, Math.max(1, window.devicePixelRatio || 1));
      const first = this.scene.rig.density === 1 && this.phaser.scale.width === 320;
      this.phaser.scale.resize(Math.round(w * this.density), Math.round(h * this.density));
      // After the resize: Phaser's resize leaves the size on the page alone when the zoom is 1.
      this.phaser.scale.setZoom(1 / this.density);
      this.scene.rig.resize(Math.round(w * this.density), Math.round(h * this.density), this.density);
      if (first) this.scene.rig.frameStart();
    };
    new ResizeObserver(fit).observe(parent);
    window.addEventListener('resize', fit);
    this.refit = fit;
    fit();
  }
  private refit: () => void = () => {};

  applyLoad(result: LoadResult): void {
    this.settings = { ...result.file.settings };
    this.applySettings();
    this.main = result.file.city ? new City(result.file.city) : null;
    this.trial = result.file.trial ? new City(result.file.trial) : null;
    this.profile = result.file.profile ?? emptyProfile();
    this.city = this.main;
    this.bestSent = 0;
    // Cities that were finished before medals existed are paid as well.
    if (this.main && rewardCity(this.profile, this.main.state)) this.saves.request();
  }

  applySettings(): void {
    this.audio.setMusic(this.settings.music);
    this.audio.setSound(this.settings.sound);
    if (!this.scene) return;
    this.scene.dayNight = this.settings.dayNight;
    this.scene.weatherOn = this.settings.weather;
  }

  // ---- Menu and cities ------------------------------------------------------

  showMenu(): void {
    // At startup nothing has changed yet, and YouTube expects no save before the game is ready.
    if (!this.inMenu) void this.saves.flush();
    this.inMenu = true;
    this.city = this.main;
    this.clock.hold('menu');
    this.demo ??= createDemoCity();
    this.listen(null);
    this.scene.setCity(this.demo, true);
    this.scene.rig.frameStart();
    this.view.cityChanged();
  }
  newCity(name: string, map: MapId = DEFAULT_MAP): void {
    this.saves.allowOverwrite();
    this.main = new City(foundCity(name, (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0, map, this.profile.perks));
    this.bestSent = 0;
    this.clock.speed = 1;
    this.clock.paused = false;
    this.enterCity();
    this.saves.request();
  }
  /** Starts the challenge of a date from the beginning. The player's own city is not touched. */
  startChallenge(date: string): void {
    this.trial = new City(challengeCity(dailyFor(date)));
    this.clock.speed = 1;
    this.clock.paused = false;
    this.enterCity(this.trial);
    this.saves.request();
  }
  buyPerk(id: PerkId): boolean {
    if (!buyPerk(this.profile, id)) { this.audio.play('error'); return false; }
    this.audio.play('good');
    this.saves.request();
    return true;
  }
  enterCity(city: City | null = this.main): void {
    if (!city) return;
    this.city = city;
    this.inMenu = false;
    this.demo = null;
    this.listen(this.city);
    this.scene.setCity(this.city);
    this.scene.rig.frameStart();
    this.clock.release('menu');
    this.view.cityChanged();
    if (this.city.state.pendingEvent) this.view.cityEvent({ type: 'layout' });
    this.scene.fireworks.onBurst = () => this.audio.play('firework');
    this.scene.sights.onLaunch = () => this.audio.play('launch');
    this.scene.weather.onFlash = () => this.audio.play('thunder');
  }

  /** Fireworks over whatever the player is looking at. */
  celebrate(seconds: number): void {
    if (this.inMenu) return;
    this.scene.fireworks.start(this.scene.rig.x, this.scene.rig.y, seconds);
  }

  private listen(city: City | null): void {
    this.unsubscribe?.();
    this.unsubscribe = city ? city.on((e) => this.onCityEvent(e)) : null;
  }

  private onCityEvent(e: CityEvent): void {
    switch (e.type) {
      case 'layout': this.scene.markLayout(); return;
      case 'placed': this.audio.play('place'); this.scene.burst(e.building); this.scene.floatText(e.building, `-$${e.building.invested.toLocaleString('en-US')}`, '#ffd0a8'); break;
      case 'completed': this.audio.play(e.upgrade ? 'upgrade' : 'complete'); this.scene.burst(e.building, 0xfff2b0); break;
      case 'demolished': this.audio.play('demolish'); this.scene.burst(e.building, 0xb9a48c); break;
      case 'research': this.audio.play('research'); break;
      case 'stage': this.audio.play('stage'); this.celebrate(5); break;
      case 'finished':
        this.audio.play('stage');
        this.celebrate(5);
        this.lastMedals = this.city ? rewardCity(this.profile, this.city.state) : 0;
        break;
      case 'challenge':
        this.audio.play('stage');
        this.celebrate(6);
        this.lastMedals = recordStars(this.profile, this.city?.state.challenge?.date ?? '', e.stars);
        break;
      case 'combo': {
        this.audio.play('combo');
        this.scene.floatText(e.building, `${e.combo.name}!`, '#ffe07a');
        for (const id of this.city?.grid.combos.get(e.combo.id) ?? []) { const b = this.city?.byId(id); if (b) this.scene.burst(b, 0xffe07a); }
        break;
      }
      case 'request':
        this.audio.play(e.phase === 'done' ? 'good' : e.phase === 'new' ? 'request' : 'click');
        if (e.phase === 'done') { const b = this.city?.byId(e.request.building); if (b) { this.scene.burst(b, 0xffb3c0); this.scene.floatText(b, `+$${e.reward.toLocaleString('en-US')}`, '#ffe07a'); } }
        break;
      case 'mission': case 'achievement': case 'relief': this.audio.play('good'); break;
      case 'event': this.audio.play('event'); break;
      case 'zone': this.audio.play('coin'); break;
      case 'finance': if (e.status !== 'stable') this.audio.play('error'); break;
      case 'day': break;
    }
    this.view.cityEvent(e);
    this.saves.request();
    this.reportScore();
  }

  private reportScore(): void {
    // Only the player's own city counts, or a challenge could end up as the best score.
    const best = this.main?.state.stats.peakPopulation ?? 0;
    if (best <= this.bestSent) return;
    this.bestSent = best;
    this.platform.sendScore(best);
  }

  // ---- Frame and host signals ---------------------------------------------

  private frame(ms: number): number {
    // The interface is created once the fonts are in, a moment after the first frames.
    if (!this.view) return 0;
    this.watchPerformance(ms);
    this.view.frame();
    this.audio.setRain(this.inMenu || !this.clock.running ? 0 : this.scene.weather.rain);
    if (this.inMenu) return 1;
    this.clock.advance(ms);
    if (this.clock.running) {
      this.sinceSave += ms;
      if (this.sinceSave > AUTOSAVE_MS) { this.sinceSave = 0; this.saves.request(); this.reportScore(); }
    }
    return this.clock.running ? VISUAL_PACE[this.clock.speed] : 0;
  }

  /** Steps down resolution and effects once if the device cannot keep up. */
  private watchPerformance(ms: number): void {
    if (this.lowPower || ms > 400) return;
    this.frameTimes.push(ms);
    if (this.frameTimes.length < 240) return;
    const average = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (average < 26) return;
    this.lowPower = true;
    this.scene.quality = 0.5;
    this.refit();
  }

  /** The host paused the game: stop the loop, drawing, input and sound, and save. */
  private sleep(): void {
    if (this.asleep) return;
    this.asleep = true;
    void this.saves.flush();
    this.audio.suspend();
    if (this.scene?.pointer) { this.scene.pointer.cancel(); this.scene.pointer.enabled = false; }
    document.documentElement.inert = true;
    this.phaser?.loop.sleep();
  }
  private wake(): void {
    if (!this.asleep) return;
    this.asleep = false;
    document.documentElement.inert = false;
    if (this.scene?.pointer) this.scene.pointer.enabled = true;
    this.phaser?.loop.wake(true);
    this.audio.resume();
  }
  get sleeping(): boolean { return this.asleep; }

  // ---- Player actions -------------------------------------------------------

  /** Reports a refused action. Returns whether it succeeded. */
  attempt(r: Result): boolean {
    if (r.ok) { this.saves.request(); return true; }
    this.audio.play('error');
    this.view.toast(r.reason, 'bad', 'warn');
    return false;
  }

  setMode(mode: Mode): void {
    this.scene.setMode(mode);
    this.view.modeChanged();
  }
  /** `near`: suggest a spot close to this building instead of the middle of the screen. */
  startPlacing(def: BuildingDef, near?: Building): void {
    const spot = this.scene.nearestSpot(def, 0, near);
    this.setMode({ kind: 'place', def, rot: 0, shown: true, ...spot });
    if (near) this.scene.focusBuilding(near);
    this.scene.refreshGhost();
    this.view.ghostMoved();
  }
  rotateGhost(): void {
    const m = this.scene.mode;
    if (m.kind !== 'place') return;
    m.rot = m.rot ? 0 : 1;
    this.audio.play('click');
    this.scene.refreshGhost();
    this.view.ghostMoved();
  }
  /** Builds at the ghost. Stays in placement mode so rows of houses are quick to lay. */
  confirmPlacement(): boolean {
    const m = this.scene.mode;
    const city = this.city;
    if (m.kind !== 'place' || !city) return false;
    if (!this.attempt(city.build(m.def.id, m.x, m.y, m.rot))) return false;
    if (city.state.treasury < city.priceOf(m.def)) { this.setMode({ kind: 'view' }); return true; }
    Object.assign(m, this.scene.nearestSpot(m.def, m.rot, { x: m.x, y: m.y }));
    this.scene.refreshGhost();
    this.view.ghostMoved();
    return true;
  }
  private applyRoads(tiles: { x: number; y: number }[], remove: boolean): void {
    const city = this.city;
    if (!city) return;
    if (remove) {
      let n = 0;
      let reason = '';
      for (const t of tiles) { const r = city.removeRoad(t.x, t.y); if (r.ok) n++; else reason = r.reason; }
      if (n) { this.audio.play('demolish'); this.saves.request(); } else this.attempt({ ok: false, reason });
    } else {
      const { laid, reason } = city.buildRoads(tiles);
      if (laid) { this.audio.play('road'); this.saves.request(); }
      if (reason && (!laid || reason === 'Not enough money.')) this.attempt({ ok: false, reason });
    }
    this.view.roadPreview([], remove);
  }
  setSpeed(speed: Speed | 0): void {
    if (speed === 0) this.clock.paused = !this.clock.paused;
    else { this.clock.paused = false; this.clock.speed = speed; }
    this.audio.play('click');
  }
  landBonus(defId: string, x: number, y: number, rot: 0 | 1): number {
    return this.city ? outputBonusAt(this.city.state.map, buildingDef(defId), x, y, rot, new Set(this.city.state.cleared)) : 1;
  }
  nameOf(b: Building): string { return buildingDef(b.def).name; }
}
