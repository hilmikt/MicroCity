import type { BuildingDef, Category, Stage } from './types.ts';

type Optional = 'sprite' | 'powerUse' | 'waterUse' | 'needsRoad' | 'jobs';
type DefInput = Omit<BuildingDef, Optional> & Partial<Pick<BuildingDef, Optional>>;

const def = (d: DefInput): BuildingDef => ({
  sprite: d.id, powerUse: 0, waterUse: 0, needsRoad: true, jobs: 0, ...d,
});

export const TOWN_HALL = 'town_hall';

export const BUILDINGS: readonly BuildingDef[] = [
  def({
    id: TOWN_HALL, name: 'Town Hall', category: 'public', size: [2, 2], stage: 1, unique: true, needsRoad: false,
    cost: 0, buildHours: 0, maintenance: 20, jobs: 3, tech: 1.5, power: 25,
    description: 'The heart of the city. Every road network must lead here.',
  }),

  // Residential
  def({
    id: 'small_house', name: 'Small House', category: 'residential', size: [1, 1], stage: 1,
    cost: 600, buildHours: 2, maintenance: 3, residents: 6, wealth: 1, powerUse: 1,
    description: 'A cosy starter cottage. Cheap and quick to build.',
  }),
  def({
    id: 'family_house', name: 'Family House', category: 'residential', size: [1, 1], stage: 1,
    cost: 1800, buildHours: 4, maintenance: 8, residents: 14, wealth: 1.05, powerUse: 2,
    description: 'Two storeys and a garden. More people per tile.',
  }),
  def({
    id: 'apartment', name: 'Apartment', category: 'residential', size: [1, 1], stage: 2,
    cost: 5500, buildHours: 9, maintenance: 45, residents: 60, wealth: 1.05, powerUse: 8,
    description: 'Compact flats for a growing town.',
  }),
  def({
    id: 'premium_apartment', name: 'Premium Apartment', category: 'residential', size: [2, 2], stage: 2,
    research: 'modular_building', cost: 36000, buildHours: 16, maintenance: 320, residents: 280, wealth: 1.3, powerUse: 34,
    description: 'Balconies, a lobby and well-paid tenants.',
  }),
  def({
    id: 'skyscraper', name: 'Skyscraper', category: 'residential', size: [2, 2], stage: 4,
    research: 'highrise_engineering', cost: 320000, buildHours: 36, maintenance: 2800, residents: 1500, wealth: 1.4, powerUse: 170,
    description: 'A landmark tower that houses a whole district.',
  }),

  // Agriculture
  def({
    id: 'small_farm', name: 'Small Farm', category: 'agriculture', size: [2, 2], stage: 1,
    cost: 1400, buildHours: 3, maintenance: 12, jobs: 5, waterUse: 6, food: 45,
    description: 'Rows of vegetables and a little barn.',
  }),
  def({
    id: 'fishing_dock', name: 'Fishing Dock', category: 'agriculture', size: [1, 1], stage: 1, needsShore: true,
    cost: 1900, buildHours: 5, maintenance: 22, jobs: 6, food: 60,
    terrainBonus: { terrain: 'water', radius: 2, perTile: 0.04, max: 0.4 },
    description: 'Feeds the city from the lake. Must touch water.',
  }),
  def({
    id: 'dairy_farm', name: 'Dairy Farm', category: 'agriculture', size: [2, 2], stage: 2,
    cost: 9000, buildHours: 8, maintenance: 110, jobs: 16, waterUse: 40, powerUse: 5, food: 320,
    description: 'Grazing cows and a big red barn.',
  }),
  def({
    id: 'large_farm', name: 'Large Farm', category: 'agriculture', size: [3, 3], stage: 2,
    cost: 22000, buildHours: 12, maintenance: 300, jobs: 34, waterUse: 110, powerUse: 10, food: 1000,
    description: 'Wide fields, silos and serious harvests.',
  }),

  // Commercial
  def({
    id: 'grocery_store', name: 'Grocery Store', category: 'commercial', size: [1, 1], stage: 1,
    cost: 1800, buildHours: 4, maintenance: 25, jobs: 6, powerUse: 2, customers: 60, spend: 3,
    description: 'Fresh produce and the first steady income.',
  }),
  def({
    id: 'general_store', name: 'General Store', category: 'commercial', size: [1, 1], stage: 1,
    cost: 3200, buildHours: 5, maintenance: 45, jobs: 10, powerUse: 3, customers: 105, spend: 3.2,
    description: 'Sells a bit of everything to more customers.',
  }),
  def({
    id: 'restaurant', name: 'Restaurant', category: 'commercial', size: [1, 1], stage: 2,
    cost: 6500, buildHours: 7, maintenance: 110, jobs: 18, powerUse: 6, waterUse: 8, customers: 210, spend: 4, appeal: 0.03,
    description: 'Diners spend more here than in shops.',
  }),
  def({
    id: 'shopping_mall', name: 'Shopping Mall', category: 'commercial', size: [3, 3], stage: 3,
    cost: 160000, buildHours: 24, maintenance: 2000, jobs: 190, powerUse: 90, waterUse: 60, customers: 3200, spend: 4.2,
    description: 'A glass-roofed destination for thousands of shoppers.',
  }),

  def({
    id: 'office_tower', name: 'Office Tower', category: 'commercial', size: [2, 2], stage: 3,
    cost: 190000, buildHours: 24, maintenance: 2600, jobs: 420, powerUse: 80, waterUse: 30, industry: 11000,
    description: 'Hundreds of desk jobs and no smoke at all.',
  }),

  // Industrial
  def({
    id: 'sawmill', name: 'Sawmill', category: 'industrial', size: [2, 2], stage: 2,
    cost: 10000, buildHours: 8, maintenance: 170, jobs: 26, powerUse: 18, industry: 950, pollution: 2,
    terrainBonus: { terrain: 'forest', radius: 2, perTile: 0.05, max: 0.4 },
    description: 'Turns timber into planks. Works best beside forest.',
  }),
  def({
    id: 'brick_factory', name: 'Brick Factory', category: 'industrial', size: [2, 2], stage: 2,
    cost: 19000, buildHours: 10, maintenance: 340, jobs: 44, powerUse: 30, industry: 1900, pollution: 3,
    terrainBonus: { terrain: 'rock', radius: 2, perTile: 0.05, max: 0.4 },
    description: 'Fires clay into bricks. Works best beside rocky ground.',
  }),
  def({
    id: 'textile_factory', name: 'Textile Factory', category: 'industrial', size: [2, 2], stage: 2,
    research: 'lean_manufacturing', cost: 38000, buildHours: 12, maintenance: 620, jobs: 78, powerUse: 42, waterUse: 50, industry: 3500, pollution: 2,
    description: 'Looms by the hundred and plenty of jobs.',
  }),
  def({
    id: 'steel_plant', name: 'Steel Plant', category: 'industrial', size: [3, 3], stage: 3,
    cost: 200000, buildHours: 24, maintenance: 3600, jobs: 240, powerUse: 190, waterUse: 120, industry: 15500, pollution: 6,
    terrainBonus: { terrain: 'rock', radius: 2, perTile: 0.03, max: 0.35 },
    description: 'Heavy industry: huge output, heavy smoke.',
  }),
  def({
    id: 'electronics_plant', name: 'Electronics Plant', category: 'industrial', size: [2, 2], stage: 3,
    research: 'automation', cost: 240000, buildHours: 26, maintenance: 4200, jobs: 260, powerUse: 150, waterUse: 60, industry: 19000, pollution: 1,
    description: 'Clean rooms and high-value exports.',
  }),
  def({
    id: 'robotics_campus', name: 'Robotics Campus', category: 'industrial', size: [3, 3], stage: 4,
    research: 'automation', cost: 900000, buildHours: 40, maintenance: 13500, jobs: 800, powerUse: 420, waterUse: 150, industry: 70000, pollution: 1,
    description: 'The most advanced industry a metropolis can host.',
  }),

  // Public services
  def({
    id: 'water_well', name: 'Water Well', category: 'public', size: [1, 1], stage: 1,
    cost: 700, buildHours: 2, maintenance: 8, jobs: 1, water: 70,
    description: 'Clean water for a small neighborhood.',
  }),
  def({
    id: 'water_plant', name: 'Water Plant', category: 'public', size: [2, 2], stage: 2,
    cost: 9000, buildHours: 10, maintenance: 150, jobs: 12, powerUse: 22, water: 2000,
    description: 'Pumps and filters water for thousands.',
  }),
  def({
    id: 'power_station', name: 'Power Station', category: 'public', size: [2, 2], stage: 2,
    cost: 6000, buildHours: 10, maintenance: 85, jobs: 9, waterUse: 20, power: 260, pollution: 3,
    description: 'Dependable electricity, with smoke to match.',
  }),
  def({
    id: 'solar_farm', name: 'Solar Farm', category: 'public', size: [2, 2], stage: 3,
    research: 'renewable_energy', cost: 60000, buildHours: 14, maintenance: 420, jobs: 10, power: 950,
    description: 'Quiet, clean power with a small crew.',
  }),
  def({
    id: 'school', name: 'School', category: 'public', size: [2, 2], stage: 2,
    cost: 6000, buildHours: 9, maintenance: 75, jobs: 12, powerUse: 8, waterUse: 10, education: 700, tech: 4, appeal: 0.05,
    description: 'Educated citizens earn more and advance research.',
  }),
  def({
    id: 'clinic', name: 'Clinic', category: 'public', size: [1, 1], stage: 2,
    cost: 4000, buildHours: 7, maintenance: 60, jobs: 8, powerUse: 6, waterUse: 8, health: 650, appeal: 0.04,
    description: 'Everyday healthcare for the neighborhood.',
  }),
  def({
    id: 'sanitation_depot', name: 'Sanitation Depot', category: 'public', size: [1, 1], stage: 2,
    cost: 3200, buildHours: 6, maintenance: 45, jobs: 8, powerUse: 4, sanitation: 850,
    description: 'Keeps the streets clean and the bins empty.',
  }),
  def({
    id: 'university', name: 'University', category: 'public', size: [3, 3], stage: 3,
    cost: 180000, buildHours: 26, maintenance: 2900, jobs: 180, powerUse: 60, waterUse: 40, education: 12000, tech: 18, appeal: 0.06,
    description: 'A seat of learning that accelerates research.',
  }),
  def({
    id: 'hospital', name: 'Hospital', category: 'public', size: [2, 2], stage: 3,
    cost: 140000, buildHours: 22, maintenance: 2300, jobs: 150, powerUse: 60, waterUse: 60, health: 10000, appeal: 0.04,
    description: 'Full medical care for a large city.',
  }),
  def({
    id: 'bus_depot', name: 'Bus Depot', category: 'public', size: [2, 2], stage: 3,
    cost: 80000, buildHours: 14, maintenance: 1100, jobs: 60, powerUse: 24, transit: 0.08,
    description: 'Public transport. Shops reach more customers city-wide.',
  }),
  def({
    id: 'airport', name: 'Airport', category: 'public', size: [4, 4], stage: 4,
    cost: 1500000, buildHours: 48, maintenance: 21000, jobs: 700, powerUse: 300, waterUse: 120, tourism: 6000, exportDemand: 45000, pollution: 4,
    description: 'Opens the city to tourists and world markets.',
  }),

  // Recreation
  def({
    id: 'small_park', name: 'Small Park', category: 'recreation', size: [1, 1], stage: 1, needsRoad: false,
    cost: 700, buildHours: 2, maintenance: 8, recreation: 90, appeal: 0.08,
    description: 'Trees, a bench and happier neighbors.',
  }),
  def({
    id: 'city_park', name: 'City Park', category: 'recreation', size: [2, 2], stage: 2, needsRoad: false,
    cost: 6500, buildHours: 8, maintenance: 60, jobs: 4, recreation: 1100, appeal: 0.16,
    description: 'A pond, paths and a fountain for everyone.',
  }),
  def({
    id: 'stadium', name: 'Stadium', category: 'recreation', size: [3, 3], stage: 4,
    cost: 650000, buildHours: 36, maintenance: 8500, jobs: 260, powerUse: 200, waterUse: 80, recreation: 22000, tourism: 1500, appeal: 0.08,
    description: 'Match days bring the whole metropolis together.',
  }),

  // Landmarks
  def({
    id: 'founders_statue', name: "Founders' Statue", category: 'landmark', size: [1, 1], stage: 1, needsRoad: false,
    cost: 1500, buildHours: 8, maintenance: 5, recreation: 60, appeal: 0.1,
    landmark: { phases: ['Plinth', 'Pedestal', 'Statue'], boost: { happiness: 2 }, reward: '+2 happiness' },
    description: 'The first mayor, in bronze. Someone will put a scarf on it.',
  }),
  def({
    id: 'clock_tower', name: 'Clock Tower', category: 'landmark', size: [1, 1], stage: 2, needsRoad: false,
    cost: 9000, buildHours: 14, maintenance: 40, jobs: 2, powerUse: 3, tourism: 30, appeal: 0.06,
    landmark: { phases: ['Base', 'Tower', 'Clock and bell'], boost: { buildSpeed: 1.2 }, reward: 'Building is 20% faster' },
    description: 'Everyone is on time now, builders most of all.',
  }),
  def({
    id: 'lighthouse', name: 'Lighthouse', category: 'landmark', size: [1, 1], stage: 2, needsRoad: false, needsShore: true,
    cost: 12000, buildHours: 14, maintenance: 55, jobs: 3, powerUse: 5, tourism: 50,
    landmark: { phases: ['Rock base', 'Tower', 'Lamp room'], boost: { commerce: 1.06 }, reward: 'Shops earn 6% more' },
    description: 'Guides ships and shoppers in. Must touch water.',
  }),
  def({
    id: 'glass_garden', name: 'Glass Garden', category: 'landmark', size: [2, 2], stage: 3,
    cost: 110000, buildHours: 24, maintenance: 900, jobs: 30, powerUse: 30, waterUse: 40, recreation: 3000, tourism: 400, appeal: 0.12,
    landmark: { phases: ['Foundations', 'Steel ribs', 'Glass and palms'], boost: { food: 1.1, happiness: 2 }, reward: 'Farms +10%, +2 happiness' },
    description: 'A jungle under a glass dome, warm in any weather.',
  }),
  def({
    id: 'sky_wheel', name: 'Sky Wheel', category: 'landmark', size: [3, 3], stage: 3,
    cost: 220000, buildHours: 30, maintenance: 1800, jobs: 60, powerUse: 60, recreation: 4000, tourism: 1200, appeal: 0.08,
    landmark: { phases: ['Foundations', 'Towers', 'The wheel'], boost: { commerce: 1.08 }, reward: 'Shops earn 8% more' },
    description: 'A giant wheel that lights up the night.',
  }),
  def({
    id: 'space_center', name: 'Space Center', category: 'landmark', size: [4, 4], stage: 4,
    cost: 1400000, buildHours: 48, maintenance: 15000, jobs: 500, powerUse: 300, waterUse: 80, tourism: 3000, exportDemand: 20000,
    landmark: { phases: ['Launch pad', 'Assembly hall', 'The rocket'], boost: { industry: 1.1, tech: 1.5 }, reward: 'Industry +10%, tech points +50%' },
    description: 'From a single road to the stars. Launches every other day.',
  }),
];

export const LANDMARKS: readonly BuildingDef[] = BUILDINGS.filter((b) => b.landmark);

/** The picture that represents a building in lists: landmarks show what they will become. */
export const portrait = (def: BuildingDef): string => `${def.sprite}_${def.landmark ? 3 : 1}_0`;

const byId = new Map(BUILDINGS.map((b) => [b.id, b]));

export function buildingDef(id: string): BuildingDef {
  const d = byId.get(id);
  if (!d) throw new Error(`Unknown building "${id}"`);
  return d;
}
export const hasBuildingDef = (id: string): boolean => byId.has(id);

export const CATEGORIES: readonly { id: Category; name: string; icon: string }[] = [
  { id: 'residential', name: 'Homes', icon: 'home' },
  { id: 'agriculture', name: 'Farms', icon: 'food' },
  { id: 'commercial', name: 'Shops', icon: 'shop' },
  { id: 'industrial', name: 'Industry', icon: 'factory' },
  { id: 'public', name: 'Services', icon: 'health' },
  { id: 'recreation', name: 'Parks', icon: 'park' },
  { id: 'landmark', name: 'Landmarks', icon: 'star' },
];

export const MAX_LEVEL = 3;
export const ROAD_COST = 40;
export const ROAD_MAINTENANCE = 1;
/** A road on water. */
export const BRIDGE_COST = 260;
export const BRIDGE_MAINTENANCE = 5;

/** Index = level - 1. */
export const LEVELS = {
  output: [1, 1.6, 2.4],
  maintenance: [1, 1.45, 2],
  jobs: [1, 1.3, 1.7],
  use: [1, 1.5, 2.1],
  /** Cost of reaching this level, relative to the base cost. */
  cost: [1, 0.75, 1.2],
  /** Stage needed for this level. */
  stage: [1, 2, 3],
} as const;

/** Price of reaching a level, relative to the base price. Every phase of a landmark costs the same. */
export const levelCost = (def: BuildingDef, level: number): number => (def.landmark ? 1 : LEVELS.cost[level - 1] ?? 0);
/** Earliest stage for a level of a building. */
export const levelStage = (def: BuildingDef, level: number): Stage =>
  (def.landmark ? def.stage : Math.max(def.stage, LEVELS.stage[level - 1] ?? 1)) as Stage;
