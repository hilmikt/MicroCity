import type { EventDef, Stage } from './types.ts';

/** Reference sum that event costs and gains are scaled by. */
export const EVENT_BUDGET: Record<Stage, number> = { 1: 600, 2: 4000, 3: 40000, 4: 200000 };

export const EVENTS: readonly EventDef[] = [
  {
    id: 'drought', name: 'Drought', icon: 'water', tone: 'bad', minStage: 1, minPopulation: 25, weight: 3,
    description: 'Weeks without rain have dried out the fields and lowered the water table.',
    choices: [
      { label: 'Bring in water tankers', detail: 'Farms and wells lose only 10% for two days.', cost: 1, effects: [{ key: 'food', value: 0.9, hours: 48 }, { key: 'water', value: 0.9, hours: 48 }] },
      { label: 'Ask citizens to save water', detail: 'Farms and wells lose 25% for two days and people grumble a little.', cost: 0, effects: [{ key: 'food', value: 0.75, hours: 48 }, { key: 'water', value: 0.75, hours: 48 }, { key: 'happiness', value: -3, hours: 48 }] },
    ],
  },
  {
    id: 'population_boom', name: 'Population Boom', icon: 'people', tone: 'good', minStage: 1, minPopulation: 15, weight: 3,
    description: 'Word is out that your city is the place to be. Families are packing their bags.',
    choices: [
      { label: 'Welcome everyone', detail: 'Free homes fill twice as fast for two days.', cost: 0, effects: [{ key: 'growth', value: 2, hours: 48 }] },
    ],
  },
  {
    id: 'recession', name: 'Economic Recession', icon: 'coin', tone: 'bad', minStage: 2, minPopulation: 80, weight: 2,
    description: 'Markets have cooled. Shops and factories are selling less.',
    choices: [
      { label: 'Fund a stimulus', detail: 'Shops and industry lose 8% for two days.', cost: 1.2, effects: [{ key: 'commerce', value: 0.92, hours: 48 }, { key: 'industry', value: 0.92, hours: 48 }] },
      { label: 'Ride it out', detail: 'Shops and industry lose 25% for three days.', cost: 0, effects: [{ key: 'commerce', value: 0.75, hours: 72 }, { key: 'industry', value: 0.75, hours: 72 }] },
    ],
  },
  {
    id: 'tourism', name: 'Tourism Season', icon: 'star', tone: 'good', minStage: 1, minPopulation: 40, weight: 3,
    description: 'A travel guide has listed your city as a hidden gem.',
    choices: [
      { label: 'Run a festival', detail: 'Shops earn 60% more for two days and spirits rise.', cost: 0.6, effects: [{ key: 'commerce', value: 1.6, hours: 48 }, { key: 'happiness', value: 5, hours: 48 }] },
      { label: 'Keep it low-key', detail: 'Shops earn 25% more for two days.', cost: 0, effects: [{ key: 'commerce', value: 1.25, hours: 48 }] },
    ],
  },
  {
    id: 'machinery_failure', name: 'Machinery Failure', icon: 'factory', tone: 'bad', minStage: 2, minPopulation: 100, weight: 2,
    description: 'Critical machines have broken down in the plants and the power station.',
    choices: [
      { label: 'Pay for express repairs', detail: 'Back to normal in six hours.', cost: 0.9, effects: [{ key: 'industry', value: 0.6, hours: 6 }, { key: 'power', value: 0.9, hours: 6 }] },
      { label: 'Use the in-house crew', detail: 'Industry loses 35% and power 10% for a day and a half.', cost: 0, effects: [{ key: 'industry', value: 0.65, hours: 36 }, { key: 'power', value: 0.9, hours: 36 }] },
    ],
  },
  {
    id: 'flu', name: 'Flu Outbreak', icon: 'health', tone: 'bad', minStage: 2, minPopulation: 150, weight: 2,
    description: 'Half the city is sneezing and the waiting rooms are full.',
    choices: [
      { label: 'Open pop-up clinics', detail: 'Healthcare loses 10% for a day.', cost: 0.7, effects: [{ key: 'health', value: 0.9, hours: 24 }] },
      { label: 'Advise rest and tea', detail: 'Healthcare loses 40% for two days.', cost: 0, effects: [{ key: 'health', value: 0.6, hours: 48 }] },
    ],
  },
  {
    id: 'grant', name: 'Regional Grant', icon: 'coin', tone: 'good', minStage: 1, minPopulation: 30, weight: 2,
    description: 'The regional council is impressed by your progress and offers support.',
    choices: [
      { label: 'Take the cash', detail: 'Receive a one-off payment.', cost: 0, gain: 1.2, effects: [] },
      { label: 'Ask for engineers', detail: 'Construction is 50% faster for two days.', cost: 0, effects: [{ key: 'buildSpeed', value: 1.5, hours: 48 }] },
    ],
  },
  {
    id: 'harvest', name: 'Bumper Harvest', icon: 'food', tone: 'good', minStage: 1, minPopulation: 20, weight: 2,
    description: 'Perfect weather has filled every basket in the fields.',
    choices: [
      { label: 'Celebrate', detail: 'Farms produce 40% more for two days.', cost: 0, effects: [{ key: 'food', value: 1.4, hours: 48 }] },
    ],
  },
];

const byId = new Map(EVENTS.map((e) => [e.id, e]));
export const eventDef = (id: string): EventDef | undefined => byId.get(id);
