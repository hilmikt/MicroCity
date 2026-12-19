import { describe, expect, it } from 'vitest';
import { DAY_MS, SimClock, type Speed } from '../../src/sim/SimClock.ts';
import { TICKS_PER_DAY } from '../../src/sim/state.ts';

const run = (clock: SimClock, ms: number, frame: number): void => { for (let t = 0; t < ms - 1e-6; t += frame) clock.advance(frame); };

describe('SimClock', () => {
  it.each([[1, 120_000], [2, 60_000], [4, 30_000]] as [Speed, number][])('runs a day at %ix in %i ms at any frame rate', (speed, ms) => {
    for (const frame of [1000 / 144, 1000 / 60, 1000 / 30, 100]) {
      let ticks = 0;
      const c = new SimClock(() => ticks++);
      c.speed = speed;
      run(c, ms, frame);
      expect(Math.abs(ticks - TICKS_PER_DAY)).toBeLessThanOrEqual(2);
    }
  });
  it('does not drift when the speed is switched constantly', () => {
    let ticks = 0;
    let expected = 0;
    const c = new SimClock(() => ticks++);
    const speeds: Speed[] = [1, 4, 2, 1, 2, 4];
    for (let i = 0; i < 60_000; i++) {
      c.speed = speeds[i % 6] as Speed;
      expected += 16 * c.speed;
      c.advance(16);
    }
    expect(Math.abs(ticks - expected / (DAY_MS / TICKS_PER_DAY))).toBeLessThanOrEqual(1);
  });
  it('makes no progress while paused or held, and resumes cleanly', () => {
    let ticks = 0;
    const c = new SimClock(() => ticks++);
    c.paused = true;
    run(c, 10_000, 16);
    c.paused = false;
    c.hold('event');
    run(c, 10_000, 16);
    expect(ticks).toBe(0);
    c.release('event');
    run(c, 1000, 16);
    expect(ticks).toBeGreaterThanOrEqual(3);
  });
  it('stops mid-frame when a tick opens a decision, and ignores huge gaps', () => {
    let ticks = 0;
    const c: SimClock = new SimClock(() => { if (++ticks === 1) c.hold('event'); });
    c.speed = 4;
    c.advance(250);
    c.advance(250);
    expect(ticks).toBe(1);
    ticks = 0;
    const d = new SimClock(() => ticks++);
    d.advance(3_600_000);
    d.advance(NaN);
    d.advance(-5);
    expect(ticks).toBeLessThanOrEqual(1);
  });
});
