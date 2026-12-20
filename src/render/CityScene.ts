import * as Phaser from 'phaser';
import { buildingDef } from '../data/buildings.ts';
import type { BuildingDef } from '../data/types.ts';
import { DEFAULT_MAP, mapDef, type WorldMap } from '../data/maps.ts';
import { MAP_SIZE, ZONE_SIZE, inBounds, tileIndex, tileX, tileY, zoneIdAt } from '../data/world.ts';
import type { City } from '../sim/City.ts';
import { currentTerrain, footprint } from '../sim/grid.ts';
import type { Building } from '../sim/state.ts';
import { ICONS, TERRAIN, applyFrame, frameInfo, hasFrame, queueAssets, registerFrames, smokePoints, terrainKey } from './atlas.ts';
import { requestDef } from '../data/requests.ts';
import { CLIMATES } from '../data/weather.ts';
import { climateOf, seasonOn, weatherNow } from '../sim/weather.ts';
import { CameraRig } from './CameraRig.ts';
import { DUSK, NOON, blend, lightAt, multiply, type Light } from './daylight.ts';
import { drawOrder, type Footprint } from './depth.ts';
import { Fireworks } from './Fireworks.ts';
import { toTile, toWorld } from './iso.ts';
import { LandmarkLife } from './LandmarkLife.ts';
import { ParkLife } from './ParkLife.ts';
import { PointerInput } from './PointerInput.ts';
import { SkinPainter, type Skin } from './skin.ts';
import { SkyLife } from './SkyLife.ts';
import { DIRS, Traffic, type Agent } from './traffic.ts';
import { WeatherLayer } from './WeatherLayer.ts';

export type Mode =
  | { kind: 'view' }
  | { kind: 'place'; def: BuildingDef; x: number; y: number; rot: 0 | 1; shown: boolean }
  | { kind: 'road' }
  | { kind: 'unroad' };

export interface SceneHooks {
  ready(): void;
  /** Runs the simulation. Returns how fast visuals should move (0 = paused). */
  frame(realMs: number): number;
  tapBuilding(b: Building): void;
  tapZone(id: number): void;
  tapGround(): void;
  /** The open request was tapped: its home, or the animal everyone is looking for. */
  tapRequest(found: boolean): void;
  /** The ghost moved, or its validity changed. */
  ghost(): void;
  /** A mouse click on the map while placing. */
  placeHere(): void;
  roads(tiles: { x: number; y: number }[], remove: boolean): void;
  roadPreview(tiles: { x: number; y: number }[], remove: boolean): void;
  cancelTool(): void;
}

interface Visual {
  key: string;
  img: Phaser.GameObjects.Image;
  light: Phaser.GameObjects.Image | null;
  rank: number;
  locked: boolean;
  building: Building | null;
  frame: string;
  wx: number;
  wy: number;
}
interface Puff { img: Phaser.GameObjects.Image; life: number; span: number; vx: number; vy: number; grow: number; alpha: number }
interface AgentView { img: Phaser.GameObjects.Image; light: Phaser.GameObjects.Image | null; dog: Phaser.GameObjects.Image | null }
interface Boat { img: Phaser.GameObjects.Image; x: number; y: number; tx: number; ty: number; dir: number }

const DEPTH = { terrain: -1e6, road: -9e5, zones: -8e5, ground: -7e5, fx: 1e5, shadow: 1.5e5, weather: 1.6e5, sky: 1.7e5, fireworks: 1.8e5, ghostTiles: 2e5, ghost: 2.1e5, icon: 3e5, text: 4e5 } as const;
const LOCKED_TINT = 0x9aa3c9;
const CLOSED_TINT = 0xa9a6b4;
/** Slight differences in wall colour, so a street of the same house does not look copied. */
const HOME_TONES = [0xffffff, 0xffdfc2, 0xffd0c4, 0xe9ffd9, 0xffffff, 0xeadcff, 0xfff3b8];
const GREEN = 0x9be36f;
const RED = 0xf0655a;
const GOLD = 0xffd75e;
/** CSS pixels around an animal that still count as tapping it. */
const CATCH = 30;

/** Draws the city and turns pointer gestures into intentions. Holds no game rules. */
export class CityScene extends Phaser.Scene {
  readonly rig = new CameraRig();
  mode: Mode = { kind: 'view' };
  /** Backdrop for the menu: no signs, borders or warnings. */
  showcase = false;
  selected: number | null = null;
  dayNight = true;
  /** Rain, snow and the colours of the seasons. */
  weatherOn = true;
  weather!: WeatherLayer;
  fireworks!: Fireworks;
  sights!: LandmarkLife;
  /** Lower on weak devices: fewer agents and particles. */
  quality: 1 | 0.5 = 1;
  pointer!: PointerInput;

  private readonly hooks: SceneHooks;
  private city: City | null = null;
  private map: WorldMap = mapDef(DEFAULT_MAP);
  private ground!: Phaser.GameObjects.Image;
  private layoutDirty = true;
  private visuals = new Map<string, Visual>();
  private roads = new Map<number, Phaser.GameObjects.Image>();
  private ranks = new Map<number, number>();
  private traffic = new Traffic();
  private agentViews = new Map<Agent, AgentView>();
  private parks!: ParkLife;
  private sky!: SkyLife;
  private skins!: SkinPainter;
  private animal!: Phaser.GameObjects.Image;
  private wish!: Phaser.GameObjects.Image;
  private fresh = true;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private boats: Boat[] = [];
  private water: number[] = [];
  private puffs: Puff[] = [];
  private spare: Phaser.GameObjects.Image[] = [];
  private bubbles = new Map<number, Phaser.GameObjects.Image>();
  private signs: { sign: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; x: number; y: number }[] = [];
  private glints: { x: number; y: number; t: number }[] = [];
  private clouds: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; speed: number }[] = [];
  private zoneLayer!: Phaser.GameObjects.Graphics;
  private groundLayer!: Phaser.GameObjects.Graphics;
  private liveLayer!: Phaser.GameObjects.Graphics;
  private barLayer!: Phaser.GameObjects.Graphics;
  private ghostImg!: Phaser.GameObjects.Image;
  private pointerImg!: Phaser.GameObjects.Image;
  private nightVeil: Phaser.GameObjects.Rectangle | null = null;
  private light: Light = NOON;
  private lightKey = '';
  private clock = 0;
  private slowTimer = 0;
  private iconScale = 1;
  private smokeTimer = 0;
  private roadPath: { x: number; y: number }[] = [];
  private roadStart: { x: number; y: number } | null = null;
  private hoverTile: { x: number; y: number } | null = null;
  private grab = { x: 0, y: 0 };

  constructor(hooks: SceneHooks) {
    super('city');
    this.hooks = hooks;
  }

  preload(): void { queueAssets(this.load); }

  create(): void {
    registerFrames(this.textures);
    this.ground = this.add.image(0, 0, terrainKey(this.map.id)).setDisplayOrigin(TERRAIN.ax, TERRAIN.ay).setDepth(DEPTH.terrain);
    this.zoneLayer = this.add.graphics().setDepth(DEPTH.zones);
    this.groundLayer = this.add.graphics().setDepth(DEPTH.ground);
    this.liveLayer = this.add.graphics().setDepth(DEPTH.ghostTiles);
    this.barLayer = this.add.graphics().setDepth(DEPTH.icon);
    this.ghostImg = this.add.image(0, 0, 'icons', 0).setDepth(DEPTH.ghost).setVisible(false);
    this.pointerImg = this.sprite('pointer').setDepth(DEPTH.icon).setVisible(false);
    if (this.renderer.type === Phaser.CANVAS) {
      // The canvas renderer cannot tint sprites, so night is a veil over the picture instead.
      this.nightVeil = this.add.rectangle(0, 320, 4000, 3000, 0x1d2244).setDepth(DEPTH.shadow).setAlpha(0);
    }
    for (let i = 0; i < 4; i++) this.addCloud(i);
    const make = (frame: string): Phaser.GameObjects.Image => this.sprite(frame);
    this.parks = new ParkLife(make);
    this.sky = new SkyLife(make, DEPTH.sky);
    this.sights = new LandmarkLife(this, make, DEPTH.fx);
    this.skins = new SkinPainter(this);
    this.weather = new WeatherLayer(this, DEPTH.weather);
    this.fireworks = new Fireworks(this, DEPTH.fireworks);
    this.animal = this.sprite('cat_0').setVisible(false);
    this.wish = this.add.image(0, 0, 'icons', ICONS.names.indexOf('chat')).setDepth(DEPTH.icon + 1).setVisible(false);
    this.pointer = new PointerInput(this.game.canvas, this.rig, {
      dragKind: (sx, sy, touch) => this.dragKind(sx, sy, touch),
      toolStart: (sx, sy) => this.toolStart(sx, sy),
      toolMove: (sx, sy) => this.toolMove(sx, sy),
      toolEnd: (cancelled) => this.toolEnd(cancelled),
      tap: (sx, sy, touch) => this.tap(sx, sy, touch),
      hover: (sx, sy) => this.hover(sx, sy),
      alternate: () => this.hooks.cancelTool(),
    });
    this.hooks.ready();
  }

  private sprite(frame: string): Phaser.GameObjects.Image {
    const img = this.add.image(0, 0, 'icons', 0);
    applyFrame(img, frame);
    return img;
  }

  // ---- City binding -------------------------------------------------------

  setCity(city: City | null, showcase = false): void {
    this.city = city;
    this.map = city?.map ?? mapDef(DEFAULT_MAP);
    this.ground.setTexture(terrainKey(this.map.id)).setDisplayOrigin(TERRAIN.ax, TERRAIN.ay);
    this.sights.clear();
    this.showcase = showcase;
    this.mode = { kind: 'view' };
    this.selected = null;
    this.layoutDirty = true;
    this.lightKey = '';
    for (const v of this.agentViews.values()) this.dropAgent(v);
    this.agentViews.clear();
    this.traffic = new Traffic();
    this.sky.clear();
    this.fireworks.stop();
    this.boats.forEach((b) => b.img.destroy());
    this.boats = [];
    this.fresh = true;
  }
  private dropAgent(v: AgentView): void { v.img.destroy(); v.light?.destroy(); v.dog?.destroy(); }
  markLayout(): void { this.layoutDirty = true; }

  setMode(mode: Mode): void {
    this.mode = mode;
    this.roadPath = [];
    this.roadStart = null;
    if (mode.kind !== 'view') this.selected = null;
    this.layoutDirty = true;
    if (mode.kind === 'place') this.refreshGhost();
  }

  // ---- Layout -------------------------------------------------------------

  private rebuild(): void {
    this.layoutDirty = false;
    const city = this.city;
    const wanted = new Set<string>();
    const occupied = city ? city.grid.occupant : new Int32Array(MAP_SIZE * MAP_SIZE);
    const road = city ? city.grid.road : new Uint8Array(MAP_SIZE * MAP_SIZE);

    const footprints: Footprint[] = [];
    for (let t = 0; t < MAP_SIZE * MAP_SIZE; t++) if (!occupied[t]) footprints.push({ id: -(t + 1), x: tileX(t), y: tileY(t), w: 1, h: 1 });
    for (const b of city?.state.buildings ?? []) {
      const [w, h] = footprint(buildingDef(b.def), b.rot);
      footprints.push({ id: b.id, x: b.x, y: b.y, w, h });
    }
    this.ranks = drawOrder(footprints);

    const put = (key: string, frame: string, x: number, y: number, id: number, locked: boolean, building: Building | null, dx = 0, dy = 0): void => {
      wanted.add(key);
      const p = toWorld(x, y);
      let v = this.visuals.get(key);
      if (!v) {
        v = { key, img: this.sprite(frame), light: null, rank: 0, locked, building, frame: '', wx: 0, wy: 0 };
        this.visuals.set(key, v);
      }
      v.building = building;
      v.locked = locked;
      v.wx = p.x + dx;
      v.wy = p.y + dy;
      v.rank = (this.ranks.get(id) ?? 0) * 10;
      v.img.setPosition(v.wx, v.wy).setDepth(v.rank);
      this.setFrame(v, frame);
    };

    for (let t = 0; t < MAP_SIZE * MAP_SIZE; t++) {
      const x = tileX(t);
      const y = tileY(t);
      const terrain = city ? currentTerrain(city.state, t) : this.map.terrain[t];
      if (occupied[t] || road[t] || (terrain !== 'forest' && terrain !== 'rock')) continue;
      const variant = (x * 7 + y * 13 + ((x * y) % 5)) % 4;
      put(`t${t}`, `${terrain === 'forest' ? this.treesAt(x, y) : this.map.rocks}_${variant}`, x, y, -(t + 1), !this.showcase && !city?.state.zones.includes(zoneIdAt(x, y)), null);
    }
    for (const b of city?.state.buildings ?? []) put(`b${b.id}`, this.buildingFrame(b), b.x, b.y, b.id, false, b);

    // Roads and street lamps
    for (const [t, img] of this.roads) if (!road[t]) { img.destroy(); this.roads.delete(t); }
    for (let t = 0; t < road.length; t++) {
      if (!road[t]) continue;
      const x = tileX(t);
      const y = tileY(t);
      const is = (i: number, j: number): boolean => inBounds(i, j) && road[tileIndex(i, j)] === 1;
      const mask = Number(is(x, y - 1)) | (Number(is(x + 1, y)) << 1) | (Number(is(x, y + 1)) << 2) | (Number(is(x - 1, y)) << 3);
      let img = this.roads.get(t);
      if (!img) { img = this.sprite('road_0'); this.roads.set(t, img); }
      // Bridges hang a little over the water in front of them, so nearer ones are drawn later.
      applyFrame(img, `${this.map.terrain[t] === 'water' ? 'bridge' : 'road'}_${mask}`);
      img.setDepth(DEPTH.road + x + y);
      const p = toWorld(x, y);
      img.setPosition(p.x, p.y);
      if ((x + y) % 2 === 0 && mask !== 15) {
        // The lamp model stands at the tile centre; move it to the kerb on a closed side.
        const [ox, oy] = !(mask & 1) ? [0, -13] : !(mask & 8) ? [-13, 0] : !(mask & 4) ? [0, 13] : [13, 0];
        put(`l${t}`, 'lamp', x, y, -(t + 1), false, null, (ox as number) - (oy as number), ((ox as number) + (oy as number)) / 2);
        const v = this.visuals.get(`l${t}`) as Visual;
        v.rank += 1 + (1 + ((ox as number) + (oy as number)) / 32) * 4;
        v.img.setDepth(v.rank);
        v.light?.setDepth(v.rank + 0.1);
      }
    }

    for (const [key, v] of this.visuals) {
      if (wanted.has(key)) continue;
      v.img.destroy();
      v.light?.destroy();
      this.visuals.delete(key);
    }
    for (const [id, b] of this.bubbles) if (!city?.byId(id)) { b.destroy(); this.bubbles.delete(id); }
    this.parks.rebuild(city?.state.buildings ?? []);
    this.water = [];
    for (let t = 0; t < MAP_SIZE * MAP_SIZE; t++) if (this.map.terrain[t] === 'water' && !occupied[t] && !road[t]) this.water.push(t);
    this.launchBoats();
    this.sights.rebuild(city?.state.buildings ?? []);
    this.traffic.setNetwork(city?.grid.network ?? new Uint8Array(MAP_SIZE * MAP_SIZE));
    this.drawZones();
    this.drawGround();
    this.lightKey = '';
  }

  /** Palms instead of cacti where an oasis is close. */
  private treesAt(x: number, y: number): WorldMap['trees'] {
    if (this.map.trees !== 'cactus') return this.map.trees;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (inBounds(x + i, y + j) && this.map.terrain[tileIndex(x + i, y + j)] === 'water') return 'palm';
    return 'cactus';
  }

  private buildingFrame(b: Building): string {
    const def = buildingDef(b.def);
    if (b.status !== 'building') return `${def.sprite}_${b.level}_${b.rot}`;
    const done = b.total === 0 ? 1 : 1 - b.left / b.total;
    return `site_${def.size[0]}_${Math.min(2, Math.floor(done * 3))}`;
  }

  private setFrame(v: Visual, frame: string): void {
    if (v.frame === frame) { v.light?.setPosition(v.wx, v.wy).setDepth(v.rank + 0.1); return; }
    v.frame = frame;
    applyFrame(v.img, frame);
    const lit = `${frame}_n`;
    if (hasFrame(lit)) {
      v.light ??= this.sprite(lit);
      applyFrame(v.light, lit);
      v.light.setPosition(v.wx, v.wy).setDepth(v.rank + 0.1);
    } else if (v.light) { v.light.destroy(); v.light = null; }
  }

  private diamond(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number | null, alpha: number, line: number | null = null, lineAlpha = 1, width = 1): void {
    const pts = [toWorld(x, y), toWorld(x + w, y), toWorld(x + w, y + h), toWorld(x, y + h)].map((p) => new Phaser.Math.Vector2(p.x, p.y));
    if (fill !== null) g.fillStyle(fill, alpha).fillPoints(pts, true);
    if (line !== null) g.lineStyle(width, line, lineAlpha).strokePoints(pts, true, true);
  }

  private drawZones(): void {
    const g = this.zoneLayer.clear();
    this.signs.forEach((s) => { s.sign.destroy(); s.label.destroy(); });
    this.signs = [];
    const city = this.city;
    if (!city || this.showcase) return;
    for (const z of this.map.zones) {
      if (city.state.zones.includes(z.id)) continue;
      const x = (z.id % 4) * ZONE_SIZE;
      const y = Math.floor(z.id / 4) * ZONE_SIZE;
      this.diamond(g, x, y, ZONE_SIZE, ZONE_SIZE, 0x232a4d, 0.34, 0x232a4d, 0.35, 1);
      if (!city.canUnlockZone(z.id).ok) continue;
      this.dashed(g, x, y, ZONE_SIZE);
      const p = toWorld(x + 2, y + 2);
      const sign = this.sprite('for_sale').setPosition(p.x, p.y).setDepth(DEPTH.icon - 2);
      const label = this.add.text(p.x, p.y + 24, `$${z.cost.toLocaleString('en-US')}`, { fontFamily: '"Jersey 20"', fontSize: '12px', color: '#fff4cf', stroke: '#1d1a30', strokeThickness: 4, resolution: 4 })
        .setOrigin(0.5, 0.5).setDepth(DEPTH.icon - 1);
      this.signs.push({ sign, label, x: p.x, y: p.y });
    }
  }

  private dashed(g: Phaser.GameObjects.Graphics, x: number, y: number, n: number): void {
    g.lineStyle(2, GOLD, 0.9);
    const inset = 0.08;
    const c = [[x + inset, y + inset], [x + n - inset, y + inset], [x + n - inset, y + n - inset], [x + inset, y + n - inset]] as const;
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = c[i] as readonly [number, number];
      const [bx, by] = c[(i + 1) % 4] as readonly [number, number];
      for (let k = 0; k < 20; k += 2) {
        const p = toWorld(ax + ((bx - ax) * k) / 20, ay + ((by - ay) * k) / 20);
        const q = toWorld(ax + ((bx - ax) * (k + 1)) / 20, ay + ((by - ay) * (k + 1)) / 20);
        g.lineBetween(p.x, p.y, q.x, q.y);
      }
    }
  }

  /** Build grid and selection outline, under the buildings. */
  private drawGround(): void {
    const g = this.groundLayer.clear();
    const city = this.city;
    if (!city) return;
    if (this.mode.kind !== 'view') {
      for (const id of city.state.zones) {
        const zx = (id % 4) * ZONE_SIZE;
        const zy = Math.floor(id / 4) * ZONE_SIZE;
        g.lineStyle(1, 0xffffff, 0.2);
        for (let k = 0; k <= ZONE_SIZE; k++) {
          const a = toWorld(zx + k, zy);
          const b = toWorld(zx + k, zy + ZONE_SIZE);
          const c = toWorld(zx, zy + k);
          const d = toWorld(zx + ZONE_SIZE, zy + k);
          g.lineBetween(a.x, a.y, b.x, b.y).lineBetween(c.x, c.y, d.x, d.y);
        }
      }
    }
    const sel = this.selected === null ? undefined : city.byId(this.selected);
    if (sel) {
      const [w, h] = footprint(buildingDef(sel.def), sel.rot);
      this.diamond(g, sel.x, sel.y, w, h, GOLD, 0.35, GOLD, 1, 3);
    }
  }

  select(id: number | null): void {
    if (this.selected === id) return;
    this.selected = id;
    this.drawGround();
  }

  focusBuilding(b: Building, offsetX = 0, offsetY = 0): void {
    const [w, h] = footprint(buildingDef(b.def), b.rot);
    const p = toWorld(b.x + w / 2, b.y + h / 2);
    this.rig.focus(p.x, p.y - 12, offsetX, offsetY);
  }

  // ---- Pointer ------------------------------------------------------------

  private tileAt(sx: number, sy: number): { x: number; y: number } {
    const p = this.rig.toWorld(sx, sy);
    return toTile(p.x, p.y);
  }

  private dragKind(sx: number, sy: number, touch: boolean): 'pan' | 'tool' {
    const m = this.mode;
    if (m.kind === 'road' || m.kind === 'unroad') return 'tool';
    if (m.kind === 'place' && touch && m.shown) {
      const t = this.tileAt(sx, sy);
      const [w, h] = footprint(m.def, m.rot);
      const pad = 1;
      if (t.x >= m.x - pad && t.y >= m.y - pad && t.x < m.x + w + pad && t.y < m.y + h + pad) return 'tool';
    }
    return 'pan';
  }

  private toolStart(sx: number, sy: number): void {
    const t = this.tileAt(sx, sy);
    if (this.mode.kind === 'place') this.grab = { x: t.x - this.mode.x, y: t.y - this.mode.y };
    else { this.roadStart = t; this.extendRoad(t); }
  }
  private toolMove(sx: number, sy: number): void {
    const t = this.tileAt(sx, sy);
    if (this.mode.kind === 'place') this.moveGhost(t.x - this.grab.x, t.y - this.grab.y);
    else if (this.roadStart) this.extendRoad(t);
  }
  private toolEnd(cancelled: boolean): void {
    if (this.mode.kind === 'place') return;
    const path = this.roadPath;
    this.roadPath = [];
    this.roadStart = null;
    const remove = this.mode.kind === 'unroad';
    if (!cancelled && path.length) this.hooks.roads(path, remove);
    else this.hooks.roadPreview([], remove);
  }

  /** An L-shaped path along the longer axis first. */
  private extendRoad(to: { x: number; y: number }): void {
    const a = this.roadStart as { x: number; y: number };
    const c = (n: number): number => Math.min(MAP_SIZE - 1, Math.max(0, n));
    const b = { x: c(to.x), y: c(to.y) };
    const path: { x: number; y: number }[] = [];
    const sx = Math.sign(b.x - a.x);
    const sy = Math.sign(b.y - a.y);
    const xFirst = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    let { x, y } = a;
    path.push({ x, y });
    const runX = (): void => { while (x !== b.x) { x += sx; path.push({ x, y }); } };
    const runY = (): void => { while (y !== b.y) { y += sy; path.push({ x, y }); } };
    if (xFirst) { runX(); runY(); } else { runY(); runX(); }
    this.roadPath = path.filter((p) => inBounds(p.x, p.y));
    this.hooks.roadPreview(this.roadPath, this.mode.kind === 'unroad');
  }

  private tap(sx: number, sy: number, touch: boolean): void {
    const t = this.tileAt(sx, sy);
    const m = this.mode;
    if (m.kind === 'place') {
      const [w, h] = footprint(m.def, m.rot);
      this.moveGhost(t.x - Math.floor((w - 1) / 2), t.y - Math.floor((h - 1) / 2));
      if (!touch) this.hooks.placeHere();
      return;
    }
    if (m.kind === 'road' || m.kind === 'unroad') {
      if (inBounds(t.x, t.y)) this.hooks.roads([t], m.kind === 'unroad');
      return;
    }
    if (!this.city || this.showcase) return;
    if (this.tapRequest(sx, sy)) return;
    const b = this.buildingAt(sx, sy);
    if (b) { this.hooks.tapBuilding(b); return; }
    if (inBounds(t.x, t.y) && !this.city.state.zones.includes(zoneIdAt(t.x, t.y))) { this.hooks.tapZone(zoneIdAt(t.x, t.y)); return; }
    this.hooks.tapGround();
  }

  private tapRequest(sx: number, sy: number): boolean {
    // Animals stand in the middle of their tile, half a tile below the corner that positions the picture.
    for (const [img, down, found] of [[this.animal, 12, true], [this.wish, 0, false]] as const) {
      if (!img.visible) continue;
      const p = this.rig.toScreen(img.x, img.y + down);
      if (Math.hypot(p.x - sx, p.y - sy) > Math.max(CATCH * this.rig.density, 10 * this.rig.zoom)) continue;
      this.hooks.tapRequest(found);
      return true;
    }
    return false;
  }

  private hover(sx: number, sy: number): void {
    const t = this.tileAt(sx, sy);
    if (this.mode.kind === 'place') {
      const [w, h] = footprint(this.mode.def, this.mode.rot);
      this.moveGhost(t.x - Math.floor((w - 1) / 2), t.y - Math.floor((h - 1) / 2));
    }
    this.hoverTile = inBounds(t.x, t.y) ? t : null;
  }

  /** Front-most building whose picture covers the point, then the footprint under it. */
  buildingAt(sx: number, sy: number): Building | null {
    const p = this.rig.toWorld(sx, sy);
    const hits = [...this.visuals.values()].filter((v) => v.building).sort((a, b) => b.rank - a.rank);
    for (const v of hits) {
      const f = frameInfo(v.frame);
      const px = Math.floor(p.x - v.wx + f.ax);
      const py = Math.floor(p.y - v.wy + f.ay);
      if (px < 0 || py < 0 || px >= f.w || py >= f.h) continue;
      if ((this.textures.getPixelAlpha(px, py, `page${f.page}`, v.frame) ?? 0) > 0) return v.building;
    }
    const t = toTile(p.x, p.y);
    const id = inBounds(t.x, t.y) ? this.city?.grid.occupant[tileIndex(t.x, t.y)] : 0;
    return (id && this.city?.byId(id)) || null;
  }

  // ---- Ghost --------------------------------------------------------------

  moveGhost(x: number, y: number): void {
    const m = this.mode;
    if (m.kind !== 'place') return;
    const [w, h] = footprint(m.def, m.rot);
    const nx = Math.min(MAP_SIZE - w, Math.max(0, x));
    const ny = Math.min(MAP_SIZE - h, Math.max(0, y));
    if (nx === m.x && ny === m.y && m.shown) return;
    m.x = nx;
    m.y = ny;
    m.shown = true;
    this.refreshGhost();
    this.hooks.ghost();
  }
  refreshGhost(): void {
    const m = this.mode;
    if (m.kind !== 'place') return;
    applyFrame(this.ghostImg, `${m.def.sprite}_1_${m.rot}`);
    const p = toWorld(m.x, m.y);
    this.ghostImg.setPosition(p.x, p.y);
  }

  /** The valid spot closest to the middle of the screen, or to the given tile. */
  nearestSpot(def: BuildingDef, rot: 0 | 1, from?: { x: number; y: number }): { x: number; y: number } {
    const centre = from ?? toTile(this.rig.x, this.rig.y);
    const [w, h] = footprint(def, rot);
    const cx = centre.x - (w - 1) / 2;
    const cy = centre.y - (h - 1) / 2;
    let best = { x: Math.round(cx), y: Math.round(cy) };
    let bestD = Infinity;
    for (let y = 0; y <= MAP_SIZE - h; y++) for (let x = 0; x <= MAP_SIZE - w; x++) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < bestD && this.city?.canPlace(def, x, y, rot).ok) { bestD = d; best = { x, y }; }
    }
    return best;
  }

  // ---- Effects ------------------------------------------------------------

  private puff(x: number, y: number, opts: { vx?: number; vy?: number; span?: number; grow?: number; alpha?: number; tint?: number; frame?: number }): void {
    if (this.puffs.length > 90 * this.quality) return;
    const img = this.spare.pop() ?? this.sprite('puff_1');
    applyFrame(img, `puff_${opts.frame ?? 1}`);
    const f = frameInfo(`puff_${opts.frame ?? 1}`);
    img.setDisplayOrigin(f.w / 2, f.h / 2).setPosition(x, y).setVisible(true).setScale(1).setTint(multiply(opts.tint ?? 0xffffff, this.light.tint)).setDepth(DEPTH.fx);
    this.puffs.push({ img, life: 0, span: opts.span ?? 2, vx: opts.vx ?? 0, vy: opts.vy ?? -8, grow: opts.grow ?? 0.5, alpha: opts.alpha ?? 0.6 });
  }

  /** Dust ring when something is built, finished or removed. */
  burst(b: Building, tint = 0xe8d6b0): void {
    const [w, h] = footprint(buildingDef(b.def), b.rot);
    const n = 8 + w * 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = toWorld(b.x + w / 2 + (Math.cos(a) * w) / 2, b.y + h / 2 + (Math.sin(a) * h) / 2);
      this.puff(p.x, p.y - 3, { vx: Math.cos(a) * 14 - Math.sin(a) * 6, vy: -6 + Math.sin(a) * 5, span: 0.8, grow: 0.9, alpha: 0.85, tint, frame: 1 + (i % 3) });
    }
  }

  floatText(b: Building, text: string, colour: string): void {
    const [w, h] = footprint(buildingDef(b.def), b.rot);
    const p = toWorld(b.x + w / 2, b.y + h / 2);
    const t = this.add.text(p.x, p.y - 26, text, { fontFamily: '"Jersey 20"', fontSize: '14px', color: colour, stroke: '#1d1a30', strokeThickness: 4, resolution: 4 })
      .setOrigin(0.5).setDepth(DEPTH.text);
    this.tweens.add({ targets: t, y: p.y - 56, alpha: { from: 1, to: 0 }, ease: 'Cubic.easeIn', duration: 1500, onComplete: () => t.destroy() });
  }

  private addCloud(i: number): void {
    const frame = `cloud_${i % 2}`;
    const img = this.sprite(frame).setScale(2).setAlpha(0.85).setDepth(DEPTH.terrain - 1).setPosition(-1400 + i * 760, i % 2 ? 620 : 40);
    const shadow = this.sprite(frame).setScale(2).setDepth(DEPTH.shadow).setAlpha(0.09).setTintFill(0x101430).setPosition(-900 + i * 520, 80 + ((i * 197) % 420));
    this.clouds.push({ img, shadow, speed: 5 + (i % 3) * 2 });
  }

  // ---- Frame --------------------------------------------------------------

  override update(_time: number, delta: number): void {
    const pace = this.hooks.frame(delta);
    const real = Math.min(delta, 100) / 1000;
    this.clock += real;
    if (this.layoutDirty) this.rebuild();
    this.rig.update(real);
    this.rig.apply(this.cameras.main);
    this.keepReadable();
    this.updateWeather(real * pace, real);
    this.updateLight();
    this.updateBuildings();
    this.updateTraffic(real * pace);
    this.updateAmbience(real * pace, real);
    this.drawLive(real);
  }

  /** Signs and warnings grow in map terms when the camera is far away, so they stay legible. */
  private keepReadable(): void {
    const css = this.rig.zoom / this.rig.density;
    const sign = Math.max(1, 1.15 / css);
    for (const s of this.signs) {
      s.sign.setScale(sign);
      s.label.setScale(sign).setPosition(s.x, s.y + 24 * sign);
    }
    this.iconScale = Math.min(2, Math.max(1, 1.1 / css));
  }

  private updateWeather(seconds: number, real: number): void {
    const s = this.city?.state;
    const show = s && this.weatherOn && !this.showcase;
    const climate = s ? climateOf(s) : 'temperate';
    this.weather.set(show ? weatherNow(s) : 'clear', this.fresh);
    this.weather.update(seconds, real, this.rig, this.light.lamps, this.calm);
    const { seasons } = CLIMATES[climate];
    const season = show && seasons ? seasonOn(this.city?.day ?? 1) : 'spring';
    // High mountains are white by nature; that is not a matter of weather effects.
    const skin: Skin = climate === 'alpine' || season === 'winter' ? 'snow' : season === 'autumn' ? 'autumn' : 'base';
    this.skins.want(this.quality === 1 || skin === 'base' || !seasons ? skin : this.skins.current, seasons ? terrainKey(this.map.id) : null);
    // A city that is being opened should not change colour while it is watched.
    do this.skins.step(); while (this.fresh && this.skins.busy);
    this.fresh = false;
    this.sky.update(real, this.clock, { day: this.light.lamps < 0.3, fair: this.weather.kind === 'clear' || this.weather.kind === 'cloudy', tint: this.light.tint, quality: this.quality });
    this.fireworks.update(real, this.quality);
  }

  private updateLight(): void {
    const hour = this.city?.hour ?? 11;
    const sun = this.dayNight ? lightAt(hour) : NOON;
    // The sky dims for fireworks, whatever the hour.
    const day = this.fireworks.dusk > 0 && sun.lamps < DUSK.lamps ? blend(sun, DUSK, this.fireworks.dusk * 0.85) : sun;
    const raw: Light = { tint: this.weather.shade(day.tint), lamps: day.lamps, sky: this.weather.shade(day.sky) };
    const key = `${raw.tint}|${raw.lamps.toFixed(2)}|${raw.sky}`;
    if (key === this.lightKey) return;
    this.lightKey = key;
    this.light = raw;
    const { tint, lamps } = raw;
    this.cameras.main.setBackgroundColor(raw.sky);
    if (this.nightVeil) this.nightVeil.setAlpha(lamps * 0.4);
    this.ground.setTint(tint);
    this.sights.tint(tint);
    const locked = multiply(tint, LOCKED_TINT);
    const closed = multiply(tint, CLOSED_TINT);
    for (const img of this.roads.values()) img.setTint(tint);
    for (const v of this.visuals.values()) {
      const off = v.building?.off === true;
      const home = v.building && buildingDef(v.building.def).residents ? (HOME_TONES[(v.building.id * 5 + v.building.x * 3) % HOME_TONES.length] as number) : 0xffffff;
      v.img.setTint(v.locked ? locked : multiply(off ? closed : tint, home));
      v.light?.setAlpha(off || v.building?.status === 'building' ? 0 : lamps).setVisible(lamps > 0.02);
    }
    for (const a of this.agentViews.values()) { a.img.setTint(tint); a.dog?.setTint(tint); a.light?.setAlpha(lamps).setVisible(lamps > 0.02); }
    this.parks.tint(tint);
    this.animal.setTint(tint);
    for (const b of this.boats) b.img.setTint(tint);
    for (const c of this.clouds) c.img.setTint(tint);
  }

  private updateBuildings(): void {
    const city = this.city;
    const bars = this.barLayer.clear();
    const fade = this.mode.kind !== 'view';
    const bob = Math.sin(this.clock * 4) * 2;
    for (const v of this.visuals.values()) {
      const b = v.building;
      if (!b) continue;
      if (b.status === 'building') this.setFrame(v, this.buildingFrame(b));
      else if (this.sights.moves(b)) this.setFrame(v, this.sights.frame(b, this.buildingFrame(b)));
      const tall = frameInfo(v.frame).ay > 34;
      v.img.setAlpha(fade && tall ? 0.45 : 1);
      if (v.light && fade && tall) v.light.setVisible(false); else if (v.light) v.light.setVisible(this.light.lamps > 0.02);
      const [w] = footprint(buildingDef(b.def), b.rot);
      const top = v.wy - Math.max(6, frameInfo(v.frame).ay) - 8;
      if (b.status !== 'active') {
        const bw = 26 + w * 6;
        const done = b.total === 0 ? 1 : 1 - b.left / b.total;
        const y = Math.round(top);
        const x = Math.round(v.wx - bw / 2);
        bars.fillStyle(0x1d1a30, 1).fillRect(x - 2, y - 2, bw + 4, 8).fillStyle(0x4a526d, 1).fillRect(x, y, bw, 4)
          .fillStyle(b.status === 'upgrading' ? 0x7fd0f0 : GOLD, 1).fillRect(x, y, Math.round(bw * done), 4);
      }
      const problem = b.status === 'active' && city && !this.showcase ? this.problemIcon(city, b) : null;
      let bubble = this.bubbles.get(b.id);
      if (problem) {
        if (!bubble) { bubble = this.add.image(0, 0, 'icons', 0).setDepth(DEPTH.icon); this.bubbles.set(b.id, bubble); }
        bubble.setVisible(!fade).setFrame(ICONS.names.indexOf(problem)).setPosition(v.wx, top + bob).setScale(this.iconScale);
      } else bubble?.setVisible(false);
      if (b.id === this.selected) this.pointerImg.setVisible(true).setPosition(v.wx, top - 22 + bob - (problem || b.status !== 'active' ? 10 : 0));
    }
    if (this.selected === null) this.pointerImg.setVisible(false);
    this.updateRequest(bob, fade);
  }

  /** A heart over the home that asked, and the animal if one is lost. */
  private updateRequest(bob: number, fade: boolean): void {
    const r = this.showcase ? null : this.city?.state.request;
    const def = r ? requestDef(r.id) : undefined;
    const home = r ? this.visuals.get(`b${r.building}`) : undefined;
    this.wish.setVisible(home !== undefined);
    if (r && home) this.wish.setPosition(home.wx, home.wy - Math.max(6, frameInfo(home.frame).ay) - 14 + bob).setScale(this.iconScale * 1.25).setAlpha(fade ? 0.6 : 1);
    const lost = r && def?.kind === 'find' && def.sprite;
    this.animal.setVisible(Boolean(lost));
    if (!r || !lost) return;
    applyFrame(this.animal, `${lost}_${Math.floor(this.clock * 2.5) % 5 === 0 ? 1 : 0}`);
    const p = toWorld(r.x, r.y);
    const hop = Math.max(0, Math.sin(this.clock * 2.2)) ** 8 * 4;
    this.animal.setPosition(p.x, p.y - Math.round(hop)).setDepth(this.groundDepth(r.x + 0.5, r.y + 0.5, 0, 0));
  }

  private problemIcon(city: City, b: Building): string | null {
    const r = city.metrics.reports.get(b.id);
    if (!r) return null;
    if (!r.connected) return 'road';
    if (b.off) return 'lock';
    if (r.powerUse > 0 && city.metrics.power.coverage < 0.6) return 'power';
    if (r.waterUse > 0 && city.metrics.water.coverage < 0.6) return 'water';
    if (r.jobs > 0 && r.staffing < 0.4 && !buildingDef(b.def).unique) return 'people';
    return null;
  }

  private updateTraffic(seconds: number): void {
    const city = this.city;
    this.slowTimer -= seconds;
    if (city && this.slowTimer <= 0) {
      this.slowTimer = 0.25;
      const pop = city.state.population;
      const night = city.hour < 6 || city.hour > 21 ? 0.4 : 1;
      this.traffic.setTargets({
        cars: Math.round(Math.min(90, pop / 9, this.roads.size * 0.35) * night * this.quality),
        people: Math.round(Math.min(110, pop / 2.5, 12 + this.roads.size * 0.5) * night * this.quality),
        buses: city.state.buildings.some((b) => b.def === 'bus_depot' && b.status !== 'building'),
        vans: city.metrics.goods.supply > 0 || pop > 60,
      });
    }
    this.traffic.update(seconds);
    const alive = new Set(this.traffic.agents);
    for (const [a, v] of this.agentViews) if (!alive.has(a)) { this.dropAgent(v); this.agentViews.delete(a); }
    const walker = this.weather.wet ? 'rainy' : 'person';
    const step = Math.floor(this.clock * 6) % 4;
    for (const a of this.traffic.agents) {
      let v = this.agentViews.get(a);
      const dir = 'eswn'[a.heading] as string;
      const frame = a.kind === 'car' ? `car_${a.look}_${dir}` : `${walker}_${a.look}_${a.heading % 2 ? 'y' : 'x'}_${seconds === 0 ? 0 : [0, 1, 0, 2][step]}`;
      if (!v) {
        v = { img: this.sprite(frame).setTint(this.light.tint), light: a.kind === 'car' ? this.sprite(frame).setAlpha(this.light.lamps) : null, dog: a.kind === 'person' && Math.random() < 0.14 ? this.sprite(`dog_${Number(a.look) % 3}_x_0`).setTint(this.light.tint) : null };
        this.agentViews.set(a, v);
      }
      applyFrame(v.img, frame);
      // Vehicle sprites are drawn on a tile with the vehicle at its centre.
      const p = toWorld(a.x - 0.5, a.y - 0.5);
      const depth = this.groundDepth(a.x, a.y, a.heading % 2 ? 0 : a.kind === 'car' ? 0.2 : 0, a.heading % 2 ? (a.kind === 'car' ? 0.2 : 0) : 0);
      v.img.setPosition(p.x, p.y).setDepth(depth);
      if (v.dog) {
        const [dx, dy] = DIRS[a.heading];
        const q = toWorld(a.x + dx * 0.16 - 0.5, a.y + dy * 0.16 - 0.5);
        applyFrame(v.dog, `dog_${Number(a.look) % 3}_${a.heading % 2 ? 'y' : 'x'}_${seconds === 0 ? 0 : step % 2}`);
        v.dog.setPosition(q.x, q.y).setDepth(depth + (dx + dy) * 0.01);
      }
      if (v.light && hasFrame(`${frame}_n`)) { applyFrame(v.light, `${frame}_n`); v.light.setPosition(p.x, p.y).setDepth(depth + 0.01).setVisible(this.light.lamps > 0.02); } else v.light?.setVisible(false);
    }
    this.parks.update(seconds, step, (b) => (this.ranks.get(b.id) ?? 0) * 10, { out: this.light.lamps < 0.7, wet: this.weather.wet });
  }

  /** Depth of a small object standing on open ground at a map position. */
  private groundDepth(x: number, y: number, hx: number, hy: number): number {
    let rank = Infinity;
    let tx = Math.floor(x);
    let ty = Math.floor(y);
    for (const s of [-1, 0, 1]) {
      const i = Math.floor(x + hx * s);
      const j = Math.floor(y + hy * s);
      const r = inBounds(i, j) ? this.ranks.get(-(tileIndex(i, j) + 1)) : undefined;
      if (r !== undefined && r < rank) { rank = r; tx = i; ty = j; }
    }
    return (rank === Infinity ? 0 : rank) * 10 + 1 + Math.min(2, x - tx + (y - ty)) * 4;
  }

  private updateAmbience(seconds: number, real: number): void {
    const city = this.city;
    this.smokeTimer -= seconds;
    if (city && this.smokeTimer <= 0) {
      this.smokeTimer = 0.3 / this.quality;
      for (const v of this.visuals.values()) {
        const b = v.building;
        if (!b) continue;
        if (b.status !== 'active') {
          const [w, h] = footprint(buildingDef(b.def), b.rot);
          const p = toWorld(b.x + Math.random() * w, b.y + Math.random() * h);
          if (Math.random() < 0.5) this.puff(p.x, p.y - 4, { vy: -7, span: 1.2, alpha: 0.55, tint: 0xd9c19a, frame: 1 });
          continue;
        }
        if (b.off || !city.metrics.reports.get(b.id)?.operating) continue;
        const home = buildingDef(b.def).residents !== undefined;
        for (const [sx, sy] of smokePoints(v.frame)) {
          if (Math.random() < (home ? 0.12 : 0.5)) this.puff(v.wx + sx, v.wy + sy, { vx: 3 + Math.random() * 3, vy: -7 - Math.random() * 4, span: home ? 2 : 3.2, grow: home ? 0.4 : 0.8, alpha: home ? 0.4 : 0.6, tint: home ? 0xffffff : 0xd8d8e4, frame: home ? 0 : 1 });
        }
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i] as Puff;
      p.life += p.span <= 0.8 ? real : seconds;
      const t = p.life / p.span;
      if (t >= 1) { p.img.setVisible(false); this.spare.push(p.img); this.puffs.splice(i, 1); continue; }
      const dt = p.span <= 0.8 ? real : seconds;
      p.img.x += p.vx * dt;
      p.img.y += p.vy * dt;
      p.img.setScale(1 + p.grow * t).setAlpha(p.alpha * (1 - t) ** 1.3);
    }

    this.sights.update(seconds, city, { lamps: this.light.lamps, calm: this.calm, puff: (x, y) => this.puff(x, y, { vx: (Math.random() - 0.5) * 26, vy: -2 - Math.random() * 5, span: 2.4, grow: 1.6, alpha: 0.85, frame: 2 }) });
    for (const b of this.boats) {
      const dx = b.tx - b.x;
      const dy = b.ty - b.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.02) this.steer(b);
      else { const go = Math.min(d, seconds * 0.12); b.x += (dx / d) * go; b.y += (dy / d) * go; }
      const p = toWorld(b.x - 0.5, b.y - 0.5);
      b.img.setPosition(p.x, p.y + Math.round(Math.sin(this.clock * 1.6 + b.y)) * 0.5).setDepth(this.groundDepth(b.x, b.y, 0, 0));
    }
    for (const c of this.clouds) {
      c.img.x += c.speed * real;
      if (c.img.x > 1700) c.img.x = -1700;
      c.shadow.x += c.speed * 1.4 * seconds;
      if (c.shadow.x > 950) c.shadow.x = -950;
      const reach = Math.max(0, 1 - Math.abs(c.shadow.x) / 640);
      c.shadow.setAlpha(this.light.lamps > 0.5 ? 0 : 0.11 * Math.min(1, reach * 3));
    }
  }

  /** Boats live on open water: never under a bridge, never through a dock. */
  private launchBoats(): void {
    const open = new Set(this.water);
    this.boats = this.boats.filter((b) => open.has(tileIndex(Math.floor(b.x), Math.floor(b.y))) || (b.img.destroy(), false));
    const want = Math.min(10, Math.floor(this.water.length / 14));
    while (this.boats.length < want) {
      const t = this.water[Math.floor(Math.random() * this.water.length)] as number;
      const [x, y] = [tileX(t) + 0.5, tileY(t) + 0.5];
      this.boats.push({ img: this.sprite('boat').setTint(this.light.tint), x, y, tx: x, ty: y, dir: Math.floor(Math.random() * 4) });
    }
    for (const b of this.boats) if (!open.has(tileIndex(Math.floor(b.tx), Math.floor(b.ty)))) { b.tx = Math.floor(b.x) + 0.5; b.ty = Math.floor(b.y) + 0.5; }
  }
  private steer(b: Boat): void {
    const x = Math.floor(b.tx);
    const y = Math.floor(b.ty);
    const open = [0, 1, 2, 3].filter((d) => {
      const [dx, dy] = DIRS[d as 0 | 1 | 2 | 3];
      return inBounds(x + dx, y + dy) && this.water.includes(tileIndex(x + dx, y + dy));
    });
    if (open.length === 0) return;
    const ahead = open.filter((d) => d !== (b.dir + 2) % 4);
    if (!ahead.includes(b.dir) || Math.random() < 0.3) b.dir = (ahead.length ? ahead : open)[Math.floor(Math.random() * (ahead.length || open.length))] as number;
    const [dx, dy] = DIRS[b.dir as 0 | 1 | 2 | 3];
    b.tx = x + dx + 0.5;
    b.ty = y + dy + 0.5;
  }

  /** Overlays that change every frame: ghost tiles, road preview, hover, water glints. */
  private drawLive(real: number): void {
    const g = this.liveLayer.clear();
    const city = this.city;
    const m = this.mode;
    for (let i = this.glints.length - 1; i >= 0; i--) {
      const s = this.glints[i] as { x: number; y: number; t: number };
      s.t += real;
      if (s.t > 1) { this.glints.splice(i, 1); continue; }
      const a = Math.sin(s.t * Math.PI);
      g.fillStyle(0xe4f6f4, a * 0.8 * (1 - this.light.lamps * 0.5)).fillRect(s.x - 2, s.y, 4, 1);
    }
    if (this.glints.length < 16 && Math.random() < 0.25) {
      const t = this.water[Math.floor(Math.random() * this.water.length)];
      if (t !== undefined) { const p = toWorld(tileX(t) + Math.random(), tileY(t) + Math.random()); this.glints.push({ x: Math.round(p.x), y: Math.round(p.y), t: 0 }); }
    }

    this.ghostImg.setVisible(m.kind === 'place' && m.shown);
    if (!city) return;
    if (m.kind === 'place' && m.shown) {
      const ok = city.canPlace(m.def, m.x, m.y, m.rot).ok && city.state.treasury >= city.priceAt(m.def, m.x, m.y, m.rot);
      const [w, h] = footprint(m.def, m.rot);
      const pulse = 0.4 + Math.sin(this.clock * 5) * 0.08;
      this.diamond(g, m.x, m.y, w, h, ok ? GREEN : RED, pulse, ok ? GREEN : RED, 1, 2);
      this.ghostImg.setTint(ok ? 0xffffff : 0xff9a90).setAlpha(0.88);
    } else if (m.kind === 'road' || m.kind === 'unroad') {
      const remove = m.kind === 'unroad';
      const tiles = this.roadPath.length ? this.roadPath : this.hoverTile ? [this.hoverTile] : [];
      for (const t of tiles) {
        const ok = remove ? city.grid.road[tileIndex(t.x, t.y)] === 1 : city.canRoad(t.x, t.y).ok;
        const had = !remove && city.grid.road[tileIndex(t.x, t.y)] === 1;
        this.diamond(g, t.x, t.y, 1, 1, had ? 0xffffff : ok ? (remove ? RED : GREEN) : 0x9a9fb8, had ? 0.25 : 0.5, had ? null : ok ? (remove ? RED : GREEN) : 0x9a9fb8, 0.9, 1);
      }
    }
  }

  /** Numbers for tests and the on-screen profiler. */
  stats(): { sprites: number; agents: number; puffs: number; parkLife: number; boats: number; skin: Skin } {
    return { sprites: this.children.length, agents: this.traffic.agents.length, puffs: this.puffs.length, parkLife: this.parks.count, boats: this.boats.length, skin: this.skins.current };
  }
  agentPositions(): { x: number; y: number; tile: number }[] { return this.traffic.agents.map(({ x, y, tile }) => ({ x, y, tile })); }
  rankOf(id: number): number { return this.ranks.get(id) ?? -1; }
  tileToCss(x: number, y: number): { x: number; y: number } {
    const w = toWorld(x + 0.5, y + 0.5);
    const s = this.rig.toScreen(w.x, w.y);
    return { x: s.x / this.rig.density, y: s.y / this.rig.density };
  }
}

