import { LANDMARKS } from './buildings.ts';
import { COMBOS } from './combos.ts';
import { mapDef } from './maps.ts';
import type { Stage } from './types.ts';
import { TICKS_PER_DAY, type CityState } from '../sim/state.ts';
import type { Metrics } from '../sim/metrics.ts';

export interface GoalView {
  state: CityState;
  metrics: Metrics;
  /** Finished buildings with any of these ids. */
  count: (...ids: string[]) => number;
}

export interface MissionDef {
  id: string;
  name: string;
  description: string;
  stage: Stage;
  reward: { money: number; tech: number };
  target: number;
  progress: (v: GoalView) => number;
}

const mission = (
  id: string, name: string, description: string, stage: Stage, target: number,
  money: number, tech: number, progress: MissionDef['progress'],
): MissionDef => ({ id, name, description, stage, target, reward: { money, tech }, progress });

/** Finished landmarks in the city. */
const sights = (v: GoalView): number => v.state.buildings.filter((b) => b.level === 3 && LANDMARKS.some((d) => d.id === b.def)).length;
const bridges = ({ state }: GoalView): number => { const { terrain } = mapDef(state.map); return state.roads.filter((t) => terrain[t] === 'water').length; };

export const MISSIONS: readonly MissionDef[] = [
  mission('first_homes', 'First Homes', 'Finish three houses beside a road.', 1, 3, 500, 1, (v) => v.count('small_house', 'family_house')),
  mission('fresh_water', 'Fresh Water', 'Build a Water Well.', 1, 1, 300, 1, (v) => v.count('water_well')),
  mission('green_thumbs', 'Green Thumbs', 'Build a Small Farm or a Fishing Dock.', 1, 1, 400, 1, (v) => v.count('small_farm', 'fishing_dock', 'dairy_farm', 'large_farm')),
  mission('first_neighbors', 'First Neighbors', 'Reach 20 citizens.', 1, 20, 500, 1, (v) => v.state.population),
  mission('open_for_business', 'Open for Business', 'Build a Grocery Store.', 1, 1, 500, 1, (v) => v.count('grocery_store')),
  mission('stocked_up', 'Stocked Up', 'Produce 50 food in total.', 1, 50, 400, 1, (v) => v.state.stats.foodProduced),
  mission('in_the_black', 'In the Black', 'Earn at least $150 a day after expenses.', 1, 150, 800, 2, (v) => Math.max(0, v.metrics.net)),
  mission('breathing_space', 'Breathing Space', 'Build two parks.', 1, 2, 600, 2, (v) => v.count('small_park', 'city_park')),
  mission('new_horizons', 'New Horizons', 'Unlock a new area of land.', 1, 1, 1500, 2, (v) => v.state.zones.length - 4),
  mission('good_neighbor', 'Good Neighbor', 'Grant a request from a citizen.', 1, 1, 600, 2, (v) => v.state.stats.requestsDone),
  mission('better_together', 'Better Together', 'Find a neighborhood combo. The Combos tab shows how.', 1, 1, 800, 2, (v) => v.state.combos.length),
  mission('bright_idea', 'Bright Idea', 'Complete your first research.', 1, 1, 800, 2, (v) => v.state.research.length),

  mission('lights_on', 'Lights On', 'Build a Power Station.', 2, 1, 3000, 3, (v) => v.count('power_station')),
  mission('hundred', 'A Hundred Strong', 'Reach 100 citizens.', 2, 100, 2000, 3, (v) => v.state.population),
  mission('working_town', 'Working Town', 'Run two factories.', 2, 2, 5000, 4, (v) => v.count('sawmill', 'brick_factory', 'textile_factory')),
  mission('school_days', 'School Days', 'Build a School and a Clinic.', 2, 2, 5000, 4, (v) => Math.min(1, v.count('school')) + Math.min(1, v.count('clinic'))),
  mission('happy_town', 'Happy Town', 'Keep happiness above 75% for one full day.', 2, 24, 6000, 5, (v) => v.state.stats.happyHours),
  mission('moving_up', 'Moving Up', 'Upgrade five buildings.', 2, 5, 6000, 5, (v) => v.state.stats.upgrades),
  mission('postcard', 'Worth a Postcard', 'Finish a landmark. Each one takes three phases.', 2, 1, 7000, 5, sights),
  mission('half_thousand', 'Five Hundred', 'Reach 500 citizens.', 2, 500, 10000, 6, (v) => v.state.population),

  mission('big_city_care', 'Big City Care', 'Build a Hospital.', 3, 1, 25000, 12, (v) => v.count('hospital')),
  mission('higher_learning', 'Higher Learning', 'Build a University.', 3, 1, 25000, 12, (v) => v.count('university')),
  mission('mass_transit', 'Mass Transit', 'Build two Bus Depots.', 3, 2, 25000, 12, (v) => v.count('bus_depot')),
  mission('profit_machine', 'Profit Machine', 'Earn at least $20,000 a day after expenses.', 3, 20000, 40000, 15, (v) => Math.max(0, v.metrics.net)),
  mission('grand_tour', 'Grand Tour', 'Finish four landmarks.', 3, 4, 120000, 20, sights),
  mission('five_thousand', 'Five Thousand', 'Reach 5,000 citizens.', 3, 5000, 80000, 20, (v) => v.state.population),

  mission('skyline', 'Skyline', 'Build three Skyscrapers.', 4, 3, 200000, 30, (v) => v.count('skyscraper')),
  mission('take_off', 'Take Off', 'Build an Airport.', 4, 1, 250000, 30, (v) => v.count('airport')),
  mission('match_day', 'Match Day', 'Build a Stadium.', 4, 1, 150000, 30, (v) => v.count('stadium')),
  mission('metropolis', 'True Metropolis', 'Reach 25,000 citizens.', 4, 25000, 1000000, 50, (v) => v.state.population),
];

export const missionDef = (id: string): MissionDef | undefined => MISSIONS.find((m) => m.id === id);

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  earned: (v: GoalView) => boolean;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'founder', name: 'Founder', description: 'Finish your first building.', earned: (v) => v.state.stats.builtTotal >= 1 },
  { id: 'paver', name: 'Paver', description: 'Lay 40 road tiles.', earned: (v) => v.state.stats.roadsBuilt >= 40 },
  { id: 'landlord', name: 'Landlord', description: 'Own ten homes at once.', earned: (v) => v.count('small_house', 'family_house', 'apartment', 'premium_apartment', 'skyscraper') >= 10 },
  { id: 'saver', name: 'Saver', description: 'Hold $50,000 in the treasury.', earned: (v) => v.state.treasury >= 50_000 },
  { id: 'millionaire', name: 'Millionaire', description: 'Hold $1,000,000 in the treasury.', earned: (v) => v.state.treasury >= 1_000_000 },
  { id: 'scholar', name: 'Scholar', description: 'Complete eight research projects.', earned: (v) => v.state.research.length >= 8 },
  { id: 'visionary', name: 'Visionary', description: 'Complete every research project.', earned: (v) => v.state.research.length >= 16 },
  { id: 'surveyor', name: 'Surveyor', description: 'Unlock every area of land.', earned: (v) => v.state.zones.length >= 16 },
  { id: 'utopia', name: 'Utopia', description: 'Reach 90% happiness with 200 citizens.', earned: (v) => v.state.happiness >= 90 && v.state.population >= 200 },
  { id: 'comeback', name: 'Comeback', description: 'Recover from a financial crisis.', earned: (v) => v.state.stats.recoveries >= 1 },
  { id: 'steady_hands', name: 'Steady Hands', description: 'Handle ten events.', earned: (v) => v.state.stats.eventsHandled >= 10 },
  { id: 'matchmaker', name: 'Matchmaker', description: 'Find five neighborhood combos.', earned: (v) => v.state.combos.length >= 5 },
  { id: 'city_planner', name: 'City Planner', description: 'Find every neighborhood combo.', earned: (v) => v.state.combos.length >= COMBOS.length },
  { id: 'kind_heart', name: 'Kind Heart', description: 'Grant ten requests from citizens.', earned: (v) => v.state.stats.requestsDone >= 10 },
  { id: 'four_seasons', name: 'Four Seasons', description: 'Govern for a whole year of 40 days.', earned: (v) => v.state.tick >= 40 * TICKS_PER_DAY },
  { id: 'bridge_builder', name: 'Bridge Builder', description: 'Have ten tiles of bridge.', earned: (v) => bridges(v) >= 10 },
  { id: 'wonders', name: 'Six Wonders', description: 'Finish every landmark in one city.', earned: (v) => sights(v) >= LANDMARKS.length },
  { id: 'top_floor', name: 'Top Floor', description: 'Raise a Skyscraper to level 3.', earned: (v) => v.state.buildings.some((b) => b.def === 'skyscraper' && b.level === 3) },
];
