import type { Category, ModifierKey, Stage, Terrain, ZoneDef } from './types.ts';
import type { Climate } from './weather.ts';
import { MAP_SIZE, tileIndex } from './world.ts';

export type MapId = 'valley' | 'island' | 'desert' | 'snow' | 'delta';

export interface WorldMap {
  id: MapId;
  name: string;
  blurb: string;
  /** What this place is good at, and what makes it hard. Shown when a city is founded. */
  good: string;
  bad: string;
  difficulty: 'Easy' | 'Normal' | 'Hard';
  climate: Climate;
  /** Sprite families for forest and rock tiles. */
  trees: 'forest' | 'palm' | 'cactus' | 'fir';
  rocks: 'rock' | 'mesa';
  terrain: readonly Terrain[];
  zones: readonly ZoneDef[];
  /** City-wide, for as long as the city stands. Same rules as research. */
  effects: Partial<Record<ModifierKey, number>>;
  /** Output of single buildings here. Shown as a land bonus. */
  yields: Readonly<Record<string, number>>;
}

const CODE: Record<string, Terrain> = { g: 'grass', f: 'forest', w: 'water', r: 'rock' };
/** Hand-drawn: g = open ground, f = trees, w = water, r = rock. Row = y, column = x. */
function draw(...rows: string[]): readonly Terrain[] {
  if (rows.length !== MAP_SIZE || rows.some((r) => r.length !== MAP_SIZE)) throw new Error('A map has the wrong size.');
  return rows.flatMap((row) => [...row].map((c) => CODE[c] as Terrain));
}

type Bonus = [category: Category, percent: number];
type ZoneRow = readonly [name: string, cost: number, stage: Stage, blurb: string, bonus?: Bonus];
const BONUS_NAME: Partial<Record<Category, string>> = { agriculture: 'Farms', commercial: 'Shops', industrial: 'Industry' };
/** The first town always lies in the middle: areas 5, 6, 9 and 10. */
function land(home: string, rows: Readonly<Record<number, ZoneRow>>): readonly ZoneDef[] {
  return Array.from({ length: 16 }, (_, id): ZoneDef => {
    const row = rows[id];
    if (!row) return { id, name: home, cost: 0, stage: 1, blurb: 'Where it all began.' };
    const [name, cost, stage, blurb, bonus] = row;
    return bonus
      ? { id, name, cost, stage, blurb: `${blurb} ${BONUS_NAME[bonus[0]]} +${bonus[1]}%.`, bonus: { category: bonus[0], mult: 1 + bonus[1] / 100 } }
      : { id, name, cost, stage, blurb };
  });
}

export const MAPS: readonly WorldMap[] = [
  {
    id: 'valley', name: 'Green Valley', difficulty: 'Easy', climate: 'temperate', trees: 'forest', rocks: 'rock',
    blurb: 'Meadows, a lake and hills full of ore. A good place to learn.',
    good: 'A bit of everything, and four real seasons', bad: 'No special bonus',
    effects: {}, yields: {},
    terrain: draw(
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
      'wwgggggggggggggggfff',
      'wwwggggggggggfgggffg',
      'wwwgggggggggggggfggf',
      'wwwwggggfgggggggggfg',
      'wwwwwwwggggggggggggg',
      'wwwwwwwwggggggggfggg',
      'wwwfgwwgggfggggggggg',
      'wwfggwgggggggggggfgg',
      'wfgggggfgggggggggggg',
      'wggggwgggggfggfggggg',
    ),
    zones: land('Old Town', {
      0: ['Granite Peak', 90000, 3, 'Ore-rich slopes.', ['industrial', 25]],
      1: ['Stonefield', 14000, 2, 'Open rocky ground.', ['industrial', 15]],
      2: ['Birch Rise', 9000, 2, 'Light woodland for suburbs or sawmills.'],
      3: ['Iron Ridge', 60000, 3, 'Solid rock and minerals.', ['industrial', 20]],
      4: ['West Meadow', 4000, 1, 'Sunny pasture.', ['agriculture', 20]],
      7: ['Timberland', 6500, 2, 'Deep forest.', ['industrial', 10]],
      8: ['Lakeside', 5500, 2, 'Scenic shoreline.', ['commercial', 15]],
      11: ['East Woods', 7500, 2, 'Quiet, tree-lined plots.'],
      12: ['Deep Lake', 25000, 2, 'Mostly water, with a sheltered bank.', ['agriculture', 30]],
      13: ['South Shore', 8500, 2, 'Beach front.', ['commercial', 20]],
      14: ['Golden Fields', 5000, 1, 'The best soil around.', ['agriculture', 30]],
      15: ['Southgate', 30000, 3, 'Flat open land for grand projects.', ['commercial', 10]],
    }),
  },
  {
    id: 'delta', name: 'River Delta', difficulty: 'Normal', climate: 'temperate', trees: 'forest', rocks: 'rock',
    blurb: 'Rich mud between wide rivers. Whoever builds bridges rules the delta.',
    good: 'Farms and waterworks +25%', bad: 'Rivers cut the land apart, so you need bridges',
    effects: { water: 1.25 },
    yields: { small_farm: 1.25, dairy_farm: 1.25, large_farm: 1.25 },
    terrain: draw(
      'gggwwggggggggwwggggg',
      'ggggwwgggfgggwwggggg',
      'gfggwwgggggggwwggfgg',
      'gggggwwgggggfwwwgggg',
      'ggfggwwgggggggwwgggg',
      'gggggwwgggggggwwgggg',
      'ggggwwfgggggggwwggfg',
      'ggggwwgggggggggwwggg',
      'gfgwwgggggggggggwwgg',
      'wwwwwggggggggggfwwgg',
      'wwwwggggggggggggwwgf',
      'gggwwgggggggggggwwgg',
      'ggggwwggggggggggwwgg',
      'gggggwwwggggggwwwwgg',
      'ggfgggwwwwgggwwwwwww',
      'ggggggggwwwgggwggwww',
      'ggggfggggwwggggwgggw',
      'gfgggggggwwgggwgfggw',
      'gggggggggwwwggwgggww',
      'ggggggggwwwwwwwwwwww',
    ),
    zones: land('Ferry Town', {
      0: ['Reed Bank', 5500, 2, 'Soft soil across the west arm.', ['agriculture', 15]],
      1: ['Upstream Fields', 4000, 1, 'Dry land you can reach without a bridge.', ['agriculture', 20]],
      2: ['Mill Bend', 5000, 1, 'Flat ground beside the current.', ['industrial', 10]],
      3: ['Heron Reach', 12000, 2, 'A wide quiet bank.'],
      4: ['Mudflats', 6500, 2, 'The darkest soil in the delta.', ['agriculture', 30]],
      7: ['East Landing', 9000, 2, 'Where the trade boats tie up.', ['commercial', 15]],
      8: ['Willow Bank', 7500, 2, 'A calm strip for homes and shops.', ['commercial', 10]],
      11: ['Far Bank', 14000, 2, 'Room for heavy work, away from homes.', ['industrial', 15]],
      12: ['Great Marsh', 24000, 2, 'A large drained plain.', ['agriculture', 20]],
      13: ['River Fork', 16000, 2, 'A green point between two rivers.', ['commercial', 20]],
      14: ['Sandbar', 9000, 2, 'Small, sunny and surrounded by water.', ['commercial', 25]],
      15: ['Delta Mouth', 38000, 3, 'The last land before the sea.', ['industrial', 20]],
    }),
  },
  {
    id: 'island', name: 'Coral Island', difficulty: 'Hard', climate: 'tropical', trees: 'palm', rocks: 'rock',
    blurb: 'Palm beaches and warm water all year round. Every tile of land counts.',
    good: 'Fishing Docks +30%, shops +10%', bad: 'Little land, and building costs 10% more',
    effects: { commerce: 1.1, buildCost: 1.1 },
    yields: { fishing_dock: 1.3 },
    terrain: draw(
      'wwwwwwwwwwwwwwwwwwww',
      'wwwrrggwwggggwwfggww',
      'wwrrrggwwggggggggggw',
      'wwrrggggggggggggggfw',
      'wwwggffggggggggggggw',
      'wwwggggggggggggggggw',
      'wwwggggggggggggggfww',
      'wwgggggggggggggggffw',
      'wffggggggggggggggggw',
      'wffgggggggggggggggww',
      'wwfgggggggggggggggww',
      'wwgggggggggggggggwww',
      'wwwggggggggggggfgwww',
      'wwwwgggggggggggwwwww',
      'wwwwwgggggggggwwgggw',
      'wwggwwgggggggwwggggw',
      'wggggwwwggggwwggggrw',
      'wgggggwwwgggwwwggrrw',
      'wwggffwwwwwwwwwggrww',
      'wwwwwwwwwwwwwwwwwwww',
    ),
    zones: land('Harbor Town', {
      0: ['Smuggler Rock', 12000, 2, 'Old stone above the surf.', ['industrial', 25]],
      1: ['North Beach', 5000, 1, 'White sand close to town.', ['commercial', 15]],
      2: ['Palm Point', 6500, 2, 'The best sunset on the island.', ['commercial', 20]],
      3: ['Coconut Cove', 14000, 2, 'A sheltered green corner.', ['agriculture', 20]],
      4: ['West Dunes', 4000, 1, 'Grassy dunes for fields.', ['agriculture', 25]],
      7: ['Parrot Grove', 7500, 2, 'Shady gardens.', ['agriculture', 15]],
      8: ['Turtle Bay', 8500, 2, 'A long, calm beach.', ['commercial', 15]],
      11: ['Coral Edge', 6000, 2, 'A narrow strip by the reef.'],
      12: ['Little Sister', 22000, 2, 'A second island. Bring a bridge.', ['agriculture', 30]],
      13: ['South Pier', 5500, 2, 'A spit of land with deep water.', ['commercial', 20]],
      14: ['Lagoon', 7000, 2, 'Mostly shallow water.', ['commercial', 25]],
      15: ['Volcano Isle', 34000, 3, 'Black rock and open ground. Bring a bridge.', ['industrial', 25]],
    }),
  },
  {
    id: 'desert', name: 'Golden Desert', difficulty: 'Normal', climate: 'desert', trees: 'cactus', rocks: 'mesa',
    blurb: 'Endless space, endless sun and a single oasis.',
    good: 'Solar Farms +50%, land costs less', bad: 'Water supply -25%, farms -20%, sandstorms',
    effects: { water: 0.75 },
    yields: { solar_farm: 1.5, small_farm: 0.8, dairy_farm: 0.8, large_farm: 0.8 },
    terrain: draw(
      'rrrrggggggggggrrrrrr',
      'rrrggggggggfgggrrrrr',
      'rrgggggggggggggggrrr',
      'rgggggggggggggggggrr',
      'gggggfgggggggggggggr',
      'ggggggggggggggggfggg',
      'ggggfggggggggggggggg',
      'ggggggggggggfggggggg',
      'gggggggggggggggggggg',
      'gfggggfggggggggggggg',
      'ggggggggggggggggrggg',
      'gggggggggggggggrrrgg',
      'gggggggggggggggrrggg',
      'ggggwwfggggggggggggg',
      'gggwwwwfgggfgggggggg',
      'gfwwwwwwfgggggggggfg',
      'ggfwwwwwfggggggggggg',
      'gggfwwwfgggrrggggggg',
      'ggggffggggrrrrgggggg',
      'ggfggggggrrrrrrggggg',
    ),
    zones: land('Caravan Town', {
      0: ['Red Cliffs', 60000, 3, 'Copper in every wall.', ['industrial', 25]],
      1: ['North Road', 3000, 1, 'The old trade route.', ['commercial', 15]],
      2: ['Sun Terrace', 6000, 2, 'Flat and bright from dawn to dusk.', ['commercial', 10]],
      3: ['Canyon Gate', 45000, 3, 'Towers of red stone.', ['industrial', 20]],
      4: ['West Dunes', 3500, 1, 'Nothing but room.'],
      7: ['East Dunes', 4500, 2, 'Wide ground for wide plans.', ['industrial', 10]],
      8: ['Camel Rest', 4500, 2, 'Hard, level ground.', ['commercial', 10]],
      11: ['Copper Hill', 7000, 2, 'A lone red hill with ore inside.', ['industrial', 20]],
      12: ['Oasis', 15000, 2, 'Palms, shade and the only lake.', ['agriculture', 40]],
      13: ['Oasis Gardens', 8000, 2, 'Green ground by the water.', ['agriculture', 30]],
      14: ['Mesa View', 9000, 2, 'Rocky, with a view worth paying for.', ['commercial', 15]],
      15: ['Salt Flats', 18000, 3, 'The flattest land on the map.', ['industrial', 15]],
    }),
  },
  {
    id: 'snow', name: 'Snowy Peaks', difficulty: 'Normal', climate: 'alpine', trees: 'fir', rocks: 'rock',
    blurb: 'A white bowl between high mountains, with snow on the roofs all year.',
    good: 'Shops +15%, brick and steel +20%', bad: 'Power use +25%, farms -15%',
    effects: { commerce: 1.15, powerUse: 1.25 },
    yields: { brick_factory: 1.2, steel_plant: 1.2, small_farm: 0.85, dairy_farm: 0.85, large_farm: 0.85 },
    terrain: draw(
      'rrrrrrrfffgggrrrrrrr',
      'rrrrrrffggggffrrrrrr',
      'rrrrrffgggggggfrrrrr',
      'rrrrffggfggggggffrrr',
      'rrrffgggggggggggfffr',
      'rrffgggggggggggggffr',
      'rrffgggggggggggggfff',
      'rfffggggggggggggggff',
      'rffggfggggggggggfggf',
      'ffgggggggggggggggggf',
      'ffgggggggggggggggggg',
      'fggggggggggggggggwgg',
      'ffgggggggggggggwwwww',
      'ffggfggggggggggwwwww',
      'rffgggggggggggfwwwww',
      'rrffgggggfggggggwwwf',
      'rrrffggggggggggggfff',
      'rrrrfffggggfggggffrr',
      'rrrrrfffgggggggffrrr',
      'rrrrrrffffgggffrrrrr',
    ),
    zones: land('Frost Haven', {
      0: ['Eagle Summit', 80000, 3, 'The highest rock of all.', ['industrial', 30]],
      1: ['Ski Run', 4500, 1, 'A gentle white slope.', ['commercial', 20]],
      2: ['North Pass', 7000, 2, 'The road over the mountains.', ['commercial', 15]],
      3: ['Iron Crown', 65000, 3, 'Ore under the ice.', ['industrial', 25]],
      4: ['Fir Slope', 5500, 2, 'Dense, quiet forest.', ['industrial', 15]],
      7: ['Wolf Wood', 6500, 2, 'Old trees and open clearings.', ['industrial', 10]],
      8: ['Sheltered Hollow', 4500, 1, 'Out of the wind.', ['agriculture', 25]],
      11: ['Frozen Lake', 7000, 2, 'Skating in front of every window.', ['commercial', 20]],
      12: ['Stone Shoulder', 20000, 3, 'Half forest, half cliff.', ['industrial', 20]],
      13: ['Hot Springs', 8500, 2, 'Warm ground all winter.', ['agriculture', 30]],
      14: ['South Gate', 10000, 2, 'Wide, level ground.', ['commercial', 10]],
      15: ['Lake Shore', 24000, 3, 'Deep water at the foot of the cliffs.', ['commercial', 20]],
    }),
  },
];

const byId = new Map<string, WorldMap>(MAPS.map((m) => [m.id, m]));
export const DEFAULT_MAP: MapId = 'valley';
export const hasMap = (id: unknown): id is MapId => typeof id === 'string' && byId.has(id);
export const mapDef = (id: MapId): WorldMap => byId.get(id) as WorldMap;
export const terrainOf = (map: MapId, x: number, y: number): Terrain => mapDef(map).terrain[tileIndex(x, y)] as Terrain;
export const zoneOf = (map: MapId, id: number): ZoneDef => mapDef(map).zones[id] as ZoneDef;
