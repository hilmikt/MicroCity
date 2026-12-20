import type { Terrain } from './types.ts';

/** Measurements every map shares. The maps themselves are in maps.ts. */
export const MAP_SIZE = 20;
export const ZONE_SIZE = 5;
export const ZONES_PER_SIDE = MAP_SIZE / ZONE_SIZE;

export const tileIndex = (x: number, y: number): number => y * MAP_SIZE + x;
export const tileX = (i: number): number => i % MAP_SIZE;
export const tileY = (i: number): number => Math.floor(i / MAP_SIZE);
export const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE;

/** Extra cost of clearing a tile before building on it. */
export const CLEARING_COST: Record<Terrain, number> = { grass: 0, forest: 60, rock: 180, water: 0 };

export const zoneIdAt = (x: number, y: number): number =>
  Math.floor(y / ZONE_SIZE) * ZONES_PER_SIDE + Math.floor(x / ZONE_SIZE);

export const START_ZONES: readonly number[] = [5, 6, 9, 10];
export const TOWN_HALL_POS = { x: 9, y: 9 } as const;
export const START_ROADS: readonly (readonly [number, number])[] =
  [7, 8, 9, 10, 11, 12].map((x) => [x, 11] as const);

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
