import type { Stage, Terrain, ZoneDef } from './types.ts';

export const MAP_SIZE = 20;
export const ZONE_SIZE = 5;
export const ZONES_PER_SIDE = MAP_SIZE / ZONE_SIZE;

/** Hand-authored terrain. g = grass, f = forest, w = water, r = rock. Row = y, column = x. */
const ROWS = [
  'rrrrgrrgrggfgffrrrrr',
  'rrrgrrrggrgfffgrrrrr',
  'rrgggrggrgfggffgrrrr',
  'rggfggrgggfgfgggrrgr',
  'gggfgggggrggggfggrgg',
  'ggfgggggggfggggffgff',
  'fggggfgggggggggfffgf',
  'gfggggggggggggggffff',
  'ggggggggggggfgggfgff',
  'wggggggggggggggggffg',
  'wwwggggggggggggggfff',
  'wwwwgggggggggfgggffg',
  'wwwwwgggggggggggfggf',
  'wwwwwwggfgggggggggfg',
  'wwwwwwwggggggggggggg',
  'wwwwwwwwggggggggfggg',
  'wwwwwwwgggfggggggggg',
  'wwwwwwgggggggggggfgg',
  'wwwwwggfgggggggggggg',
  'wwwwwwgggggfggfggggg',
] as const;

const CODE: Record<string, Terrain> = { g: 'grass', f: 'forest', w: 'water', r: 'rock' };

export const tileIndex = (x: number, y: number): number => y * MAP_SIZE + x;
export const tileX = (i: number): number => i % MAP_SIZE;
export const tileY = (i: number): number => Math.floor(i / MAP_SIZE);
export const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE;

export const TERRAIN: readonly Terrain[] = ROWS.flatMap((row) => [...row].map((c) => CODE[c] as Terrain));
export const terrainAt = (x: number, y: number): Terrain => TERRAIN[tileIndex(x, y)] as Terrain;

/** Extra cost of clearing a tile before building on it. */
export const CLEARING_COST: Record<Terrain, number> = { grass: 0, forest: 60, rock: 180, water: 0 };

export const zoneIdAt = (x: number, y: number): number =>
  Math.floor(y / ZONE_SIZE) * ZONES_PER_SIDE + Math.floor(x / ZONE_SIZE);

export const START_ZONES: readonly number[] = [5, 6, 9, 10];
export const TOWN_HALL_POS = { x: 9, y: 9 } as const;
export const START_ROADS: readonly (readonly [number, number])[] =
  [7, 8, 9, 10, 11, 12].map((x) => [x, 11] as const);

const zone = (id: number, name: string, cost: number, stage: Stage, blurb: string, bonus?: ZoneDef['bonus']): ZoneDef =>
  ({ id, name, cost, stage, blurb, ...(bonus ? { bonus } : {}) });

export const ZONES: readonly ZoneDef[] = [
  zone(0, 'Granite Peak', 90000, 3, 'Ore-rich slopes. Industry +25%.', { category: 'industrial', mult: 1.25 }),
  zone(1, 'Stonefield', 14000, 2, 'Open rocky ground. Industry +15%.', { category: 'industrial', mult: 1.15 }),
  zone(2, 'Birch Rise', 9000, 2, 'Light woodland for suburbs or sawmills.'),
  zone(3, 'Iron Ridge', 60000, 3, 'Solid rock and minerals. Industry +20%.', { category: 'industrial', mult: 1.2 }),
  zone(4, 'West Meadow', 4000, 1, 'Sunny pasture. Farms +20%.', { category: 'agriculture', mult: 1.2 }),
  zone(5, 'Old Town', 0, 1, 'Where it all began.'),
  zone(6, 'Old Town', 0, 1, 'Where it all began.'),
  zone(7, 'Timberland', 6500, 2, 'Deep forest. Industry +10%.', { category: 'industrial', mult: 1.1 }),
  zone(8, 'Lakeside', 5500, 2, 'Scenic shoreline. Shops +15%.', { category: 'commercial', mult: 1.15 }),
  zone(9, 'Old Town', 0, 1, 'Where it all began.'),
  zone(10, 'Old Town', 0, 1, 'Where it all began.'),
  zone(11, 'East Woods', 7500, 2, 'Quiet, tree-lined plots.'),
  zone(12, 'Deep Lake', 25000, 2, 'Mostly water, with a sheltered bank. Farms +30%.', { category: 'agriculture', mult: 1.3 }),
  zone(13, 'South Shore', 8500, 2, 'Beach front. Shops +20%.', { category: 'commercial', mult: 1.2 }),
  zone(14, 'Golden Fields', 5000, 1, 'The best soil around. Farms +30%.', { category: 'agriculture', mult: 1.3 }),
  zone(15, 'Southgate', 30000, 3, 'Flat open land for grand projects. Shops +10%.', { category: 'commercial', mult: 1.1 }),
];

export const zoneDef = (id: number): ZoneDef => ZONES[id] as ZoneDef;

export function zoneNeighbours(id: number): number[] {
  const zx = id % ZONES_PER_SIDE;
  const zy = Math.floor(id / ZONES_PER_SIDE);
  const out: number[] = [];
  if (zx > 0) out.push(id - 1);
  if (zx < ZONES_PER_SIDE - 1) out.push(id + 1);
  if (zy > 0) out.push(id - ZONES_PER_SIDE);
  if (zy < ZONES_PER_SIDE - 1) out.push(id + ZONES_PER_SIDE);
  return out;
}
