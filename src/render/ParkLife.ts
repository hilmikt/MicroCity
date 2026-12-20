import type * as Phaser from 'phaser';
import { buildingDef } from '../data/buildings.ts';
import type { Building } from '../sim/state.ts';
import { applyFrame } from './atlas.ts';
import { toWorld } from './iso.ts';

type Axis = 'x' | 'y';
/** A walk inside a building's lot, in art pixels: back and forth along `axis`. */
interface Stroll { from: number; to: number; row: number; axis: Axis; who: 'person' | 'dog walker' }
const walk = (from: number, to: number, row: number, axis: Axis = 'x', who: Stroll['who'] = 'person'): Stroll => ({ from, to, row, axis, who });

const STROLLS: Record<string, (level: number) => readonly Stroll[]> = {
  small_farm: () => [walk(6, 58, 52)],
  large_farm: () => [walk(6, 42, 60), walk(52, 90, 84)],
  dairy_farm: () => [walk(8, 56, 47)],
  // The fountain stands in the middle from level 2 on, so the paths end before it.
  small_park: (level) => (level === 1 ? [walk(3, 29, 16, 'x', 'dog walker')] : [walk(22, 30, 16), walk(22, 30, 16, 'y', 'dog walker')]),
  city_park: () => [walk(42, 62, 31, 'x', 'dog walker'), walk(2, 21, 32), walk(42, 62, 32, 'y'), walk(2, 21, 30, 'y', 'dog walker')],
};
/** Duck ponds: centre and radius. */
const PONDS: Record<string, readonly [number, number, number]> = { city_park: [47, 17, 6.5] };

interface Walker { img: Phaser.GameObjects.Image; dog: Phaser.GameObjects.Image | null; b: Building; path: Stroll; phase: number; look: number; speed: number }
interface Duck { img: Phaser.GameObjects.Image; b: Building; angle: number }

const pad = (u: number, v: number, b: Building): { x: number; y: number } => {
  const [a, c] = b.rot ? [v, u] : [u, v];
  return toWorld(b.x + a / 32 - 0.5, b.y + c / 32 - 0.5);
};

/** People, dogs and ducks inside farms and parks. Purely decorative. */
export class ParkLife {
  private walkers: Walker[] = [];
  private ducks: Duck[] = [];
  private readonly sprite: (frame: string) => Phaser.GameObjects.Image;

  constructor(sprite: (frame: string) => Phaser.GameObjects.Image) { this.sprite = sprite; }

  rebuild(buildings: readonly Building[]): void {
    for (const w of this.walkers) { w.img.destroy(); w.dog?.destroy(); }
    for (const d of this.ducks) d.img.destroy();
    this.walkers = [];
    this.ducks = [];
    for (const b of buildings) {
      if (b.status === 'building' || b.off) continue;
      (STROLLS[b.def]?.(b.level) ?? []).forEach((path, i) => {
        const look = (b.id + i * 5) % 6;
        this.walkers.push({ img: this.sprite('person_0_x_0'), dog: path.who === 'dog walker' ? this.sprite(`dog_${(b.id + i) % 3}_x_0`) : null, b, path, phase: (b.id * 0.37 + i * 0.29) % 1, look, speed: 0.6 + ((b.id + i * 3) % 5) * 0.06 });
      });
      if (PONDS[b.def]) for (let i = 0; i < 2; i++) this.ducks.push({ img: this.sprite(`duck_${i}`), b, angle: b.id + i * 2.4 });
    }
  }

  tint(colour: number): void {
    for (const w of this.walkers) { w.img.setTint(colour); w.dog?.setTint(colour); }
    for (const d of this.ducks) d.img.setTint(colour);
  }

  update(seconds: number, step: number, rankOf: (b: Building) => number, o: { out: boolean; wet: boolean }): void {
    for (const w of this.walkers) {
      const { from, to, row, axis, who } = w.path;
      const farm = who === 'person' && buildingDef(w.b.def).food !== undefined;
      // The same pace everywhere: long paths simply take longer.
      w.phase = (w.phase + (seconds * w.speed * 2.2) / Math.max(8, to - from)) % 1;
      const away = w.phase < 0.5;
      const along = from + (to - from) * (away ? w.phase * 2 : 2 - w.phase * 2);
      const show = o.out && !(o.wet && !farm);
      w.img.setVisible(show);
      w.dog?.setVisible(show);
      if (!show) continue;
      const screen: Axis = w.b.rot ? (axis === 'x' ? 'y' : 'x') : axis;
      const at = (d: number): { x: number; y: number } => (axis === 'x' ? pad(along + d, row, w.b) : pad(row, along + d, w.b));
      const p = at(0);
      const depth = rankOf(w.b) + 0.5;
      const frame = [0, 1, 0, 2][step] as number;
      applyFrame(w.img, `person_${w.look}_${screen}_${seconds === 0 ? 0 : frame}`);
      w.img.setPosition(p.x, p.y).setDepth(depth);
      if (w.dog) {
        const q = at(away ? 5 : -5);
        applyFrame(w.dog, `dog_${(w.b.id + w.look) % 3}_${screen}_${seconds === 0 ? 0 : step % 2}`);
        // The model faces the near side; walking away only needs a mirror image along the other axis.
        w.dog.setPosition(q.x, q.y).setDepth(depth + (away ? 0.1 : -0.1));
      }
    }
    for (const d of this.ducks) {
      const [cx, cy, r] = PONDS[d.b.def] as readonly [number, number, number];
      d.angle += seconds * 0.22;
      const p = pad(cx + Math.cos(d.angle) * r, cy + Math.sin(d.angle) * r, d.b);
      d.img.setPosition(p.x, p.y).setDepth(rankOf(d.b) + 0.4).setVisible(o.out);
    }
  }

  get count(): number { return this.walkers.length + this.ducks.length; }
}
