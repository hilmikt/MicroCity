import type * as Phaser from 'phaser';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; span: number; colour: number; trail: boolean }
interface Rocket { x: number; y: number; vy: number; top: number; colours: readonly number[]; ring: boolean }

const PALETTES: readonly (readonly number[])[] = [
  [0xffd23f, 0xfff6cc, 0xff8a2a], [0xff5a4a, 0xffc4b4, 0xffe07a], [0x3fb6ff, 0xffffff, 0x6f8bff], [0x8be04a, 0xf4ffd0, 0x35b88a], [0xe06bff, 0xffd6ff, 0x8a6bff],
];
const LIMIT = 520;

/** Pixel fireworks above the city. Each spark is one little square drawn in a single batch. */
export class Fireworks {
  private readonly g: Phaser.GameObjects.Graphics;
  private rockets: Rocket[] = [];
  private sparks: Spark[] = [];
  private left = 0;
  private wait = 0;
  private centre = { x: 0, y: 0 };
  /** Called for every burst, so it can be heard. */
  onBurst: () => void = () => {};

  constructor(scene: Phaser.Scene, depth: number) { this.g = scene.add.graphics().setDepth(depth); }

  /** 0-1: how far the sky has dimmed for the show. */
  dusk = 0;

  get active(): boolean { return this.left > 0 || this.rockets.length > 0 || this.sparks.length > 0; }
  start(x: number, y: number, seconds: number): void {
    this.centre = { x, y };
    this.left = Math.max(this.left, seconds);
  }
  stop(): void { this.left = 0; this.rockets = []; this.sparks = []; this.dusk = 0; this.g.clear(); }

  update(seconds: number, quality: number): void {
    this.dusk = Math.max(0, Math.min(1, this.dusk + (this.left > 0 ? seconds : -seconds) / 1.2));
    if (!this.active) return;
    this.left = Math.max(0, this.left - seconds);
    this.wait -= seconds;
    if (this.left > 0 && this.wait <= 0) {
      this.wait = 0.22 + Math.random() * 0.45;
      const x = this.centre.x + (Math.random() - 0.5) * 300;
      this.rockets.push({ x, y: this.centre.y + 70, vy: -170 - Math.random() * 30, top: this.centre.y - 45 - Math.random() * 95, colours: PALETTES[Math.floor(Math.random() * PALETTES.length)] as readonly number[], ring: Math.random() < 0.3 });
    }
    const g = this.g.clear();
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i] as Rocket;
      r.y += r.vy * seconds;
      r.vy += 70 * seconds;
      g.fillStyle(0xfff0c0, 1).fillRect(Math.round(r.x), Math.round(r.y), 1, 3).fillStyle(0xffb060, 0.6).fillRect(Math.round(r.x), Math.round(r.y) + 3, 1, 4);
      if (r.y <= r.top || r.vy > -20) { this.burst(r, quality); this.rockets.splice(i, 1); }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i] as Spark;
      s.life += seconds;
      const t = s.life / s.span;
      if (t >= 1) { this.sparks.splice(i, 1); continue; }
      const drag = Math.exp(-seconds * 1.9);
      s.vx *= drag;
      s.vy = s.vy * drag + 34 * seconds;
      s.x += s.vx * seconds;
      s.y += s.vy * seconds;
      // Sparks flicker as they go out.
      if (t > 0.65 && Math.random() < 0.35) continue;
      const size = t < 0.3 ? 3 : t < 0.8 ? 2 : 1;
      g.fillStyle(s.colour, 1 - t ** 4).fillRect(Math.round(s.x), Math.round(s.y), size, size);
      if (s.trail && t < 0.7) g.fillStyle(s.colour, 0.5).fillRect(Math.round(s.x - s.vx * 0.06), Math.round(s.y - s.vy * 0.06), 1, 1);
    }
  }

  private burst(r: Rocket, quality: number): void {
    this.onBurst();
    const n = Math.round((r.ring ? 34 : 54) * quality);
    for (let i = 0; i < n && this.sparks.length < LIMIT; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const speed = r.ring ? 150 : 40 + Math.random() * 130;
      this.sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.9, life: 0, span: 1.3 + Math.random() * 0.9, colour: r.colours[i % r.colours.length] as number, trail: i % 2 === 0 });
    }
  }
}
