import type { Stage } from './types.ts';
import type { CityState } from '../sim/state.ts';
import type { Metrics } from '../sim/metrics.ts';

export interface Requirement {
  label: string;
  /** How values are shown. */
  unit: 'count' | 'percent' | 'money';
  target: number;
  value: (s: CityState, m: Metrics) => number;
}

export interface StageDef {
  stage: Stage;
  name: string;
  tagline: string;
  /** What must be true to leave this stage. Population alone is never enough. */
  next: readonly Requirement[];
}

const population = (target: number): Requirement => ({ label: 'Citizens', unit: 'count', target, value: (s) => s.population });
const happiness = (target: number): Requirement => ({ label: 'Happiness', unit: 'percent', target, value: (s) => s.happiness });
const income = (target: number): Requirement => ({ label: 'Daily profit', unit: 'money', target, value: (_, m) => m.net });
const essentials = (target: number): Requirement => ({
  label: 'Food and water', unit: 'percent', target, value: (_, m) => Math.min(m.food.coverage, m.water.coverage) * 100,
});
const utilities = (target: number): Requirement => ({
  label: 'Utility coverage', unit: 'percent', target,
  value: (_, m) => Math.min(m.food.coverage, m.water.coverage, m.power.coverage) * 100,
});
const services = (target: number): Requirement => ({
  label: 'Health and education', unit: 'percent', target, value: (_, m) => Math.min(m.services.health, m.services.education) * 100,
});

export const STAGES: readonly StageDef[] = [
  { stage: 1, name: 'Settlement', tagline: 'A handful of homes around the Town Hall.', next: [population(50), happiness(60), income(100), essentials(95)] },
  { stage: 2, name: 'Town', tagline: 'Factories, schools and electric light.', next: [population(500), happiness(62), income(2000), utilities(95), services(60)] },
  { stage: 3, name: 'City', tagline: 'Universities, transit and heavy industry.', next: [population(5000), happiness(65), income(20000), utilities(95), services(75)] },
  { stage: 4, name: 'Metropolis', tagline: 'A skyline known around the world.', next: [population(25000), happiness(65), income(60000), utilities(95), services(80)] },
];

export const stageDef = (s: Stage): StageDef => STAGES[s - 1] as StageDef;
