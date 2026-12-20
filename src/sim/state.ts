import { DEFAULT_MAP, type MapId } from '../data/maps.ts';
import { START_ROADS, START_ZONES, TOWN_HALL_POS, tileIndex } from '../data/world.ts';
import { TOWN_HALL } from '../data/buildings.ts';
import { FIRST_REQUEST_HOUR } from '../data/requests.ts';
import type { ModifierKey, Stage } from '../data/types.ts';

import type { Perks } from '../data/legacy.ts';

export const SAVE_VERSION = 4;

export const STARTING_TREASURY = 10_000;
export const TICKS_PER_HOUR = 20;
export const HOURS_PER_DAY = 24;
export const TICKS_PER_DAY = TICKS_PER_HOUR * HOURS_PER_DAY;
/** Games open at 08:00 on day 1. */
export const START_TICK = 8 * TICKS_PER_HOUR;

export const TAX_MIN = 0.05;
export const TAX_MAX = 0.2;

export type BuildingStatus = 'building' | 'active' | 'upgrading';

export interface Building {
  id: number;
  def: string;
  x: number;
  y: number;
  rot: 0 | 1;
  level: number;
  status: BuildingStatus;
  /** Work left and total work, in ticks at normal construction speed. */
  left: number;
  total: number;
  /** Everything paid for this building; the basis for refunds. */
  invested: number;
  /** Part of `invested` paid for the construction currently under way. */
  pending: number;
  /** Closed by the player: no output, no staff, reduced maintenance. */
  off: boolean;
}

export interface Modifier {
  source: string;
  key: ModifierKey;
  value: number;
  /** Hours left. */
  hours: number;
}

export const INCOME_KEYS = ['tax', 'commercial', 'industrial', 'agriculture', 'grants'] as const;
export const EXPENSE_KEYS = ['maintenance', 'roads', 'loan', 'events'] as const;
export type IncomeKey = (typeof INCOME_KEYS)[number];
export type ExpenseKey = (typeof EXPENSE_KEYS)[number];

export interface Ledger {
  income: Record<IncomeKey, number>;
  expenses: Record<ExpenseKey, number>;
  /** Construction, land and upgrades, net of refunds. Kept apart from running costs. */
  investment: number;
}

export interface DayRecord {
  day: number;
  treasury: number;
  population: number;
  happiness: number;
  income: number;
  expenses: number;
}

export interface Loan {
  remaining: number;
  daily: number;
}

/** A wish from a citizen that is open right now. */
export interface ActiveRequest {
  id: string;
  /** The home that asked. */
  building: number;
  hours: number;
  /** Where the lost animal is. Only for requests of the kind `find`. */
  x: number;
  y: number;
}

export type FinanceStatus = 'stable' | 'warning' | 'crisis';

export interface Stats {
  foodProduced: number;
  peakPopulation: number;
  happyHours: number;
  builtTotal: number;
  demolished: number;
  upgrades: number;
  roadsBuilt: number;
  eventsHandled: number;
  recoveries: number;
  earned: number;
  requestsDone: number;
}

export interface CityState {
  version: number;
  name: string;
  /** Where the city stands. Never changes. */
  map: MapId;
  tick: number;
  treasury: number;
  taxRate: number;
  population: number;
  /** Sub-citizen remainder of arrivals minus departures. */
  flow: number;
  happiness: number;
  food: number;
  foodPrice: number;
  goodsPrice: number;
  stage: Stage;
  /** Every goal is reached: the last stage, or the goals of a challenge. */
  finished: boolean;
  /** Medals for this city were paid out. */
  rewarded: boolean;
  /** Bonuses from earlier cities, fixed when the city is founded. */
  legacy: Perks;
  /** Set when this is a challenge and not the player's own city. */
  challenge: { id: string; date: string; twist: string } | null;
  buildings: Building[];
  nextId: number;
  roads: number[];
  cleared: number[];
  zones: number[];
  tech: number;
  research: string[];
  missionsDone: string[];
  missionsClaimed: string[];
  achievements: string[];
  modifiers: Modifier[];
  pendingEvent: string | null;
  lastEvent: string | null;
  nextEventHour: number;
  /** Combos found so far, in order. */
  combos: string[];
  request: ActiveRequest | null;
  lastRequest: string | null;
  nextRequestHour: number;
  weatherSeed: number;
  finance: { status: FinanceStatus; crisisDays: number; lastReliefDay: number };
  loan: Loan | null;
  today: Ledger;
  history: DayRecord[];
  stats: Stats;
  tutorial: number;
  rng: number;
}

export const emptyLedger = (): Ledger => ({
  income: { tax: 0, commercial: 0, industrial: 0, agriculture: 0, grants: 0 },
  expenses: { maintenance: 0, roads: 0, loan: 0, events: 0 },
  investment: 0,
});

export const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);
export const cents = (n: number): number => Math.round(n * 100) / 100;
export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export function createState(name: string, seed: number, map: MapId = DEFAULT_MAP): CityState {
  return {
    version: SAVE_VERSION,
    name,
    map,
    tick: START_TICK,
    treasury: STARTING_TREASURY,
    taxRate: 0.1,
    population: 0,
    flow: 0,
    happiness: 65,
    food: 60,
    foodPrice: 1.2,
    goodsPrice: 1,
    stage: 1,
    finished: false,
    rewarded: false,
    legacy: {},
    challenge: null,
    buildings: [{
      id: 1, def: TOWN_HALL, x: TOWN_HALL_POS.x, y: TOWN_HALL_POS.y, rot: 0, level: 1,
      status: 'active', left: 0, total: 0, invested: 0, pending: 0, off: false,
    }],
    nextId: 2,
    roads: START_ROADS.map(([x, y]) => tileIndex(x, y)),
    cleared: [],
    zones: [...START_ZONES],
    tech: 0,
    research: [],
    missionsDone: [],
    missionsClaimed: [],
    achievements: [],
    modifiers: [],
    pendingEvent: null,
    lastEvent: null,
    nextEventHour: 24 * 3,
    combos: [],
    request: null,
    lastRequest: null,
    nextRequestHour: FIRST_REQUEST_HOUR,
    weatherSeed: seed >>> 0,
    finance: { status: 'stable', crisisDays: 0, lastReliefDay: -99 },
    loan: null,
    today: emptyLedger(),
    history: [],
    stats: {
      foodProduced: 0, peakPopulation: 0, happyHours: 0, builtTotal: 0, demolished: 0,
      upgrades: 0, roadsBuilt: 0, eventsHandled: 0, recoveries: 0, earned: 0, requestsDone: 0,
    },
    tutorial: 0,
    rng: seed >>> 0,
  };
}

/** Mulberry32. The state lives in the save so a reloaded city replays the same way. */
export function nextRandom(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
