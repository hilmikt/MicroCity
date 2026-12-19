import type { CameraRig } from './CameraRig.ts';

export type DragKind = 'pan' | 'tool';

export interface PointerHandlers {
  /** Decides what a one-finger or left-button drag does when it starts. */
  dragKind(sx: number, sy: number, touch: boolean): DragKind;
  toolStart(sx: number, sy: number): void;
  toolMove(sx: number, sy: number): void;
  toolEnd(cancelled: boolean): void;
  tap(sx: number, sy: number, touch: boolean): void;
  hover(sx: number, sy: number): void;
  /** Right click without dragging. */
  alternate(): void;
}

interface Finger { x: number; y: number; startX: number; startY: number; button: number; touch: boolean }
const SLOP_CSS = 8;

/**
 * Mouse, pen and touch handling for the map: tap, drag, pinch, wheel.
 * Uses pointer events directly so gestures can be told apart precisely.
 */
export class PointerInput {
  enabled = true;
  private readonly fingers = new Map<number, Finger>();
  private readonly canvas: HTMLCanvasElement;
  private readonly rig: CameraRig;
  private readonly on: PointerHandlers;
  private action: 'none' | 'pending' | 'pan' | 'tool' | 'pinch' = 'none';
  private pinch = { dist: 1, zoom: 1, x: 0, y: 0 };
  private trail: { t: number; x: number; y: number }[] = [];
  private wheel = 0;

  constructor(canvas: HTMLCanvasElement, rig: CameraRig, handlers: PointerHandlers) {
    this.canvas = canvas;
    this.rig = rig;
    this.on = handlers;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e, false));
    canvas.addEventListener('pointercancel', (e) => this.up(e, true));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => this.scroll(e), { passive: false });
  }

  private at(e: MouseEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * this.rig.density, y: (e.clientY - r.top) * this.rig.density };
  }

  /** Drop any gesture in progress, for example when a dialog opens. */
  cancel(): void {
    if (this.action === 'tool') this.on.toolEnd(true);
    this.action = 'none';
    this.fingers.clear();
  }

  private down(e: PointerEvent): void {
    if (!this.enabled) return;
    const p = this.at(e);
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capture */ }
    this.fingers.set(e.pointerId, { ...p, startX: p.x, startY: p.y, button: e.button, touch: e.pointerType !== 'mouse' });
    this.rig.stop();
    if (this.fingers.size === 1) {
      this.action = 'pending';
      this.trail = [{ t: e.timeStamp, ...p }];
    } else if (this.fingers.size === 2) {
      if (this.action === 'tool') this.on.toolEnd(true);
      this.action = 'pinch';
      this.startPinch();
    }
  }

  private pair(): [Finger, Finger] {
    const [a, b] = [...this.fingers.values()];
    return [a as Finger, b as Finger];
  }
  private startPinch(): void {
    const [a, b] = this.pair();
    this.pinch = { dist: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), zoom: this.rig.zoom, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private move(e: PointerEvent): void {
    if (!this.enabled) return;
    const p = this.at(e);
    const f = this.fingers.get(e.pointerId);
    if (!f) { if (e.pointerType === 'mouse') this.on.hover(p.x, p.y); return; }
    const dx = p.x - f.x;
    const dy = p.y - f.y;
    f.x = p.x;
    f.y = p.y;
    if (this.action === 'pinch' && this.fingers.size >= 2) {
      const [a, b] = this.pair();
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      this.rig.pan(mx - this.pinch.x, my - this.pinch.y);
      this.pinch.x = mx;
      this.pinch.y = my;
      this.rig.zoomAt(mx, my, (this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.dist);
      return;
    }
    if (this.action === 'pending' && Math.hypot(p.x - f.startX, p.y - f.startY) > SLOP_CSS * this.rig.density) {
      const kind = f.button === 0 ? this.on.dragKind(f.startX, f.startY, f.touch) : 'pan';
      this.action = kind;
      if (kind === 'tool') this.on.toolStart(f.startX, f.startY);
      else this.rig.pan(p.x - f.startX - dx, p.y - f.startY - dy);
    }
    if (this.action === 'pan') {
      this.rig.pan(dx, dy);
      this.trail.push({ t: e.timeStamp, ...p });
      if (this.trail.length > 6) this.trail.shift();
    } else if (this.action === 'tool') this.on.toolMove(p.x, p.y);
  }

  private up(e: PointerEvent, cancelled: boolean): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (this.action === 'pinch') {
      // A remaining finger keeps panning instead of jumping.
      this.action = this.fingers.size === 1 ? 'pan' : 'none';
      this.trail = [];
      return;
    }
    if (this.fingers.size > 0) return;
    const was = this.action;
    this.action = 'none';
    if (was === 'pending' && !cancelled) {
      if (f.button === 0) this.on.tap(f.startX, f.startY, f.touch); else if (f.button === 2) this.on.alternate();
    } else if (was === 'tool') this.on.toolEnd(cancelled);
    else if (was === 'pan') {
      const a = this.trail[0];
      const b = this.trail[this.trail.length - 1];
      if (a && b && e.timeStamp - b.t < 60 && b.t - a.t > 10) this.rig.fling(((b.x - a.x) / (b.t - a.t)) * 1000, ((b.y - a.y) / (b.t - a.t)) * 1000);
    }
  }

  private scroll(e: WheelEvent): void {
    e.preventDefault();
    if (!this.enabled) return;
    const p = this.at(e);
    // Trackpads send many small steps, mice a few large ones.
    this.wheel += e.deltaY * (e.deltaMode === 1 ? 33 : 1);
    if (Math.abs(this.wheel) < 40) return;
    this.rig.zoomStep(this.wheel < 0 ? 1 : -1, p.x, p.y);
    this.wheel = 0;
  }
}
