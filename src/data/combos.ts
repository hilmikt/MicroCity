import type { Stage } from './types.ts';

/**
 * Neighborhood combos: buildings that help each other when they stand close together.
 * The anchor and every partner that counts towards it earn the bonus.
 */
export interface ComboDef {
  id: string;
  name: string;
  icon: string;
  /** First stage in which every part can be built. */
  stage: Stage;
  /** What the player has to do. */
  recipe: string;
  anchor: readonly string[];
  needs: readonly { of: readonly string[]; count: number }[];
  /** Largest distance from the anchor. 1 = touching, 2 = across one road. */
  reach: number;
  /** Extra output, as a fraction. */
  bonus: number;
}

const HOMES = ['small_house', 'family_house', 'apartment', 'premium_apartment', 'skyscraper'] as const;
const SHOPS = ['grocery_store', 'general_store'] as const;
const PARKS = ['small_park', 'city_park'] as const;

export const COMBOS: readonly ComboDef[] = [
  { id: 'garden_lane', name: 'Garden Lane', icon: 'park', stage: 1, recipe: 'Four homes around a park.', anchor: PARKS, needs: [{ of: HOMES, count: 4 }], reach: 2, bonus: 0.1 },
  { id: 'farm_to_table', name: 'Farm to Table', icon: 'food', stage: 1, recipe: 'A grocery or general store near a farm.', anchor: SHOPS, needs: [{ of: ['small_farm', 'dairy_farm', 'large_farm'], count: 1 }], reach: 2, bonus: 0.1 },
  { id: 'fresh_catch', name: 'Fresh Catch', icon: 'water', stage: 1, recipe: 'A shop or restaurant near a Fishing Dock.', anchor: ['fishing_dock'], needs: [{ of: [...SHOPS, 'restaurant'], count: 1 }], reach: 3, bonus: 0.15 },
  { id: 'cozy_corner', name: 'Cozy Corner', icon: 'home', stage: 2, recipe: 'A grocery or general store near a School.', anchor: ['school'], needs: [{ of: SHOPS, count: 1 }], reach: 2, bonus: 0.12 },
  { id: 'food_street', name: 'Food Street', icon: 'shop', stage: 2, recipe: 'Three Restaurants close together.', anchor: ['restaurant'], needs: [{ of: ['restaurant'], count: 2 }], reach: 2, bonus: 0.2 },
  { id: 'cheese_board', name: 'Cheese Board', icon: 'food', stage: 2, recipe: 'A Restaurant near a Dairy Farm.', anchor: ['dairy_farm'], needs: [{ of: ['restaurant'], count: 1 }], reach: 2, bonus: 0.12 },
  { id: 'builders_yard', name: "Builders' Yard", icon: 'factory', stage: 2, recipe: 'A Sawmill near a Brick Factory.', anchor: ['sawmill'], needs: [{ of: ['brick_factory'], count: 1 }], reach: 2, bonus: 0.12 },
  { id: 'fashion_quarter', name: 'Fashion Quarter', icon: 'shop', stage: 2, recipe: 'A General Store or Shopping Mall near a Textile Factory.', anchor: ['textile_factory'], needs: [{ of: ['general_store', 'shopping_mall'], count: 1 }], reach: 2, bonus: 0.12 },
  { id: 'fresh_air', name: 'Fresh Air Ward', icon: 'health', stage: 2, recipe: 'A park near a Clinic or Hospital.', anchor: ['clinic', 'hospital'], needs: [{ of: PARKS, count: 1 }], reach: 2, bonus: 0.15 },
  { id: 'campus_life', name: 'Campus Life', icon: 'flask', stage: 3, recipe: 'A Restaurant and an Apartment near a University.', anchor: ['university'], needs: [{ of: ['restaurant'], count: 1 }, { of: ['apartment', 'premium_apartment'], count: 1 }], reach: 2, bonus: 0.15 },
  { id: 'grand_central', name: 'Grand Central', icon: 'road', stage: 3, recipe: 'A Shopping Mall near a Bus Depot.', anchor: ['bus_depot'], needs: [{ of: ['shopping_mall'], count: 1 }], reach: 2, bonus: 0.12 },
  { id: 'tech_valley', name: 'Tech Valley', icon: 'power', stage: 3, recipe: 'An Electronics Plant or Robotics Campus and an Office Tower near a University.', anchor: ['university'], needs: [{ of: ['electronics_plant', 'robotics_campus'], count: 1 }, { of: ['office_tower'], count: 1 }], reach: 3, bonus: 0.12 },
  { id: 'solar_valley', name: 'Solar Valley', icon: 'sun', stage: 3, recipe: 'Three Solar Farms close together.', anchor: ['solar_farm'], needs: [{ of: ['solar_farm'], count: 2 }], reach: 2, bonus: 0.12 },
  { id: 'downtown', name: 'Downtown', icon: 'city', stage: 3, recipe: 'Three towers close together: Office Towers or Skyscrapers.', anchor: ['office_tower', 'skyscraper'], needs: [{ of: ['office_tower', 'skyscraper'], count: 2 }], reach: 2, bonus: 0.1 },
  { id: 'match_night', name: 'Match Night', icon: 'trophy', stage: 4, recipe: 'Two Restaurants near a Stadium.', anchor: ['stadium'], needs: [{ of: ['restaurant'], count: 2 }], reach: 2, bonus: 0.15 },
  { id: 'jet_set', name: 'Jet Set', icon: 'star', stage: 4, recipe: 'A Shopping Mall and an Office Tower near an Airport.', anchor: ['airport'], needs: [{ of: ['shopping_mall'], count: 1 }, { of: ['office_tower'], count: 1 }], reach: 3, bonus: 0.12 },
];

/** A building never gains more than this from all its combos together. */
export const COMBO_CAP = 0.3;
/** Paid once, when a combo is found for the first time in a city. */
export const COMBO_REWARD: Record<Stage, number> = { 1: 300, 2: 1500, 3: 12_000, 4: 60_000 };
export const COMBO_TECH = 2;

const byId = new Map(COMBOS.map((c) => [c.id, c]));
export const comboDef = (id: string): ComboDef | undefined => byId.get(id);
