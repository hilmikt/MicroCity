/** Shared data-definition types. Definitions are pure data: no rendering, no mutable state. */

export type Category = 'residential' | 'agriculture' | 'commercial' | 'industrial' | 'public' | 'recreation' | 'landmark';
export type Terrain = 'grass' | 'forest' | 'water' | 'rock';
export type Stage = 1 | 2 | 3 | 4;

export interface TerrainBonus {
  terrain: Terrain;
  /** Tiles around the footprint that are counted. */
  radius: number;
  /** Output bonus per matching tile. */
  perTile: number;
  max: number;
}

/** All rates are per in-game day, at level 1, fully staffed and supplied. */
export interface BuildingDef {
  id: string;
  name: string;
  category: Category;
  description: string;
  /** Atlas frame prefix. Frames are `${sprite}_${level}_${rotation}`. */
  sprite: string;
  /** Footprint in tiles at rotation 0: [x, y]. */
  size: readonly [number, number];
  cost: number;
  buildHours: number;
  maintenance: number;
  jobs: number;
  stage: Stage;
  /** Research that must be completed before this can be built. */
  research?: string;
  needsRoad: boolean;
  /** Must touch at least one water tile. */
  needsShore?: boolean;
  /** Cannot be bought or demolished by the player. */
  unique?: boolean;

  powerUse: number;
  waterUse: number;

  residents?: number;
  /** Income multiplier of the residents who live here. */
  wealth?: number;
  food?: number;
  water?: number;
  power?: number;
  customers?: number;
  spend?: number;
  industry?: number;
  health?: number;
  education?: number;
  sanitation?: number;
  recreation?: number;
  tech?: number;
  /** Fractional commerce bonus for the whole city. */
  transit?: number;
  tourism?: number;
  exportDemand?: number;

  pollution?: number;
  /** Desirability added to homes nearby. */
  appeal?: number;
  terrainBonus?: TerrainBonus;
  /**
   * A landmark: one per city, built in three phases that the player pays for one by one.
   * The boost covers the whole city once the last phase is done.
   */
  landmark?: { phases: readonly [string, string, string]; boost: Partial<Record<ModifierKey, number>>; reward: string };
}

export interface ZoneDef {
  id: number;
  name: string;
  cost: number;
  stage: Stage;
  /** Output multiplier for buildings of the category inside this zone. */
  bonus?: { category: Category; mult: number };
  blurb: string;
}

export type ModifierKey =
  | 'food' | 'water' | 'power' | 'commerce' | 'industry' | 'tax' | 'growth'
  | 'happiness' | 'buildSpeed' | 'buildCost' | 'maintenance' | 'powerUse'
  | 'health' | 'recreation' | 'sanitation' | 'jobs' | 'tech';

export interface ResearchDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  stage: Stage;
  requires: readonly string[];
  /** Multiplicative effects, e.g. food: 1.25. `happiness` is additive. */
  effects: Partial<Record<ModifierKey, number>>;
  unlocks?: readonly string[];
  icon: string;
}

export interface TimedEffect {
  key: ModifierKey;
  /** Multiplier, or points for `happiness`. */
  value: number;
  hours: number;
}

export interface EventChoice {
  label: string;
  detail: string;
  /** Cost as a fraction of the stage's event budget. Zero means free. */
  cost: number;
  effects: readonly TimedEffect[];
  /** Cash received, as a fraction of the stage's event budget. */
  gain?: number;
}

export interface EventDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  tone: 'good' | 'bad';
  minStage: Stage;
  minPopulation: number;
  weight: number;
  /** One choice means the event is informational and has no decision. */
  choices: readonly EventChoice[];
}
