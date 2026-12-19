import { TICKS_PER_DAY } from './state.ts';

export type Speed = 1 | 2 | 4;
export const SPEEDS: readonly Speed[] = [1, 2, 4];

export const DAY_MS = 120_000;
export const TICK_MS = DAY_MS / TICKS_PER_DAY;
/** Longest frame that is simulated. A tab that slept for an hour must not replay it. */
const MAX_FRAME_MS = 250;

/**
 * Fixed-timestep clock. Real time goes in, whole ticks come out, and the
 * remainder is carried over, so day length does not depend on frame rate.
 */
export class SimClock {
  speed: Speed = 1;
  /** Player-controlled pause. */
  paused = false;
  /** Reasons the game itself holds time, such as an open decision. */
  private holds = new Set<string>();
  private carry = 0;
  private readonly step: () => void;

  constructor(step: () => void) { this.step = step; }

  get running(): boolean { return !this.paused && this.holds.size === 0; }

  hold(reason: string): void { this.holds.add(reason); }
  release(reason: string): void { this.holds.delete(reason); }

  /** Returns the number of ticks simulated. */
  advance(realMs: number): number {
    if (!this.running || !(realMs > 0)) return 0;
    this.carry += Math.min(realMs, MAX_FRAME_MS) * this.speed;
    let ticks = 0;
    // `running` is re-checked because a tick can open a decision that holds time.
    while (this.carry >= TICK_MS && this.running) {
      this.carry -= TICK_MS;
      this.step();
      ticks++;
    }
    return ticks;
  }

  /** Progress towards the next tick, 0-1, for smooth visuals. */
  get fraction(): number { return Math.min(1, this.carry / TICK_MS); }
}
