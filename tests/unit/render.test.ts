import { describe, expect, it } from 'vitest';
import { createDemoCity } from '../../src/app/demoCity.ts';
import { BUILDINGS, buildingDef } from '../../src/data/buildings.ts';
import { mapDef } from '../../src/data/maps.ts';
import { MAP_SIZE, tileIndex, tileX, tileY } from '../../src/data/world.ts';
import art from '../../src/generated/art.json' with { type: 'json' };
import { lightAt, multiply } from '../../src/render/daylight.ts';
import { drawOrder, type Footprint } from '../../src/render/depth.ts';
import { toMap, toTile, toWorld } from '../../src/render/iso.ts';
import { Traffic } from '../../src/render/traffic.ts';
import { footprint } from '../../src/sim/grid.ts';

const frames = art.frames as Record<string, number[]>;

describe('isometric coordinates', () => {
  it('converts both ways for every tile corner', () => {
    for (let y = 0; y <= MAP_SIZE; y++) for (let x = 0; x <= MAP_SIZE; x++) {
      const w = toWorld(x, y);
      const m = toMap(w.x, w.y);
      expect(m.x).toBeCloseTo(x, 9);
      expect(m.y).toBeCloseTo(y, 9);
    }
  });
  it('uses 64 by 32 tiles and finds the tile under a point', () => {
    const o = toWorld(0, 0);
    expect(toWorld(1, 0)).toEqual({ x: o.x + 32, y: o.y + 16 });
    expect(toWorld(0, 1)).toEqual({ x: o.x - 32, y: o.y + 16 });
    for (const [dx, dy] of [[0.5, 0.5], [0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98]] as const) {
      const w = toWorld(7 + dx, 12 + dy);
      expect(toTile(w.x, w.y)).toEqual({ x: 7, y: 12 });
    }
  });
});

describe('depth order', () => {
  const overlapOnScreen = (a: Footprint, b: Footprint): boolean => !(a.x + a.w - a.y <= b.x - b.y - b.h || b.x + b.w - b.y <= a.x - a.y - a.h);
  /** Every pair that overlaps on screen must be drawn back to front. */
  const check = (items: Footprint[]): void => {
    const rank = drawOrder(items);
    expect(rank.size).toBe(items.length);
    for (const a of items) for (const b of items) {
      if (a === b || !overlapOnScreen(a, b)) continue;
      if (a.x + a.w <= b.x || a.y + a.h <= b.y) expect((rank.get(a.id) as number) < (rank.get(b.id) as number), `${JSON.stringify(a)} before ${JSON.stringify(b)}`).toBe(true);
    }
  };

  it('handles the case that x + y sorting gets wrong', () => {
    // The small house stands in front of the big building's left side although its x + y is smaller.
    check([{ id: 1, x: 2, y: 2, w: 3, h: 3 }, { id: 2, x: 1, y: 5, w: 1, h: 1 }, { id: 3, x: 5, y: 1, w: 1, h: 1 }, { id: 4, x: 1, y: 3, w: 1, h: 1 }]);
  });

  it('is correct for 200 random cities of mixed footprints', () => {
    let seed = 12345;
    const random = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let round = 0; round < 200; round++) {
      const used = new Uint8Array(144);
      const items: Footprint[] = [];
      for (let k = 0; k < 60; k++) {
        const w = 1 + Math.floor(random() * 3);
        const h = 1 + Math.floor(random() * 3);
        const x = Math.floor(random() * (13 - w));
        const y = Math.floor(random() * (13 - h));
        let free = true;
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (used[j * 12 + i]) free = false;
        if (!free) continue;
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) used[j * 12 + i] = 1;
        items.push({ id: items.length + 1, x, y, w, h });
      }
      check(items);
    }
  });
});

describe('artwork', () => {
  it('has a picture for every building, level and rotation', () => {
    for (const b of BUILDINGS) {
      for (let level = 1; level <= 3; level++) for (const rot of b.unique ? [0] : [0, 1]) expect(frames, `${b.sprite}_${level}_${rot}`).toHaveProperty([`${b.sprite}_${level}_${rot}`]);
      for (let k = 0; k < 3; k++) expect(frames).toHaveProperty([`site_${b.size[0]}_${k}`]);
    }
  });
  it('has every road shape', () => { for (let i = 0; i < 16; i++) expect(frames).toHaveProperty([`road_${i}`]); });
});

describe('menu showcase city', () => {
  const city = createDemoCity();
  it('has no overlapping buildings, roads or water', () => {
    const seen = new Set<number>();
    for (const b of city.state.buildings) {
      const [w, h] = footprint(buildingDef(b.def), b.rot);
      for (let y = b.y; y < b.y + h; y++) for (let x = b.x; x < b.x + w; x++) {
        const t = tileIndex(x, y);
        expect(seen.has(t), `${b.def} at ${x},${y} overlaps`).toBe(false);
        expect(city.grid.road[t], `${b.def} at ${x},${y} stands on a road`).toBe(0);
        expect(mapDef(city.state.map).terrain[t]).not.toBe('water');
        seen.add(t);
      }
    }
  });
});

describe('traffic', () => {
  it('stays on connected roads, keeps moving and never throws', () => {
    const net = new Uint8Array(MAP_SIZE * MAP_SIZE);
    for (let i = 3; i < 16; i++) { net[tileIndex(i, 8)] = 1; net[tileIndex(9, i)] = 1; }
    const t = new Traffic();
    t.setNetwork(net);
    for (let i = 0; i < 2000; i++) {
      if (i % 10 === 0) t.setTargets({ cars: 10, people: 12, buses: true, vans: true });
      t.update(1 / 30);
      for (const a of t.agents) {
        expect(net[a.tile]).toBe(1);
        expect(Math.abs(a.x - tileX(a.tile) - 0.5)).toBeLessThanOrEqual(0.51);
        expect(Math.abs(a.y - tileY(a.tile) - 0.5)).toBeLessThanOrEqual(0.51);
      }
    }
    expect(t.agents.length).toBeGreaterThan(15);
    const before = t.agents.map((a) => [a.x, a.y]);
    for (let i = 0; i < 300; i++) t.update(1 / 30);
    expect(t.agents.filter((a, i) => Math.hypot(a.x - (before[i]?.[0] ?? 0), a.y - (before[i]?.[1] ?? 0)) > 0.05).length).toBeGreaterThan(t.agents.length * 0.7);
  });
  it('removes agents whose road is gone and copes with no roads at all', () => {
    const net = new Uint8Array(MAP_SIZE * MAP_SIZE);
    net[0] = 1;
    net[1] = 1;
    const t = new Traffic();
    t.setNetwork(net);
    for (let i = 0; i < 20; i++) t.setTargets({ cars: 5, people: 5, buses: false, vans: false });
    expect(t.agents.length).toBeGreaterThan(0);
    t.setNetwork(new Uint8Array(MAP_SIZE * MAP_SIZE));
    t.setTargets({ cars: 5, people: 5, buses: false, vans: false });
    t.update(0.1);
    expect(t.agents.length).toBe(0);
  });
});

describe('daylight', () => {
  it('is bright at noon, dark at midnight and changes without jumps', () => {
    expect(lightAt(12).lamps).toBe(0);
    expect(lightAt(0).lamps).toBe(1);
    for (let h = 0; h < 24; h += 0.1) expect(Math.abs(lightAt(h).lamps - lightAt((h + 0.1) % 24).lamps)).toBeLessThan(0.2);
  });
  it('multiplies colours per channel', () => {
    expect(multiply(0xffffff, 0x123456)).toBe(0x123456);
    expect(multiply(0x808080, 0x000000)).toBe(0);
  });
});
