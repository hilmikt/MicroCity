import { BRIDGE_MAINTENANCE, LEVELS, ROAD_MAINTENANCE, buildingDef } from '../data/buildings.ts';
import { twistDef } from '../data/challenges.ts';
import { perkEffect } from '../data/legacy.ts';
import { mapDef } from '../data/maps.ts';
import { researchDef } from '../data/research.ts';
import { WEATHER } from '../data/weather.ts';
import type { BuildingDef, Category, ModifierKey } from '../data/types.ts';
import type { Grid } from './grid.ts';
import { HOURS_PER_DAY, clamp, type Building, type CityState } from './state.ts';
import { weatherNow } from './weather.ts';

/**
 * The aggregate economic model. Pure: it reads the state and layout and returns
 * the current daily rates. City applies 1/24 of them every in-game hour.
 */

const INCOME_PER_CITIZEN = 100;
const WORKFORCE_SHARE = 0.5;
const FOOD_PER_CITIZEN = 0.5;
const WATER_PER_CITIZEN = 1;
/** Citizens who manage without public services while the settlement is tiny. */
const SELF_RELIANT = { health: 90, recreation: 50, sanitation: 90, water: 6 } as const;
const CLOSED_MAINTENANCE = 0.3;

export const HAPPINESS_WEIGHTS = {
  food: 0.2, water: 0.15, electricity: 0.13, healthcare: 0.12,
  employment: 0.16, recreation: 0.12, sanitation: 0.12,
} as const;
export type HappinessKey = keyof typeof HAPPINESS_WEIGHTS;

/** Utilities are staffed first; everyone else shares the remaining workers evenly. */
const isEssential = (d: BuildingDef): boolean => Boolean(d.water || d.power) || d.unique === true;

export interface BuildingReport {
  operating: boolean;
  connected: boolean;
  staffing: number;
  efficiency: number;
  landBonus: number;
  /** Multiplier from neighborhood combos. 1 = none. */
  comboBonus: number;
  residents: number;
  jobs: number;
  maintenance: number;
  /** Daily money earned, when the building earns directly. */
  revenue: number;
  /** Main physical output per day (food, water, power, ...). */
  output: number;
  powerUse: number;
  waterUse: number;
}

export interface Metrics {
  reports: Map<number, BuildingReport>;
  housing: number;
  workforce: number;
  jobs: number;
  employed: number;
  employment: number;
  food: { production: number; consumption: number; storage: number; coverage: number };
  water: { supply: number; demand: number; coverage: number };
  power: { supply: number; demand: number; coverage: number };
  customers: { capacity: number; demand: number };
  goods: { supply: number; demand: number };
  services: { health: number; education: number; recreation: number; sanitation: number };
  happiness: Record<HappinessKey, number>;
  happinessTarget: number;
  happinessAdjust: { tax: number; pollution: number; finance: number; transit: number; other: number };
  income: { tax: number; commercial: number; industrial: number; agriculture: number };
  expenses: { maintenance: number; roads: number; loan: number };
  net: number;
  techPerDay: number;
}

/** Everything that changes a rate for the whole city: research, events, weather, the map, landmarks, legacy and the twist of the day. */
export function modifier(state: CityState, grid: Grid, key: ModifierKey): number {
  const additive = key === 'happiness';
  let v = additive ? 0 : 1;
  const apply = (e: number | undefined): void => { if (e !== undefined) v = additive ? v + e : v * e; };
  for (const id of state.research) apply(researchDef(id).effects[key]);
  for (const m of state.modifiers) if (m.key === key) apply(m.value);
  apply(WEATHER[weatherNow(state)].effects[key]);
  apply(mapDef(state.map).effects[key]);
  apply(grid.boosts.get(key));
  apply(perkEffect(state.legacy, key));
  if (state.challenge) apply(twistDef(state.challenge.twist)?.effects[key]);
  return v;
}

const at = (table: readonly number[], level: number): number => table[level - 1] as number;

export const maintenanceOf = (b: Building, def: BuildingDef): number =>
  b.status === 'building' ? 0 : def.maintenance * at(LEVELS.maintenance, b.level) * (b.off ? CLOSED_MAINTENANCE : 1);

const ratio = (supply: number, demand: number): number => (demand <= 0 ? 1 : clamp(supply / demand, 0, 1));

export function computeMetrics(state: CityState, grid: Grid): Metrics {
  const m = (k: ModifierKey): number => modifier(state, grid, k);
  const pop = state.population;
  const reports = new Map<number, BuildingReport>();

  type Row = { b: Building; def: BuildingDef; r: BuildingReport; out: number };
  const live: Row[] = [];
  let maintenance = 0;
  const maintMult = m('maintenance');
  const jobMult = m('jobs');
  const powerMult = m('powerUse');

  for (const b of state.buildings) {
    const def = buildingDef(b.def);
    const connected = grid.connected.get(b.id) ?? false;
    const operating = b.status !== 'building' && !b.off && connected;
    const upkeep = maintenanceOf(b, def) * maintMult;
    maintenance += upkeep;
    const r: BuildingReport = {
      operating, connected, staffing: 0, efficiency: 0,
      landBonus: grid.outputBonus.get(b.id) ?? 1,
      comboBonus: grid.comboBonus.get(b.id) ?? 1,
      residents: 0, jobs: 0, maintenance: upkeep, revenue: 0, output: 0, powerUse: 0, waterUse: 0,
    };
    reports.set(b.id, r);
    if (!operating) continue;
    r.jobs = Math.ceil(def.jobs * at(LEVELS.jobs, b.level) * jobMult);
    // A settlement runs on lanterns; the grid arrives with the Town stage.
    r.powerUse = state.stage >= 2 ? def.powerUse * at(LEVELS.use, b.level) * powerMult : 0;
    r.waterUse = def.waterUse * at(LEVELS.use, b.level);
    live.push({ b, def, r, out: at(LEVELS.output, b.level) });
  }

  const workforce = Math.floor(pop * WORKFORCE_SHARE);
  let free = workforce;
  let jobs = 0;
  for (const essential of [true, false]) {
    const group = live.filter((row) => isEssential(row.def) === essential);
    const need = group.reduce((n, row) => n + row.r.jobs, 0);
    const fill = need === 0 ? 1 : Math.min(1, free / need);
    for (const row of group) row.r.staffing = row.r.jobs === 0 ? 1 : fill;
    free -= Math.min(free, need);
    jobs += need;
  }
  const employed = Math.min(workforce, jobs);
  const employment = workforce === 0 ? 1 : employed / workforce;

  // A well has a hand pump and a town hall has volunteers: neither stops dead when unstaffed.
  const staffed = (row: Row): number =>
    row.def.id === 'water_well' || row.def.unique ? 0.5 + 0.5 * row.r.staffing : row.r.staffing;

  // Electricity
  let powerSupply = 0;
  let powerDemand = 0;
  const pm = m('power');
  for (const row of live) {
    powerDemand += row.r.powerUse;
    if (row.def.power) { row.r.output = row.def.power * row.out * staffed(row) * row.r.landBonus * row.r.comboBonus * pm; powerSupply += row.r.output; }
  }
  const powerCoverage = ratio(powerSupply, powerDemand);
  const powered = (row: Row): number => (row.r.powerUse > 0 ? 0.35 + 0.65 * powerCoverage : 1);

  // Water
  let waterSupply = SELF_RELIANT.water;
  let waterDemand = pop * WATER_PER_CITIZEN;
  const wm = m('water');
  for (const row of live) {
    waterDemand += row.r.waterUse;
    if (row.def.water) { row.r.output = row.def.water * row.out * staffed(row) * powered(row) * wm; waterSupply += row.r.output; }
  }
  const waterCoverage = ratio(waterSupply, waterDemand);
  const watered = (row: Row): number => (row.r.waterUse > 0 ? 0.4 + 0.6 * waterCoverage : 1);

  for (const row of live) row.r.efficiency = staffed(row) * powered(row) * watered(row);

  // Physical output and services
  let foodProduction = 0;
  let storage = 150 + pop;
  let health = SELF_RELIANT.health;
  let recreation = SELF_RELIANT.recreation;
  let sanitation = SELF_RELIANT.sanitation;
  let education = 0;
  let techPerDay = 0;
  let transit = 0;
  let tourism = 0;
  let exportDemand = 0;
  let pollution = 0;
  let housing = 0;
  const fm = m('food');
  const hm = m('health');
  const rm = m('recreation');
  const sm = m('sanitation');
  for (const { def, r, out } of live) {
    const e = r.efficiency * out * r.comboBonus;
    if (def.food) {
      r.output = def.food * e * r.landBonus * fm;
      foodProduction += r.output;
      storage += def.food * out * 2;
    }
    if (def.health) { r.output = def.health * e * hm; health += r.output; }
    if (def.recreation) { r.output = def.recreation * e * rm; recreation += r.output; }
    if (def.sanitation) { r.output = def.sanitation * e * sm; sanitation += r.output; }
    if (def.education) { r.output = def.education * e; education += r.output; }
    if (def.tech) techPerDay += def.tech * e;
    if (def.transit) transit += def.transit * e;
    if (def.tourism) tourism += def.tourism * e;
    if (def.exportDemand) exportDemand += def.exportDemand * e;
    if (def.pollution) pollution += def.pollution * out;
    if (def.residents) housing += Math.round(def.residents * out);
  }
  techPerDay *= m('tech');
  transit = Math.min(transit, 0.4);

  const foodConsumption = pop * FOOD_PER_CITIZEN;
  // Stock on hand bridges a production gap until it runs out.
  const foodCoverage = foodConsumption === 0 ? 1
    : clamp((foodProduction + Math.max(0, state.food) * 2) / foodConsumption, 0, 1);

  // Homes
  const occupancy = housing === 0 ? 0 : Math.min(1, pop / housing);
  const educationCoverage = ratio(education, pop);
  let wealth = 0;
  for (const { b, def, r, out } of live) {
    if (!def.residents) continue;
    r.residents = Math.round(def.residents * out * occupancy);
    const share = housing === 0 ? 0 : (Math.round(def.residents * out) / housing) * pop;
    const worth = share * (def.wealth ?? 1) * (grid.desirability.get(b.id) ?? 1) * r.comboBonus;
    wealth += worth;
    r.revenue = worth;
  }
  const perWealth = state.taxRate * INCOME_PER_CITIZEN * (0.3 + 0.7 * employment)
    * (1 + 0.2 * (pop === 0 ? 0 : educationCoverage)) * m('tax');
  const tax = wealth * perWealth;
  for (const { def, r } of live) if (def.residents) r.revenue *= perWealth;

  // Shops split a finite number of customers, so building more than needed earns nothing.
  const cm = m('commerce') * (1 + transit);
  let capacity = 0;
  for (const { def, r, out } of live) if (def.customers) { r.output = def.customers * out * r.efficiency; capacity += r.output; }
  const demand = pop * (0.5 + 0.7 * (state.happiness / 100)) + tourism;
  const used = capacity === 0 ? 0 : Math.min(1, demand / capacity);
  let commercial = 0;
  for (const { def, r } of live) {
    if (!def.customers) continue;
    r.output *= used;
    r.revenue = r.output * (def.spend ?? 0) * r.landBonus * r.comboBonus * cm;
    commercial += r.revenue;
  }

  // Industry sells into a market whose price falls as the city floods it.
  const im = m('industry');
  let goodsSupply = 0;
  for (const { def, r, out } of live) if (def.industry) { r.output = def.industry * out * r.efficiency * r.landBonus * r.comboBonus * im; goodsSupply += r.output; }
  const goodsDemand = 5000 + pop * 6 + exportDemand;
  let industrial = 0;
  for (const { def, r } of live) if (def.industry) { r.revenue = r.output * state.goodsPrice; industrial += r.revenue; }

  // Farmers sell locally first and export a limited surplus at a discount.
  const sold = Math.min(foodProduction, foodConsumption);
  const exported = clamp(foodProduction - foodConsumption, 0, 60 + pop * 0.15);
  const agriculture = (sold * 0.5 + exported * 0.35) * state.foodPrice;
  if (foodProduction > 0) {
    for (const { def, r } of live) if (def.food) r.revenue = agriculture * (r.output / foodProduction);
  }

  const services = {
    health: ratio(health, pop), education: educationCoverage,
    recreation: ratio(recreation, pop), sanitation: ratio(sanitation, pop + pollution * 40),
  };
  const happiness: Record<HappinessKey, number> = {
    food: foodCoverage, water: waterCoverage, electricity: powerCoverage, healthcare: services.health,
    employment, recreation: services.recreation, sanitation: services.sanitation,
  };
  const taxPoints = (state.taxRate - 0.1) * 100;
  const happinessAdjust = {
    tax: taxPoints > 0 ? -2.8 * taxPoints : -1.2 * taxPoints,
    pollution: pollution === 0 ? 0 : -Math.min(8, (pollution * 120) / (pop + 150)),
    finance: state.finance.status === 'crisis' ? -6 : 0,
    transit: Math.min(5, transit * 25),
    other: m('happiness'),
  };
  let base = 0;
  for (const k of Object.keys(HAPPINESS_WEIGHTS) as HappinessKey[]) base += HAPPINESS_WEIGHTS[k] * happiness[k] * 95;
  const happinessTarget = clamp(base + Object.values(happinessAdjust).reduce((a, b) => a + b, 0), 0, 100);

  const roads = ((state.roads.length - grid.bridges) * ROAD_MAINTENANCE + grid.bridges * BRIDGE_MAINTENANCE) * maintMult;
  const loan = state.loan ? Math.min(state.loan.daily, state.loan.remaining) : 0;
  const income = { tax, commercial, industrial, agriculture };
  const expenses = { maintenance, roads, loan };
  return {
    reports, housing, workforce, jobs, employed, employment,
    food: { production: foodProduction, consumption: foodConsumption, storage, coverage: foodCoverage },
    water: { supply: waterSupply, demand: waterDemand, coverage: waterCoverage },
    power: { supply: powerSupply, demand: powerDemand, coverage: powerCoverage },
    customers: { capacity, demand }, goods: { supply: goodsSupply, demand: goodsDemand },
    services, happiness, happinessTarget, happinessAdjust, income, expenses,
    net: tax + commercial + industrial + agriculture - maintenance - roads - loan,
    techPerDay,
  };
}

/** Share of homes that people are willing to live in at a given happiness. */
export const willingness = (happiness: number): number => clamp((happiness - 25) / 45, 0, 1);

export const perHour = (daily: number): number => daily / HOURS_PER_DAY;

export const countCategory = (state: CityState, category: Category): number =>
  state.buildings.filter((b) => b.status !== 'building' && buildingDef(b.def).category === category).length;
