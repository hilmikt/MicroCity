import type { Stage } from './types.ts';

/**
 * Small wishes from citizens. They are invitations, never chores: a request that is
 * ignored simply goes away, and only ones that can be fulfilled are ever made.
 */
export interface RequestDef {
  id: string;
  title: string;
  icon: string;
  /** Said by the citizen. */
  text: string;
  /** What to do, in plain words. */
  task: string;
  thanks: string;
  stage: Stage;
  minPopulation: number;
  hours: number;
  /** Share of the stage's request money. */
  reward: number;
  kind: 'near' | 'upgrade' | 'find';
  /** For `near`: any of these finished within `reach` tiles of the home. */
  of?: readonly string[];
  reach?: number;
  /** For `find`: the animal's sprite. */
  sprite?: string;
}

export const REQUESTS: readonly RequestDef[] = [
  { id: 'park', title: 'A park, please', icon: 'park', kind: 'near', of: ['small_park', 'city_park'], reach: 3, stage: 1, minPopulation: 12, hours: 48, reward: 1, text: 'The children have nowhere to play around here.', task: 'Build a park within 3 tiles of this home.', thanks: 'The swings are already busy!' },
  { id: 'shop', title: 'A shop nearby', icon: 'shop', kind: 'near', of: ['grocery_store', 'general_store', 'shopping_mall'], reach: 4, stage: 1, minPopulation: 14, hours: 48, reward: 1, text: 'It is such a long walk for a loaf of bread.', task: 'Build a shop within 4 tiles of this home.', thanks: 'Warm rolls every morning. Wonderful!' },
  { id: 'kitty', title: 'Lost cat', icon: 'paw', kind: 'find', sprite: 'cat', stage: 1, minPopulation: 8, hours: 36, reward: 0.5, text: 'Our cat slipped out of the window. Have you seen her?', task: 'Find the cat on the map and tap her.', thanks: 'She is home and purring. Thank you!' },
  { id: 'puppy', title: 'Runaway puppy', icon: 'paw', kind: 'find', sprite: 'puppy', stage: 1, minPopulation: 20, hours: 36, reward: 0.5, text: 'Our puppy chased a butterfly and never came back.', task: 'Find the puppy on the map and tap him.', thanks: 'Best mayor ever, says the puppy.' },
  { id: 'bigger_home', title: 'A bigger home', icon: 'home', kind: 'upgrade', stage: 2, minPopulation: 60, hours: 60, reward: 0.9, text: 'The twins are on their way and we are out of room.', task: 'Upgrade this home.', thanks: 'Two new bedrooms and a view!' },
  { id: 'restaurant', title: 'Dinner out', icon: 'shop', kind: 'near', of: ['restaurant'], reach: 4, stage: 2, minPopulation: 80, hours: 60, reward: 1.1, text: 'It is our anniversary and there is nowhere to eat nearby.', task: 'Build a Restaurant within 4 tiles of this home.', thanks: 'The soup was perfect. So was the evening.' },
  { id: 'clinic', title: 'A doctor close by', icon: 'health', kind: 'near', of: ['clinic', 'hospital'], reach: 5, stage: 2, minPopulation: 100, hours: 60, reward: 1.1, text: 'Grandpa cannot travel far to see a doctor.', task: 'Build a Clinic or Hospital within 5 tiles of this home.', thanks: 'Grandpa got a lollipop for being brave.' },
  { id: 'school', title: 'Walk to school', icon: 'flask', kind: 'near', of: ['school', 'university'], reach: 5, stage: 2, minPopulation: 120, hours: 60, reward: 1.2, text: 'My daughter wants to walk to school with her friends.', task: 'Build a School or University within 5 tiles of this home.', thanks: 'She was the first one in class today.' },
  { id: 'clean_street', title: 'Cleaner streets', icon: 'clean', kind: 'near', of: ['sanitation_depot'], reach: 5, stage: 2, minPopulation: 150, hours: 60, reward: 1, text: 'The bins on our street are overflowing.', task: 'Build a Sanitation Depot within 5 tiles of this home.', thanks: 'You can smell the flowers again.' },
];

/** Money for a fulfilled request before the request's own share is applied. */
export const REQUEST_MONEY: Record<Stage, number> = { 1: 250, 2: 1200, 3: 9000, 4: 45_000 };
export const REQUEST_TECH: Record<Stage, number> = { 1: 1, 2: 2, 3: 4, 4: 6 };
export const REQUEST_CHEER = { value: 3, hours: 24 } as const;
export const FIRST_REQUEST_HOUR = 40;
/** Quiet hours between requests: at least this many, plus up to `REQUEST_SPREAD`. */
export const REQUEST_PAUSE = 30;
export const REQUEST_SPREAD = 24;

const NAMES = ['Ada', 'Ben', 'Carla', 'Dev', 'Elif', 'Finn', 'Grace', 'Hugo', 'Ines', 'Jonas', 'Kavya', 'Leo', 'Mina', 'Noor', 'Omar', 'Pia', 'Quinn', 'Rosa', 'Sami', 'Tara', 'Uma', 'Victor', 'Wanda', 'Yuki', 'Zoe'] as const;
export const citizenName = (n: number): string => NAMES[Math.abs(n) % NAMES.length] as string;

const byId = new Map(REQUESTS.map((r) => [r.id, r]));
export const requestDef = (id: string): RequestDef | undefined => byId.get(id);
