import type { CityState } from '../sim/state.ts';
import type { Metrics } from '../sim/metrics.ts';
import { mapDef, type MapId } from './maps.ts';
import type { BuildingDef, Category, ModifierKey } from './types.ts';

export interface ChallengeGoal {
  label: string;
  unit: 'count' | 'percent' | 'money';
  target: number;
  value: (s: CityState, m: Metrics) => number;
}

/** A short game with its own rules. It can be slow, but it cannot be lost. */
export interface ChallengeDef {
  id: string;
  name: string;
  icon: string;
  /** The story in one sentence. */
  blurb: string;
  map: MapId;
  /** What is different from a normal city, in plain words. */
  rules: readonly string[];
  goals: readonly ChallengeGoal[];
  /** Last day for three stars and for two stars. Any later day is worth one. */
  days: readonly [three: number, two: number];
  bans?: { categories?: readonly Category[]; buildings?: readonly string[] };
  /** Starting money, when it is not the usual amount for a challenge. */
  money?: number;
  /** Highest tax rate allowed. */
  maxTax?: number;
  /** Only the first four areas may be used. */
  noLand?: boolean;
}

const citizens = (target: number): ChallengeGoal => ({ label: 'Citizens', unit: 'count', target, value: (s) => s.population });
const profit = (target: number): ChallengeGoal => ({ label: 'Daily profit', unit: 'money', target, value: (_, m) => m.net });
const standing = (s: CityState, ...ids: string[]): number => s.buildings.filter((b) => b.status !== 'building' && ids.includes(b.def)).length;

/** More than a normal city gets, because there are no mission rewards and time is short. */
export const CHALLENGE_MONEY = 30_000;

export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: 'no_smoke', name: 'No Smoke', icon: 'clean', map: 'valley', days: [20, 30],
    blurb: 'The council wants clear skies from the first day to the last.',
    rules: ['No industry'], bans: { categories: ['industrial'] }, goals: [citizens(200), profit(700)],
  },
  {
    id: 'island_life', name: 'Island Life', icon: 'sand', map: 'island', days: [18, 28],
    blurb: 'A small island, a big dream and a bill for every plank.',
    rules: ['Set on Coral Island'], goals: [citizens(180), profit(900)],
  },
  {
    id: 'bread_basket', name: 'Bread Basket', icon: 'food', map: 'delta', days: [24, 36],
    blurb: 'The whole region is hungry, and your soil is the best there is.',
    rules: ['Set on River Delta'], goals: [{ label: 'Food per day', unit: 'count', target: 600, value: (_, m) => m.food.production }, citizens(200)],
  },
  {
    id: 'happy_days', name: 'Happy Days', icon: 'happy', map: 'valley', days: [15, 24],
    blurb: 'A small town where everybody smiles at everybody.',
    rules: ['Both goals at the same time'], goals: [{ label: 'Happiness', unit: 'percent', target: 85, value: (s) => s.happiness }, citizens(150)],
  },
  {
    id: 'shoestring', name: 'Shoestring Budget', icon: 'coin', map: 'valley', days: [24, 36], money: 9000,
    blurb: 'Somebody spent most of the money on the opening party.',
    rules: ['You start with $9,000 instead of $30,000'], goals: [citizens(120)],
  },
  {
    id: 'tax_holiday', name: 'Tax Holiday', icon: 'gift', map: 'desert', days: [23, 34], maxTax: 0.06,
    blurb: 'You promised low taxes to win the election. Now keep the promise.',
    rules: ['Taxes stay at 6% or less', 'Set in the Golden Desert'], goals: [citizens(200), profit(500)],
  },
  {
    id: 'cold_start', name: 'Cold Start', icon: 'snow', map: 'snow', days: [18, 28],
    blurb: 'Snow on the roofs and a warm light in every window.',
    rules: ['Set on the Snowy Peaks'], goals: [citizens(200), profit(600)],
  },
  {
    id: 'tight_fit', name: 'Tight Fit', icon: 'land', map: 'valley', days: [22, 33], noLand: true,
    blurb: 'Not one tile more. Make every corner count.',
    rules: ['No new land'], goals: [citizens(230), profit(700)],
  },
  {
    id: 'bridge_builder', name: 'Across the Water', icon: 'road', map: 'delta', days: [23, 34],
    blurb: 'Two banks, one city. People want to visit their neighbours.',
    rules: ['Set on River Delta'],
    goals: [{ label: 'Bridge tiles', unit: 'count', target: 12, value: (s) => { const { terrain } = mapDef(s.map); return s.roads.filter((t) => terrain[t] === 'water').length; } }, citizens(180)],
  },
  {
    id: 'first_monument', name: 'Remember the Founders', icon: 'star', map: 'desert', days: [18, 28],
    blurb: 'A town becomes a home when it has something to be proud of.',
    rules: ['Set in the Golden Desert'],
    goals: [{ label: 'Statue phases', unit: 'count', target: 3, value: (s) => { const b = s.buildings.find((o) => o.def === 'founders_statue'); return b ? b.level - Number(b.status === 'building') : 0; } }, citizens(180)],
  },
  {
    id: 'main_street', name: 'Main Street', icon: 'shop', map: 'valley', days: [20, 30],
    blurb: 'Window displays, striped awnings and a bell over every door.',
    rules: ['Only money from shops and offices counts'], goals: [{ label: 'Shop income per day', unit: 'money', target: 900, value: (_, m) => m.income.commercial }],
  },
  {
    id: 'catch_of_the_day', name: 'Catch of the Day', icon: 'water', map: 'island', days: [19, 29],
    blurb: 'Fish for breakfast, fish for lunch. Nobody is complaining yet.',
    rules: ['No farms, only Fishing Docks', 'Set on Coral Island'], bans: { buildings: ['small_farm', 'dairy_farm', 'large_farm'] }, goals: [citizens(200), profit(600)],
  },
  {
    id: 'good_business', name: 'Good Business', icon: 'chart', map: 'desert', days: [19, 29],
    blurb: 'The bank is watching. Show them numbers that make them smile.',
    rules: ['Set in the Golden Desert'], goals: [profit(1800)],
  },
  {
    id: 'garden_town', name: 'Garden Town', icon: 'park', map: 'valley', days: [24, 36],
    blurb: 'A bench under a tree for everyone who wants one.',
    rules: ['Small Parks and City Parks count'], goals: [{ label: 'Parks', unit: 'count', target: 10, value: (s) => standing(s, 'small_park', 'city_park') }, citizens(180)],
  },
  {
    id: 'cottage_country', name: 'Cottage Country', icon: 'home', map: 'valley', days: [22, 33],
    blurb: 'Front gardens, garden gnomes and no building taller than a tree.',
    rules: ['No apartments'], bans: { buildings: ['apartment', 'premium_apartment', 'skyscraper'] }, goals: [citizens(220), profit(600)],
  },
  {
    id: 'good_neighbours', name: 'Good Neighbours', icon: 'link', map: 'valley', days: [22, 34],
    blurb: 'The grocer by the farm, the park by the houses. It just works.',
    rules: ['The Missions panel lists every combo'], goals: [{ label: 'Combos found', unit: 'count', target: 3, value: (s) => s.combos.length }, citizens(120)],
  },
];

/** A small present that changes every day, so the same challenge plays differently next time. */
export interface TwistDef { id: string; text: string; icon: string; effects: Partial<Record<ModifierKey, number>> }
export const TWISTS: readonly TwistDef[] = [
  { id: 'moving_day', text: 'People move in 40% faster', icon: 'people', effects: { growth: 1.4 } },
  { id: 'quick_crews', text: 'Building is 30% faster', icon: 'build', effects: { buildSpeed: 1.3 } },
  { id: 'builders_sale', text: 'Building costs 8% less', icon: 'coin', effects: { buildCost: 0.92 } },
  { id: 'rich_harvest', text: 'Farms and docks grow 25% more', icon: 'food', effects: { food: 1.25 } },
  { id: 'market_week', text: 'Shops earn 20% more', icon: 'shop', effects: { commerce: 1.2 } },
  { id: 'good_mood', text: 'Everyone is in a good mood, +4 happiness', icon: 'happy', effects: { happiness: 4 } },
  { id: 'bright_ideas', text: 'Tech points come 50% faster', icon: 'flask', effects: { tech: 1.5 } },
];

const challenges = new Map(CHALLENGES.map((c) => [c.id, c]));
const twists = new Map(TWISTS.map((t) => [t.id, t]));
export const challengeDef = (id: string): ChallengeDef | undefined => challenges.get(id);
export const twistDef = (id: string): TwistDef | undefined => twists.get(id);

export const isBanned = (c: ChallengeDef, def: BuildingDef): boolean =>
  Boolean(c.bans?.categories?.includes(def.category) || c.bans?.buildings?.includes(def.id));
export const starsFor = (c: ChallengeDef, day: number): 1 | 2 | 3 => (day <= c.days[0] ? 3 : day <= c.days[1] ? 2 : 1);
