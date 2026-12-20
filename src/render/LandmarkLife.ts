import * as Phaser from 'phaser';
import type { City } from '../sim/City.ts';
import type { Building } from '../sim/state.ts';
import { WHEEL_FRAMES } from './atlas.ts';
import { toWorld } from './iso.ts';

/** Where the rocket stands and the lamp burns, measured in the artwork: map units of 32 to a tile, and pixels up. */
const PAD = { x: 96, y: 88, z: 5 };
const LAMP = { x: 15, y: 14, z: 61 };
/** Seconds from ignition until the rocket lifts, and until it is out of sight. */
const IGNITION = 1.4;
const FLIGHT = 8;

interface Surroundings { lamps: number; calm: boolean; puff: (x: number, y: number) => void }

/** What finished landmarks do: the wheel turns, the lighthouse sweeps the sea and rockets leave at noon. */
export class LandmarkLife {
  /** Called when a rocket lifts off. */
  onLaunch: () => void = () => {};
  private wheel: Building | null = null;
  private port: Building | null = null;
  private lighthouse: Building | null = null;
  private turn = 0;
  private sweep = 0;
  /** Seconds since ignition, or null while nothing flies. */
  private flight: number | null = null;
  private waiting: boolean | null = null;
  private readonly rocket: Phaser.GameObjects.Image;
  private readonly flame: Phaser.GameObjects.Graphics;
  private readonly beam: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, make: (frame: string) => Phaser.GameObjects.Image, depth: number) {
    this.rocket = make('rocket').setDepth(depth).setVisible(false);
    this.flame = scene.add.graphics().setDepth(depth - 1);
    this.beam = scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  }

  clear(): void {
    this.wheel = this.port = this.lighthouse = null;
    this.flight = null;
    this.waiting = null;
    this.rocket.setVisible(false);
    this.flame.clear();
    this.beam.clear();
  }

  rebuild(buildings: readonly Building[]): void {
    const done = (def: string): Building | null => buildings.find((b) => b.def === def && b.level === 3 && b.status === 'active' && !b.off) ?? null;
    this.wheel = done('sky_wheel');
    this.port = done('space_center');
    this.lighthouse = done('lighthouse');
    if (!this.port && this.flight !== null) { this.flight = null; this.rocket.setVisible(false); this.flame.clear(); }
    if (!this.port) this.waiting = null;
  }

  /** Does this building change its picture while it stands there? */
  moves(b: Building): boolean { return b === this.wheel || b === this.port; }
  frame(b: Building, still: string): string {
    if (b === this.port) return this.flight !== null || this.waiting === false ? `${still}_empty` : still;
    const f = Math.floor(this.turn) % WHEEL_FRAMES;
    return f === 0 ? still : `${still}_f${f}`;
  }

  tint(tint: number): void { this.rocket.setTint(tint); }

  update(seconds: number, city: City | null, at: Surroundings): void {
    if (!at.calm) this.turn += seconds * 4;
    this.sweep += seconds * 0.7;
    this.drawBeam(at.lamps);
    const port = this.port;
    if (!port || !city) return;
    // A rocket stands ready every other day and leaves at noon.
    const ready = city.day % 2 === 1 || city.hour < 12;
    if (this.waiting === true && !ready) this.flight = 0;
    this.waiting = ready;
    if (this.flight === null) return;
    if (this.flight < IGNITION && this.flight + seconds >= IGNITION) this.onLaunch();
    this.flight += seconds;
    const [px, py] = port.rot ? [PAD.y, PAD.x] : [PAD.x, PAD.y];
    const p = toWorld(port.x + px / 32 - 0.5, port.y + py / 32 - 0.5);
    const up = Math.max(0, this.flight - IGNITION) ** 2.2 * 9;
    const shake = this.flight < IGNITION + 1 && seconds > 0 && !at.calm ? Math.round(Math.random()) : 0;
    this.rocket.setVisible(true).setPosition(p.x + shake, p.y - PAD.z - up).setAlpha(Math.min(1, (FLIGHT - this.flight) / 1.5));
    const foot = { x: p.x + shake, y: p.y + 16 - PAD.z - up };
    this.flame.clear();
    if (this.flight > 0.5) {
      const long = 8 + Math.random() * 6 + Math.min(16, up / 12);
      for (const [w, l, c] of [[5, 1, 0xf0655a], [3.4, 0.8, 0xffb347], [1.8, 0.55, 0xfff6cc]] as const) this.flame.fillStyle(c, 0.95).fillTriangle(foot.x - w, foot.y, foot.x + w, foot.y, foot.x, foot.y + long * l);
    }
    if (seconds > 0 && this.flight < IGNITION + 2.6 && Math.random() < 0.6) at.puff(p.x + (Math.random() - 0.5) * 18, p.y + 14);
    if (this.flight > FLIGHT) { this.flight = null; this.rocket.setVisible(false); this.flame.clear(); }
  }

  private drawBeam(lamps: number): void {
    this.beam.clear();
    const b = this.lighthouse;
    if (!b || lamps < 0.15) return;
    const [lx, ly] = b.rot ? [LAMP.y, LAMP.x] : [LAMP.x, LAMP.y];
    const p = toWorld(b.x + lx / 32, b.y + ly / 32);
    const y = p.y - LAMP.z;
    for (const side of [0, Math.PI]) for (const [reach, width] of [[210, 0.17], [160, 0.13], [100, 0.1]] as const) {
      const at = (a: number): [number, number] => [p.x + Math.cos(a) * reach, y + (Math.sin(a) * reach) / 2 + reach * 0.16];
      const a = this.sweep + side;
      this.beam.fillStyle(0xfff0b8, 0.1 * lamps).fillTriangle(p.x, y, ...at(a - width), ...at(a + width));
    }
  }
}
