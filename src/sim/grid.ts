import { buildingDef, MAX_LEVEL, TOWN_HALL } from '../data/buildings.ts';
import { mapDef, terrainOf, zoneOf, type MapId } from '../data/maps.ts';
import { MAP_SIZE, inBounds, tileIndex, tileX, tileY, zoneIdAt } from '../data/world.ts';
import type { BuildingDef, ModifierKey, Terrain } from '../data/types.ts';
import { comboBonuses, findCombos, gapBetween } from './combos.ts';
import { clamp, type CityState } from './state.ts';

export const footprint = (def: BuildingDef, rot: 0 | 1): [number, number] =>
  rot === 0 ? [def.size[0], def.size[1]] : [def.size[1], def.size[0]];

export function tilesOf(x: number, y: number, w: number, h: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push(tileIndex(x + i, y + j));
  return out;
}

/** Tiles sharing an edge with the footprint. */
export function edgeTiles(x: number, y: number, w: number, h: number): number[] {
  const out: number[] = [];
  const add = (tx: number, ty: number): void => { if (inBounds(tx, ty)) out.push(tileIndex(tx, ty)); };
  for (let i = 0; i < w; i++) { add(x + i, y - 1); add(x + i, y + h); }
  for (let j = 0; j < h; j++) { add(x - 1, y + j); add(x + w, y + j); }
  return out;
}

const DESIRABILITY_RADIUS = 4;

/** Everything derived from the layout. Rebuilt only when the layout changes. */
export class Grid {
  /** Building id per tile, 0 when empty. */
  readonly occupant = new Int32Array(MAP_SIZE * MAP_SIZE);
  readonly road = new Uint8Array(MAP_SIZE * MAP_SIZE);
  /** Roads joined to the Town Hall. */
  readonly network = new Uint8Array(MAP_SIZE * MAP_SIZE);
  readonly connected = new Map<number, boolean>();
  readonly outputBonus = new Map<number, number>();
  readonly desirability = new Map<number, number>();
  /** Neighborhood combos in the city now, with their members. */
  readonly combos: ReadonlyMap<string, ReadonlySet<number>>;
  /** Output multiplier from combos. Missing means none. */
  readonly comboBonus: ReadonlyMap<number, number>;
  /** City-wide effects of finished landmarks. */
  readonly boosts = new Map<ModifierKey, number>();
  /** Roads that stand on water. */
  readonly bridges: number = 0;

  constructor(state: CityState) {
    const { terrain } = mapDef(state.map);
    for (const r of state.roads) { this.road[r] = 1; if (terrain[r] === 'water') this.bridges++; }
    const cleared = new Set(state.cleared);
    for (const b of state.buildings) {
      const [w, h] = footprint(buildingDef(b.def), b.rot);
      for (const t of tilesOf(b.x, b.y, w, h)) this.occupant[t] = b.id;
    }
    this.traceNetwork(state);
    for (const b of state.buildings) {
      const def = buildingDef(b.def);
      this.connected.set(b.id, !def.needsRoad || this.touchesNetwork(def, b.x, b.y, b.rot));
      this.outputBonus.set(b.id, outputBonusAt(state.map, def, b.x, b.y, b.rot, cleared));
      if (def.landmark && b.level === MAX_LEVEL && b.status === 'active' && !b.off && this.connected.get(b.id)) {
        for (const [key, v] of Object.entries(def.landmark.boost) as [ModifierKey, number][]) {
          const before = this.boosts.get(key);
          this.boosts.set(key, before === undefined ? v : key === 'happiness' ? before + v : before * v);
        }
      }
    }
    this.scoreHomes(state);
    this.combos = findCombos(state.buildings.filter((b) => b.status !== 'building' && !b.off));
    this.comboBonus = comboBonuses(this.combos);
  }

  touchesNetwork(def: BuildingDef, x: number, y: number, rot: 0 | 1): boolean {
    const [w, h] = footprint(def, rot);
    return edgeTiles(x, y, w, h).some((t) => this.network[t] === 1);
  }

  private traceNetwork(state: CityState): void {
    const queue: number[] = [];
    const visit = (t: number): void => {
      if (this.road[t] && !this.network[t]) { this.network[t] = 1; queue.push(t); }
    };
    for (const b of state.buildings) {
      if (b.def !== TOWN_HALL) continue;
      const [w, h] = footprint(buildingDef(b.def), b.rot);
      edgeTiles(b.x, b.y, w, h).forEach(visit);
    }
    for (let i = 0; i < queue.length; i++) {
      const t = queue[i] as number;
      edgeTiles(tileX(t), tileY(t), 1, 1).forEach(visit);
    }
  }

  private scoreHomes(state: CityState): void {
    const sources = state.buildings.filter((b) => {
      const d = buildingDef(b.def);
      return b.status !== 'building' && !b.off && (d.appeal || d.pollution);
    });
    for (const home of state.buildings) {
      if (!buildingDef(home.def).residents) continue;
      let score = 1;
      for (const s of sources) {
        const gap = gapBetween(home, s);
        if (gap > DESIRABILITY_RADIUS) continue;
        const near = 1 - (gap - 1) / (DESIRABILITY_RADIUS + 1);
        const d = buildingDef(s.def);
        score += near * ((d.appeal ?? 0) - (d.pollution ?? 0) * 0.05);
      }
      this.desirability.set(home.id, clamp(score, 0.6, 1.4));
    }
  }
}

/** Land bonus (map, zone and surrounding terrain) a building gets at a position. 1 = none. */
export function outputBonusAt(map: MapId, def: BuildingDef, x: number, y: number, rot: 0 | 1, cleared: ReadonlySet<number>): number {
  const [w, h] = footprint(def, rot);
  let mult = mapDef(map).yields[def.id] ?? 1;
  const zone = zoneOf(map, zoneIdAt(x, y));
  if (zone.bonus?.category === def.category) mult *= zone.bonus.mult;
  const tb = def.terrainBonus;
  if (tb) {
    let n = 0;
    for (let j = y - tb.radius; j < y + h + tb.radius; j++) {
      for (let i = x - tb.radius; i < x + w + tb.radius; i++) {
        if (!inBounds(i, j)) continue;
        if (terrainOf(map, i, j) === tb.terrain && !cleared.has(tileIndex(i, j))) n++;
      }
    }
    mult *= 1 + Math.min(tb.max, n * tb.perTile);
  }
  return mult;
}

/** Terrain as it looks now: cleared forest and rock count as grass. */
export const currentTerrain = (state: CityState, t: number): Terrain => {
  const base = mapDef(state.map).terrain[t] as Terrain;
  return base !== 'water' && state.cleared.includes(t) ? 'grass' : base;
};
