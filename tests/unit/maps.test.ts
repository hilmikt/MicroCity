import { describe, expect, it } from 'vitest';
import { BRIDGE_COST, BUILDINGS, LANDMARKS, ROAD_COST, buildingDef } from '../../src/data/buildings.ts';
import { DEFAULT_MAP, MAPS, mapDef, type MapId } from '../../src/data/maps.ts';
import { ACHIEVEMENTS, MISSIONS } from '../../src/data/missions.ts';
import { MAP_SIZE, tileIndex, tileX, tileY, zoneIdAt } from '../../src/data/world.ts';
import art from '../../src/generated/art.json' with { type: 'json' };
import { DEFAULT_SETTINGS, decodeSave, encodeSave } from '../../src/platform/saveCodec.ts';
import { City } from '../../src/sim/City.ts';
import { createState } from '../../src/sim/state.ts';
import { Bot, invariantErrors } from '../support/bot.ts';
import { hours } from './helpers.ts';

const on = (map: MapId, money = 5_000_000): City => {
  const c = new City(createState('Test', 42, map));
  c.state.treasury = money;
  c.state.nextEventHour = Number.MAX_SAFE_INTEGER;
  c.state.nextRequestHour = Number.MAX_SAFE_INTEGER;
  return c;
};
/** Opens the whole map for a fully grown city. */
const opened = (map: MapId): City => {
  const c = on(map, 1e9);
  c.state.stage = 4;
  for (let round = 0; round < 8; round++) for (const z of c.map.zones) c.unlockZone(z.id);
  expect(c.state.zones).toHaveLength(16);
  return c;
};
const spot = (c: City, id: string): { x: number; y: number } => {
  const def = buildingDef(id);
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (c.canPlace(def, x, y, 0).ok) return { x, y };
  throw new Error(`no room for ${id}`);
};

describe('maps', () => {
  it('are complete and start with open, connected ground', () => {
    expect(MAPS.map((m) => m.id).sort()).toEqual(['delta', 'desert', 'island', 'snow', 'valley']);
    expect(MAPS[0]?.id).toBe(DEFAULT_MAP);
    for (const m of MAPS) {
      expect(m.terrain, m.id).toHaveLength(MAP_SIZE * MAP_SIZE);
      expect(m.zones.map((z) => z.id), m.id).toEqual([...Array(16).keys()]);
      expect(m.zones.filter((z) => z.cost === 0).map((z) => z.id), m.id).toEqual([5, 6, 9, 10]);
      const c = on(m.id, 10_000);
      for (const t of c.state.roads) expect(m.terrain[t], `${m.id} road`).not.toBe('water');
      expect(invariantErrors(c), m.id).toEqual([]);
    }
  });
  it('have usable land in every area that is for sale', () => {
    for (const m of MAPS) for (const z of m.zones) {
      const dry = m.terrain.filter((t, i) => t !== 'water' && zoneIdAt(tileX(i), tileY(i)) === z.id).length;
      expect(dry, `${m.id}: ${z.name}`).toBeGreaterThanOrEqual(6);
    }
  });
  it('can always be opened up completely', () => { for (const m of MAPS) opened(m.id); });
  it('change what buildings yield, for better and worse', () => {
    const valley = on('valley');
    for (const m of MAPS) {
      const c = on(m.id);
      for (const [id, v] of Object.entries(m.yields)) expect(v === 1, `${m.id} ${id}`).toBe(false);
      for (const id of Object.keys(m.yields)) expect(() => buildingDef(id)).not.toThrow();
      if (m.effects.buildCost) expect(c.priceOf(buildingDef('small_house'))).toBeGreaterThan(valley.priceOf(buildingDef('small_house')));
    }
  });
  it('are all playable from the first day', () => {
    for (const m of MAPS) {
      const bot = new Bot({ name: m.id, tax: 0.1, everyHours: 2, upgrades: true, map: m.id }, 7);
      bot.run(25);
      expect(invariantErrors(bot.city), m.id).toEqual([]);
      expect(bot.city.state.population, m.id).toBeGreaterThan(150);
      expect(bot.city.state.treasury, m.id).toBeGreaterThan(0);
    }
  });
  it('have their own pictures', () => {
    const frames = art.frames as Record<string, number[]>;
    for (const m of MAPS) for (let v = 0; v < 4; v++) {
      expect(frames[`${m.trees}_${v}`], `${m.trees}_${v}`).toBeDefined();
      expect(frames[`${m.rocks}_${v}`], `${m.rocks}_${v}`).toBeDefined();
    }
    for (let mask = 0; mask < 16; mask++) expect(frames[`bridge_${mask}`], `bridge ${mask}`).toBeDefined();
  });
});

describe('bridges', () => {
  it('cost more to lay and keep, carry the road network and refund by their own price', () => {
    const c = opened('delta');
    // Row 4 of the delta: the river lies at x = 5 and 6.
    const bank = { x: 4, y: 4 };
    const river = [{ x: 5, y: 4 }, { x: 6, y: 4 }];
    expect(river.map((t) => c.map.terrain[tileIndex(t.x, t.y)])).toEqual(['water', 'water']);
    expect(c.map.terrain[tileIndex(bank.x, bank.y)]).not.toBe('water');
    expect([c.roadCost(5, 4), c.roadCost(4, 4)]).toEqual([BRIDGE_COST, ROAD_COST]);
    const before = c.state.treasury;
    const upkeep = c.metrics.expenses.roads;
    expect(c.buildRoads(river).laid).toBe(2);
    expect(before - c.state.treasury).toBe(BRIDGE_COST * 2);
    expect(c.grid.bridges).toBe(2);
    expect(c.metrics.expenses.roads).toBeGreaterThan(upkeep);
    const held = c.state.treasury;
    expect(c.removeRoad(5, 4).ok).toBe(true);
    expect(c.state.treasury - held).toBeCloseTo(BRIDGE_COST / 2);
    expect(c.grid.bridges).toBe(1);
  });
  it('connect land that is otherwise cut off', () => {
    const c = opened('delta');
    const hall = c.state.buildings[0]!;
    c.buildRoads(Array.from({ length: hall.x }, (_, i) => ({ x: hall.x - 1 - i, y: hall.y })));
    const far = c.state.roads.filter((t) => c.map.terrain[t] !== 'water' && c.grid.network[t]);
    expect(far.length).toBeGreaterThan(0);
    expect(c.grid.bridges).toBeGreaterThan(0);
  });
  it('never carry a building', () => {
    const c = opened('delta');
    for (const d of BUILDINGS) expect(c.canPlace(d, 5, 4, 0).ok, d.id).toBe(false);
  });
});

describe('landmarks', () => {
  const finish = (c: City, id: number): void => { while (c.state.buildings.find((b) => b.id === id)!.left > 0) hours(c, 4); };

  it('are built in three phases at the same price, then help the whole city', () => {
    const c = opened('valley');
    const def = buildingDef('clock_tower');
    const at = spot(c, def.id);
    const speed = c.modifier('buildSpeed');
    const price = c.priceOf(def);
    expect(c.build(def.id, at.x, at.y, 0).ok).toBe(true);
    const b = c.state.buildings.at(-1)!;
    for (const phase of [2, 3]) {
      finish(c, b.id);
      expect(c.modifier('buildSpeed'), 'no bonus before the end').toBeCloseTo(speed);
      const held = c.state.treasury;
      expect(c.upgrade(b.id).ok, `phase ${phase}`).toBe(true);
      expect(held - c.state.treasury).toBeCloseTo(price);
    }
    finish(c, b.id);
    expect(b.level).toBe(3);
    expect(c.modifier('buildSpeed')).toBeCloseTo(speed * 1.2);
    expect(c.upgrade(b.id).ok).toBe(false);
    c.demolish(b.id);
    expect(c.modifier('buildSpeed')).toBeCloseTo(speed);
  });
  it('exist once per city', () => {
    const c = opened('valley');
    const at = spot(c, 'founders_statue');
    expect(c.build('founders_statue', at.x, at.y, 0).ok).toBe(true);
    expect(c.lockReason(buildingDef('founders_statue'))).toMatch(/Already/);
  });
  it('fit on every map and have a picture for every phase', () => {
    const frames = art.frames as Record<string, number[]>;
    expect(LANDMARKS).toHaveLength(6);
    for (const d of LANDMARKS) for (let lv = 1; lv <= 3; lv++) expect(frames[`${d.sprite}_${lv}_0`], `${d.id} ${lv}`).toBeDefined();
    // Without trees and rocks in the way every landmark finds a place.
    for (const m of MAPS) {
      const c = opened(m.id);
      for (const d of LANDMARKS) {
        const [w, h] = d.size;
        let fits = false;
        for (let y = 0; y + h <= MAP_SIZE && !fits; y++) for (let x = 0; x + w <= MAP_SIZE && !fits; x++) {
          fits = [...Array(w * h).keys()].every((i) => { const t = tileIndex(x + (i % w), y + Math.floor(i / w)); return m.terrain[t] !== 'water' && !c.grid.road[t] && !c.grid.occupant[t]; });
        }
        expect(fits, `${d.id} on ${m.id}`).toBe(true);
      }
    }
  });
  it('count for missions and achievements', () => {
    const c = opened('valley');
    const view = { state: c.state, metrics: c.metrics, count: () => 0 };
    const postcard = MISSIONS.find((m) => m.id === 'postcard')!;
    const wonders = ACHIEVEMENTS.find((a) => a.id === 'wonders')!;
    expect(postcard.progress(view)).toBe(0);
    for (const d of [...LANDMARKS].sort((a, b) => b.size[0] - a.size[0])) {
      c.state.buildings.push({ ...c.state.buildings[0]!, id: c.state.nextId++, def: d.id, level: 3 });
      if (d === LANDMARKS[0]) expect(postcard.progress(view)).toBeGreaterThan(0);
    }
    expect(wonders.earned(view)).toBe(true);
  });
});

describe('saves with maps', () => {
  it('keep the map, bridges and landmark phases', () => {
    const c = opened('delta');
    c.buildRoads([{ x: 5, y: 4 }, { x: 6, y: 4 }]);
    const at = spot(c, 'founders_statue');
    c.build('founders_statue', at.x, at.y, 0);
    const back = new City(decodeSave(encodeSave({ settings: { ...DEFAULT_SETTINGS }, city: c.state })).city!);
    expect(back.state.map).toBe('delta');
    expect(back.grid.bridges).toBe(2);
    expect(back.state.buildings.map((b) => [b.def, b.level, b.status])).toEqual(c.state.buildings.map((b) => [b.def, b.level, b.status]));
    expect(invariantErrors(back)).toEqual([]);
  });
  it('put cities from before 1.2, or with an unknown map, in the valley', () => {
    const c = on('valley');
    for (const change of [(s: Record<string, unknown>) => { delete s['map']; }, (s: Record<string, unknown>) => { s['map'] = 'moon'; }]) {
      const file = JSON.parse(encodeSave({ settings: { ...DEFAULT_SETTINGS }, city: c.state }));
      file.version = 2;
      change(file.city);
      expect(decodeSave(JSON.stringify(file)).city?.map).toBe(DEFAULT_MAP);
      expect(mapDef(DEFAULT_MAP).id).toBe('valley');
    }
  });
});
