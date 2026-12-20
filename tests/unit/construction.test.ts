import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/data/buildings.ts';
import type { BuildingDef } from '../../src/data/types.ts';
import { tileIndex } from '../../src/data/world.ts';
import { footprint } from '../../src/sim/grid.ts';
import { invariantErrors } from '../support/bot.ts';
import { hours, newCity, place } from './helpers.ts';

const reason = (r: { ok: boolean; reason?: string }): string | undefined => (r.ok ? undefined : r.reason);

describe('catalogue', () => {
  it('has at least 20 buildings with unique ids and sane values', () => {
    expect(BUILDINGS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(BUILDINGS.map((b) => b.id)).size).toBe(BUILDINGS.length);
    for (const b of BUILDINGS) {
      expect(b.size[0]).toBeGreaterThan(0);
      if (!b.unique) { expect(b.cost).toBeGreaterThan(0); expect(b.buildHours).toBeGreaterThan(0); }
    }
  });
});

describe('placement', () => {
  it('charges exactly once and starts under construction', () => {
    const c = newCity(10000);
    expect(c.build('small_house', 8, 10).ok).toBe(true);
    expect(c.state.treasury).toBe(10000 - 600);
    const b = c.state.buildings.at(-1)!;
    expect(b.status).toBe('building');
    expect(c.metrics.housing).toBe(0);
    hours(c, 1);
    expect(b.status).toBe('building');
    hours(c, 1);
    expect(b.status).toBe('active');
    expect(c.metrics.housing).toBe(6);
  });

  it('rejects every kind of invalid spot without charging', () => {
    const c = newCity(1e6);
    const cases: [string, number, number, RegExp][] = [
      ['small_house', 9, 9, /already here/],
      ['small_house', 8, 11, /road/],
      ['small_house', 2, 2, /Unlock this land/],
      ['small_house', -1, 5, /Outside/],
      ['small_house', 6, 14, /water/],
      ['small_house', 6, 6, /Needs a road/],
      ['fishing_dock', 8, 10, /next to water/],
      ['apartment', 8, 10, /Town stage/],
    ];
    for (const [id, x, y, why] of cases) expect(reason(c.build(id, x, y)), `${id} ${x},${y}`).toMatch(why);
    expect(c.state.treasury).toBe(1e6);
    expect(c.state.buildings).toHaveLength(1);
  });

  it('checks the whole footprint', () => {
    const c = newCity(1e6);
    expect(c.build('small_farm', 8, 12).ok).toBe(true);
    expect(reason(c.build('small_farm', 9, 13))).toMatch(/already here/);
    expect(reason(c.build('small_farm', 14, 12))).toMatch(/Unlock this land/);
  });

  it('swaps the footprint of non-square buildings when rotated', () => {
    const wide = { size: [3, 1] } as unknown as BuildingDef;
    expect(footprint(wide, 0)).toEqual([3, 1]);
    expect(footprint(wide, 1)).toEqual([1, 3]);
  });

  it('refuses when the treasury is short', () => {
    const c = newCity(599);
    expect(reason(c.build('small_house', 8, 10))).toBe('Not enough money.');
    expect(c.state.treasury).toBe(599);
  });

  it('charges for clearing forest and turns it into usable land', () => {
    const c = newCity(1e6);
    c.buildRoads([{ x: 13, y: 11 }]);
    expect(c.state.cleared).toContain(tileIndex(13, 11));
    expect(c.state.treasury).toBe(1e6 - 40 - 60);
  });
});

describe('upgrade, demolish and refund', () => {
  it('upgrades through a build phase and keeps the old level working', () => {
    const c = newCity(1e6);
    c.state.stage = 2;
    const id = place(c, 'small_house', 8, 10);
    const before = c.state.treasury;
    expect(c.upgrade(id).ok).toBe(true);
    expect(before - c.state.treasury).toBe(450);
    expect(c.upgrade(id).ok).toBe(false);
    expect(c.metrics.housing).toBe(6);
    hours(c, 2);
    expect(c.byId(id)?.level).toBe(2);
    expect(c.metrics.housing).toBe(10);
    expect(reason(c.upgrade(id))).toMatch(/City stage/);
  });

  it('never refunds more than was paid, at any point', () => {
    const c = newCity(1e6);
    c.state.stage = 3;
    c.build('small_house', 8, 10);
    const b = c.state.buildings.at(-1)!;
    expect(c.refundFor(b)).toBe(450);
    hours(c, 3);
    expect(c.refundFor(b)).toBe(300);
    c.upgrade(b.id);
    expect(c.refundFor(b)).toBe(Math.floor(300 + 450 * 0.75));
    const t = c.state.treasury;
    const refund = c.refundFor(b);
    expect(c.demolish(b.id).ok).toBe(true);
    expect(c.state.treasury).toBe(t + refund);
    expect(c.demolish(b.id).ok).toBe(false);
    expect(c.state.treasury).toBe(t + refund);
  });

  it('protects the Town Hall', () => {
    const c = newCity();
    expect(c.demolish(1).ok).toBe(false);
    expect(c.toggleOpen(1).ok).toBe(false);
  });
});

describe('roads', () => {
  it('cuts off buildings when the link to the Town Hall is removed', () => {
    const c = newCity(1e6);
    place(c, 'small_house', 7, 10);
    expect(c.metrics.housing).toBe(6);
    c.removeRoad(8, 11);
    expect(c.metrics.housing).toBe(0);
    expect(c.buildRoads([{ x: 8, y: 11 }]).laid).toBe(1);
    expect(c.metrics.housing).toBe(6);
  });
  it('skips occupied tiles, never charges twice and stops when broke', () => {
    const c = newCity(100);
    const r = c.buildRoads([{ x: 12, y: 11 }, { x: 12, y: 12 }, { x: 12, y: 12 }, { x: 12, y: 13 }, { x: 12, y: 14 }]);
    expect(r.laid).toBe(2);
    expect(c.state.treasury).toBe(20);
    expect(r.reason).toBeDefined();
    expect(invariantErrors(c)).toEqual([]);
  });
});

describe('land', () => {
  it('unlocks neighbours only, once, for the listed price', () => {
    const c = newCity(1e6);
    expect(reason(c.unlockZone(12))).toMatch(/neighbour/);
    expect(reason(c.unlockZone(7))).toMatch(/Town stage/);
    expect(c.unlockZone(4).ok).toBe(true);
    expect(c.state.treasury).toBe(1e6 - 4000);
    expect(c.unlockZone(4).ok).toBe(false);
    expect(c.state.treasury).toBe(1e6 - 4000);
  });
});
