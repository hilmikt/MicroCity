import type * as Phaser from 'phaser';
import type { Weather } from '../data/weather.ts';
import type { CameraRig } from './CameraRig.ts';
import { multiply } from './daylight.ts';

const TILE = 128;
/** How a kind of weather falls. Speeds are in art pixels per second. */
interface Fall { texture: 'rain' | 'snow' | 'sand'; layers: readonly { vx: number; vy: number; alpha: number; scale: number }[] }
const FALLS: Partial<Record<Weather, Fall>> = {
  rain: { texture: 'rain', layers: [{ vx: -70, vy: 330, alpha: 0.5, scale: 1 }, { vx: -50, vy: 250, alpha: 0.3, scale: 1 }] },
  storm: { texture: 'rain', layers: [{ vx: -150, vy: 420, alpha: 0.62, scale: 1 }, { vx: -120, vy: 340, alpha: 0.45, scale: 1 }] },
  snow: { texture: 'snow', layers: [{ vx: -9, vy: 26, alpha: 0.95, scale: 1 }, { vx: 6, vy: 17, alpha: 0.7, scale: 1 }] },
  sand: { texture: 'sand', layers: [{ vx: -230, vy: 24, alpha: 0.5, scale: 1 }, { vx: -150, vy: 14, alpha: 0.35, scale: 1 }] },
};
/** Multiplied onto the daylight. */
const GLOOM: Record<Weather, number> = { clear: 0xffffff, cloudy: 0xe3e8f0, rain: 0xc3cddd, storm: 0xa3adc6, snow: 0xe2e9f4, sand: 0xf3d9b0 };

/** Rain, snow and blowing sand over the map, and the gloom that comes with them. */
export class WeatherLayer {
  /** 0 = clear, 1 = full strength. Eases in and out. */
  strength = 0;
  kind: Weather = 'clear';
  private wanted: Weather = 'clear';
  private readonly tiles: Phaser.GameObjects.TileSprite[];
  private offsets = [{ x: 0, y: 0 }, { x: 47, y: 71 }];
  private flash = 0;
  private nextFlash = 5;

  constructor(scene: Phaser.Scene, depth: number) {
    paintTextures(scene.textures);
    this.tiles = this.offsets.map((_, i) => scene.add.tileSprite(0, 0, 512, 512, `fall-rain${i}`).setOrigin(0, 0).setDepth(depth + i).setVisible(false));
  }

  /** `now` skips the fade, for example when a city is opened. */
  set(kind: Weather, now = false): void {
    this.wanted = kind;
    if (now) { this.kind = kind; this.strength = kind === 'clear' ? 0 : 1; this.dress(); }
  }

  /** The daylight colour with the current gloom applied. */
  shade(tint: number): number {
    const g = GLOOM[this.kind];
    const k = this.strength;
    const mix = (s: number): number => Math.round(255 + (((g >> s) & 255) - 255) * k);
    const shaded = multiply(tint, (mix(16) << 16) | (mix(8) << 8) | mix(0));
    // Distant lightning: one soft glow that fades, never a strobe.
    const glow = this.flash * 0.45;
    const lift = (s: number): number => { const c = (shaded >> s) & 255; return Math.round(c + (255 - c) * glow); };
    return glow > 0 ? (lift(16) << 16) | (lift(8) << 8) | lift(0) : shaded;
  }
  /** How hard it rains, 0-1. For the sound of it. */
  get rain(): number { return this.kind === 'rain' ? this.strength * 0.6 : this.kind === 'storm' ? this.strength : 0; }
  get wet(): boolean { return this.rain > 0.3; }
  /** Called with each flash, so it can be followed by thunder. */
  onFlash: () => void = () => {};

  private dress(): void {
    const fall = FALLS[this.kind];
    this.tiles.forEach((t, i) => { if (fall?.layers[i]) t.setTexture(`fall-${fall.texture}${i}`); });
  }

  update(seconds: number, real: number, rig: CameraRig, lamps: number, calm: boolean): void {
    const step = real / 2.5;
    if (this.kind !== this.wanted) {
      this.strength = Math.max(0, this.strength - step);
      if (this.strength === 0) { this.kind = this.wanted; this.dress(); }
    } else this.strength = Math.min(this.kind === 'clear' ? 0 : 1, this.strength + step);

    this.flash = Math.max(0, this.flash - real * 1.8);
    if (this.kind === 'storm' && this.strength === 1 && !calm) {
      this.nextFlash -= seconds;
      if (this.nextFlash <= 0) { this.flash = 1; this.onFlash(); this.nextFlash = 9 + Math.random() * 14; }
    }

    const fall = FALLS[this.kind];
    const a = rig.toWorld(0, 0);
    const b = rig.toWorld(rig.width, rig.height);
    this.tiles.forEach((t, i) => {
      const l = fall?.layers[i];
      const on = l !== undefined && this.strength > 0.02;
      t.setVisible(on);
      if (!l || !on) return;
      const o = this.offsets[i] as { x: number; y: number };
      o.x = (o.x + l.vx * seconds) % TILE;
      o.y = (o.y + l.vy * seconds) % TILE;
      // Whole pixels of the artwork, so drops stay crisp and fixed to the map while it is dragged.
      const x = Math.floor(a.x) - 2;
      const y = Math.floor(a.y) - 2;
      const w = Math.ceil((b.x - a.x) / TILE + 1) * TILE;
      const h = Math.ceil((b.y - a.y) / TILE + 1) * TILE;
      if (t.width !== w || t.height !== h) t.setSize(w, h);
      t.setPosition(x, y).setTilePosition(x - Math.round(o.x), y - Math.round(o.y)).setAlpha(l.alpha * this.strength * (1 - lamps * 0.35));
    });
  }
}

/** Small seamless patterns, drawn once. */
function paintTextures(textures: Phaser.Textures.TextureManager): void {
  if (textures.exists('fall-rain0')) return;
  let seed = 11;
  const random = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const make = (key: string, n: number, colour: (i: number) => string, shape: (i: number) => readonly (readonly [number, number, number, number])[]): void => {
    const c = document.createElement('canvas');
    c.width = c.height = TILE;
    const g = c.getContext('2d');
    if (!g) return;
    for (let i = 0; i < n; i++) {
      const x = Math.floor(random() * TILE);
      const y = Math.floor(random() * TILE);
      g.fillStyle = colour(i);
      for (const [dx, dy, w, h] of shape(i)) for (const ox of [0, -TILE]) for (const oy of [0, -TILE]) g.fillRect(((x + dx + TILE) % TILE) + ox, ((y + dy + TILE) % TILE) + oy, w, h);
    }
    textures.addCanvas(key, c);
  };
  const drop = [[0, 0, 1, 3], [-1, 3, 1, 3]] as const;
  make('fall-rain0', 46, (i) => (i % 3 ? '#cfe4f5' : '#ffffff'), () => drop);
  make('fall-rain1', 60, () => '#a9c8e6', () => [[0, 0, 1, 2], [-1, 2, 1, 1]]);
  make('fall-snow0', 34, () => '#ffffff', (i) => (i % 3 ? [[0, 0, 1, 1]] : [[0, 0, 2, 1], [0, 1, 2, 1]]));
  make('fall-snow1', 44, () => '#e7f1fa', () => [[0, 0, 1, 1]]);
  make('fall-sand0', 34, (i) => (i % 2 ? '#f0d49a' : '#fbe9bd'), (i) => [[0, 0, 5 + (i % 5), 1]]);
  make('fall-sand1', 44, () => '#dcb877', (i) => [[0, 0, 3 + (i % 4), 1]]);
}
