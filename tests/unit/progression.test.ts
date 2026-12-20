import { describe, expect, it } from 'vitest';
import { BUILDINGS, buildingDef } from '../../src/data/buildings.ts';
import { ACHIEVEMENTS, MISSIONS } from '../../src/data/missions.ts';
import { RESEARCH } from '../../src/data/research.ts';
import { STAGES } from '../../src/data/stages.ts';
import { mapDef } from '../../src/data/maps.ts';
import { MAP_SIZE } from '../../src/data/world.ts';

const ZONES = mapDef('valley').zones;
import { invariantErrors } from '../support/bot.ts';
import { days, hours, newCity, starterCity } from './helpers.ts';

describe('content', () => {
  it('meets the promised amounts', () => {
    expect(RESEARCH.length).toBeGreaterThanOrEqual(10);
    expect(MISSIONS.length).toBeGreaterThanOrEqual(15);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(10);
    expect(STAGES.map((s) => s.name)).toEqual(['Settlement', 'Town', 'City', 'Metropolis']);
  });
  it('has no dangling references', () => {
    for (const b of BUILDINGS) if (b.research) expect(RESEARCH.some((r) => r.id === b.research && r.unlocks?.includes(b.id)), b.id).toBe(true);
    for (const r of RESEARCH) for (const q of r.requires) expect(RESEARCH.some((o) => o.id === q), `${r.id} -> ${q}`).toBe(true);
    for (const r of RESEARCH) for (const u of r.unlocks ?? []) expect(buildingDef(u).research).toBe(r.id);
  });
});

describe('missions', () => {
  it('tracks progress by itself and pays each reward once', () => {
    const c = starterCity();
    hours(c, 3);
    expect(c.openMissions().find((x) => x.def.id === 'first_homes')?.done).toBe(true);
    const before = c.state.treasury;
    expect(c.claimMission('first_homes').ok).toBe(true);
    expect(c.state.treasury).toBe(before + 500);
    expect(c.claimMission('first_homes').ok).toBe(false);
    expect(c.claimMission('metropolis').ok).toBe(false);
    expect(c.state.treasury).toBe(before + 500);
  });
});

describe('research', () => {
  it('needs points, prerequisites and the right stage, then changes the city', () => {
    const c = starterCity();
    days(c, 2);
    c.state.tech = 0;
    expect(c.research('crop_rotation').ok).toBe(false);
    c.state.tech = 100;
    expect(c.research('retail_logistics').ok).toBe(false);
    const food = c.metrics.food.production;
    expect(c.research('crop_rotation').ok).toBe(true);
    expect(c.state.tech).toBe(96);
    expect(c.metrics.food.production).toBeCloseTo(food * 1.25);
    expect(c.research('crop_rotation').ok).toBe(false);
  });
  it('can unlock every building', () => {
    const c = newCity(1e9);
    c.state.stage = 4;
    expect(c.isUnlocked(buildingDef('skyscraper'))).toBe(false);
    c.state.tech = 1e4;
    for (let i = 0; i < RESEARCH.length; i++) for (const r of RESEARCH) c.research(r.id);
    expect(c.state.research).toHaveLength(RESEARCH.length);
    for (const b of BUILDINGS) if (!b.unique) expect(c.isUnlocked(b), b.id).toBe(true);
  });
});

describe('stages', () => {
  it('needs more than population', () => {
    const c = newCity(1e6);
    c.state.population = 60;
    c.refresh();
    expect(c.stageProgress()[0]).toMatchObject({ label: 'Citizens', met: true });
    hours(c, 1);
    expect(c.state.stage).toBe(1);
  });

  it('allows the final goal of 25,000 citizens to be met on this map', () => {
    const c = newCity(1e10);
    c.state.stage = 4;
    c.state.tech = 1e5;
    for (let i = 0; i < RESEARCH.length; i++) for (const r of RESEARCH) c.research(r.id);
    for (let i = 0; i < 6; i++) for (const z of ZONES) c.unlockZone(z.id);
    expect(c.state.zones).toHaveLength(16);

    const rows = [3, 7, 11, 15, 19];
    const cols = [0, 6, 12, 17];
    const lane = (x: number, y: number): boolean => rows.includes(y) || cols.includes(x);
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (lane(x, y)) c.buildRoads([{ x, y }]);
    const want: [string, number][] = [
      ['robotics_campus', 3], ['stadium', 1], ['large_farm', 4], ['university', 1],
      ['skyscraper', 8], ['water_plant', 6], ['solar_farm', 3], ['hospital', 1],
      ['sanitation_depot', 8], ['restaurant', 6], ['small_park', 4],
    ];
    const missing: string[] = [];
    for (const [id, n] of want) {
      const def = buildingDef(id);
      let left = n;
      for (let y = 0; y < MAP_SIZE && left; y++) for (let x = 0; x < MAP_SIZE && left; x++) {
        let clash = false;
        for (let j = 0; j < def.size[1]; j++) for (let i = 0; i < def.size[0]; i++) if (lane(x + i, y + j)) clash = true;
        if (!clash && c.build(id, x, y).ok) left--;
      }
      if (left) missing.push(`${id} x${left}`);
    }
    expect(missing).toEqual([]);
    for (let lvl = 2; lvl <= 3; lvl++) {
      days(c, 3);
      for (const b of [...c.state.buildings]) c.upgrade(b.id);
    }
    days(c, 14);
    expect(invariantErrors(c)).toEqual([]);
    expect(c.stageProgress().filter((r) => !r.met)).toEqual([]);
    expect(c.state.finished).toBe(true);
  });
});
