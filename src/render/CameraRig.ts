import type * as Phaser from 'phaser';
import { MAP_SIZE } from '../data/world.ts';
import { toMap, toWorld } from './iso.ts';

const LEVELS = [0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 8];
/** Closest zoom in CSS pixels per art pixel, so every screen density gets the same range. */
const MAX_CSS = 4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** Camera position, zoom and easing. `zoom` is device pixels per art pixel. */
export class CameraRig {
  zoom = 2;
  /** World point at the middle of the screen. */
  x = 0;
  y = 320;
  /** Device pixels per CSS pixel. */
  density = 1;
  private w = 1;
  private h = 1;
  private vx = 0;
  private vy = 0;
  private target: { x: number; y: number; zoom: number } | null = null;
  private anchor: { sx: number; sy: number; wx: number; wy: number; zoom: number } | null = null;

  /** Screen size in device pixels. */
  get width(): number { return this.w; }
  get height(): number { return this.h; }

  /** Far enough out to see the whole map with a little room around it. */
  get minZoom(): number { return Math.min(this.density, Math.max(0.3 * this.density, Math.min(this.w / 1400, this.h / 900))); }
  get maxZoom(): number { return MAX_CSS * this.density; }

  /** Keeps the same spot centred and the same apparent size when the screen changes. */
  resize(w: number, h: number, density: number): void {
    if (density !== this.density) this.zoom *= density / this.density;
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.density = density;
    this.target = null;
    this.anchor = null;
    this.clampAll();
  }

  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: this.x + (sx - this.w / 2) / this.zoom, y: this.y + (sy - this.h / 2) / this.zoom };
  }
  toScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: (wx - this.x) * this.zoom + this.w / 2, y: (wy - this.y) * this.zoom + this.h / 2 };
  }

  /** Starting view: fills the screen with the starting area at a crisp zoom. */
  frameStart(): void {
    const css = this.w / this.density;
    const want = clamp(Math.min(css / 400, this.h / this.density / 430), 0.9, 3) * this.density;
    this.zoom = LEVELS.reduce((best, l) => (Math.abs(l - want) < Math.abs(best - want) ? l : best), 1);
    const c = toWorld(10, 10.5);
    this.x = c.x;
    this.y = c.y;
    this.stop();
    this.clampAll();
  }

  pan(dx: number, dy: number): void {
    this.target = null;
    this.anchor = null;
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clampAll();
  }
  fling(vx: number, vy: number): void { this.vx = vx; this.vy = vy; }
  stop(): void { this.vx = this.vy = 0; this.target = null; this.anchor = null; }

  /** Zoom immediately around a screen point (pinch). */
  zoomAt(sx: number, sy: number, zoom: number): void {
    const p = this.toWorld(sx, sy);
    this.zoom = clamp(zoom, this.minZoom, this.maxZoom);
    this.x = p.x - (sx - this.w / 2) / this.zoom;
    this.y = p.y - (sy - this.h / 2) / this.zoom;
    this.target = null;
    this.anchor = null;
    this.clampAll();
  }
  /** Glide to the next crisp zoom level, keeping a screen point in place. */
  zoomStep(dir: 1 | -1, sx = this.w / 2, sy = this.h / 2): void {
    const from = this.anchor?.zoom ?? this.zoom;
    const options = LEVELS.filter((l) => l >= this.minZoom && l <= this.maxZoom);
    const next = dir > 0 ? options.find((l) => l > from * 1.01) : options.reverse().find((l) => l < from * 0.99);
    if (next === undefined) return;
    const p = this.toWorld(sx, sy);
    this.target = null;
    this.anchor = { sx, sy, wx: p.x, wy: p.y, zoom: next };
  }
  /** Glide so that a world point ends up at the given screen offset from the centre. */
  focus(wx: number, wy: number, offsetX = 0, offsetY = 0): void {
    this.vx = this.vy = 0;
    this.anchor = null;
    this.target = { x: wx - offsetX / this.zoom, y: wy - offsetY / this.zoom, zoom: this.zoom };
  }

  private clampAll(): void {
    this.zoom = clamp(this.zoom, this.minZoom, this.maxZoom);
    const m = toMap(this.x, this.y);
    const c = toWorld(clamp(m.x, 0, MAP_SIZE), clamp(m.y, 0, MAP_SIZE));
    this.x = c.x;
    this.y = c.y;
  }

  update(seconds: number): void {
    const ease = 1 - Math.exp(-seconds * 14);
    if (this.anchor) {
      const a = this.anchor;
      this.zoom += (a.zoom - this.zoom) * ease;
      const done = Math.abs(a.zoom - this.zoom) < 0.01;
      if (done) this.zoom = a.zoom;
      this.x = a.wx - (a.sx - this.w / 2) / this.zoom;
      this.y = a.wy - (a.sy - this.h / 2) / this.zoom;
      if (done) this.anchor = null;
      this.clampAll();
    } else if (this.target) {
      const k = 1 - Math.exp(-seconds * 8);
      this.x += (this.target.x - this.x) * k;
      this.y += (this.target.y - this.y) * k;
      if (Math.hypot(this.target.x - this.x, this.target.y - this.y) < 0.3) this.target = null;
      this.clampAll();
    } else if (this.vx || this.vy) {
      this.pan(this.vx * seconds, this.vy * seconds);
      const drag = Math.exp(-seconds * 6);
      this.vx *= drag;
      this.vy *= drag;
      if (Math.hypot(this.vx, this.vy) < 12) this.vx = this.vy = 0;
    }
  }

  /** Writes the view to Phaser, aligned to whole device pixels so the art stays crisp. */
  apply(cam: Phaser.Cameras.Scene2D.Camera): void {
    const snap = (v: number): number => Math.round(v * this.zoom) / this.zoom;
    cam.setOrigin(0, 0).setZoom(this.zoom).setScroll(snap(this.x - this.w / 2 / this.zoom), snap(this.y - this.h / 2 / this.zoom));
  }
}
