import type * as Phaser from 'phaser';
import { applyFrame } from './atlas.ts';

interface Flock { birds: { img: Phaser.GameObjects.Image; dx: number; dy: number; beat: number }[]; x: number; y: number; vx: number; vy: number }

/** Flocks of birds and a hot-air balloon that drift over the city in fair weather. */
export class SkyLife {
  private flock: Flock | null = null;
  private nextFlock = 4;
  private balloon: Phaser.GameObjects.Image | null = null;
  private balloonY = 0;
  private nextBalloon = 35;
  private pool: Phaser.GameObjects.Image[] = [];
  private readonly sprite: (frame: string) => Phaser.GameObjects.Image;
  private readonly depth: number;

  constructor(sprite: (frame: string) => Phaser.GameObjects.Image, depth: number) { this.sprite = sprite; this.depth = depth; }

  clear(): void {
    this.land();
    this.balloon?.setVisible(false);
    this.nextFlock = 3;
    this.nextBalloon = 25;
  }
  private land(): void {
    for (const b of this.flock?.birds ?? []) { b.img.setVisible(false); this.pool.push(b.img); }
    this.flock = null;
  }

  update(seconds: number, clock: number, o: { day: boolean; fair: boolean; tint: number; quality: number }): void {
    this.nextFlock -= seconds;
    if (!this.flock && this.nextFlock <= 0 && o.day && o.fair) this.launch(o.quality);
    const f = this.flock;
    if (f) {
      f.x += f.vx * seconds;
      f.y += f.vy * seconds;
      for (const b of f.birds) {
        applyFrame(b.img, `bird_${Math.floor(clock * 5 + b.beat) % 3 === 0 ? 1 : 0}`);
        b.img.setFlipX(f.vx < 0).setPosition(Math.round(f.x + b.dx), Math.round(f.y + b.dy + Math.sin(clock * 2 + b.beat) * 2)).setTint(o.tint);
      }
      if (Math.abs(f.x) > 1000) { this.land(); this.nextFlock = 14 + Math.random() * 26; }
    }

    this.nextBalloon -= seconds;
    const b = this.balloon;
    if (b?.visible) {
      b.x += seconds * 14;
      b.y = this.balloonY + Math.sin(clock * 0.5) * 3;
      b.setTint(o.tint);
      if (b.x > 800) { b.setVisible(false); this.nextBalloon = 60 + Math.random() * 90; }
    } else if (this.nextBalloon <= 0 && o.day && o.fair) {
      this.balloonY = 60 + Math.random() * 380;
      this.balloon ??= this.sprite('balloon').setDepth(this.depth + 1);
      this.balloon.setVisible(true).setPosition(-760, this.balloonY);
    }
  }

  private launch(quality: number): void {
    const right = Math.random() < 0.5;
    const n = Math.max(3, Math.round((4 + Math.random() * 4) * quality));
    const birds = Array.from({ length: n }, (_, i) => {
      const img = (this.pool.pop() ?? this.sprite('bird_0')).setVisible(true).setDepth(this.depth);
      // A loose V behind the leader.
      const side = i % 2 ? 1 : -1;
      const back = Math.ceil(i / 2) * 11;
      return { img, dx: (right ? -back : back) + Math.random() * 3, dy: side * Math.ceil(i / 2) * 6 + Math.random() * 3, beat: i * 0.7 };
    });
    this.flock = { birds, x: right ? -900 : 900, y: 40 + Math.random() * 480, vx: (right ? 1 : -1) * (42 + Math.random() * 16), vy: (Math.random() - 0.5) * 8 };
  }
}
