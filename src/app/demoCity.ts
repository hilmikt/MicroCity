import { City } from '../sim/City.ts';
import { createState } from '../sim/state.ts';

type Plan = readonly [def: string, x: number, y: number, level: number, rot?: 0 | 1];

/** A showcase town that fills the screen behind the main menu. Never saved or simulated. */
const PLAN: readonly Plan[] = [
  ['skyscraper', 7, 5, 2], ['office_tower', 12, 5, 3, 1], ['premium_apartment', 5, 7, 2], ['hospital', 12, 8, 2], ['city_park', 7, 8, 3],
  ['general_store', 9, 7, 2], ['restaurant', 10, 7, 2, 1], ['apartment', 11, 7, 3], ['apartment', 9, 5, 2], ['apartment', 10, 5, 1, 1],
  ['school', 12, 12, 3], ['solar_farm', 5, 12, 3], ['small_farm', 5, 9, 3], ['stadium', 7, 12, 2], ['clinic', 12, 10, 2], ['restaurant', 13, 10, 3], ['apartment', 14, 10, 3], ['family_house', 14, 9, 2], ['family_house', 14, 8, 1, 1], ['apartment', 14, 6, 2], ['small_house', 14, 5, 2], ['general_store', 14, 12, 2], ['family_house', 14, 13, 3], ['small_house', 14, 14, 3],
 
  ['family_house', 10, 12, 1], ['family_house', 10, 13, 2, 1], ['small_house', 10, 14, 1], ['grocery_store', 9, 8, 2], ['small_park', 10, 8, 3],
];

export function createDemoCity(): City {
  const s = createState('', 5);
  s.stage = 4;
  s.zones = [5, 6, 9, 10, 4, 8, 13, 2, 14];
  s.treasury = 1e9;
  s.research = ['modular_building', 'highrise_engineering', 'renewable_energy', 'smart_grid'];
  s.population = 900;
  s.happiness = 80;
  s.tick = 16.9 * 20;
  (s.buildings[0] as { level: number }).level = 3;
  const city = new City(s);
  const road = (x0: number, y0: number, x1: number, y1: number): void => {
    const tiles: { x: number; y: number }[] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push({ x, y });
    city.buildRoads(tiles);
  };
  road(5, 11, 14, 11);
  road(11, 8, 11, 14);
  road(7, 7, 8, 7);
  road(11, 5, 11, 6);
  road(9, 6, 10, 6);
  for (const [def, x, y, level, rot = 0] of PLAN) {
    s.buildings.push({ id: s.nextId++, def, x, y, rot, level, status: 'active', left: 0, total: 0, invested: 0, pending: 0, off: false });
  }
  return new City(s);
}
