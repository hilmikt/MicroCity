import type { ModifierKey } from './types.ts';

export type PerkId = 'head_start' | 'master_builders' | 'bulk_buying' | 'good_name' | 'bright_minds' | 'green_thumbs' | 'market_town';
export type Perks = Partial<Record<PerkId, number>>;

/** A permanent bonus that every city founded later starts with. */
export interface PerkDef {
  id: PerkId;
  name: string;
  icon: string;
  /** What each level does, in words. */
  levels: readonly [string, string, string];
  /** Extra starting money per level. */
  money?: readonly [number, number, number];
  key?: ModifierKey;
  values?: readonly [number, number, number];
}

export const PERK_COST = [2, 4, 7] as const;
export const PERK_LEVELS = PERK_COST.length;

export const PERKS: readonly PerkDef[] = [
  { id: 'head_start', name: 'Head Start', icon: 'coin', levels: ['+$4,000 to start with', '+$9,000 to start with', '+$18,000 to start with'], money: [4000, 9000, 18_000] },
  { id: 'master_builders', name: 'Master Builders', icon: 'build', levels: ['Building is 8% faster', 'Building is 16% faster', 'Building is 25% faster'], key: 'buildSpeed', values: [1.08, 1.16, 1.25] },
  { id: 'bulk_buying', name: 'Bulk Buying', icon: 'gift', levels: ['Building costs 2% less', 'Building costs 5% less', 'Building costs 8% less'], key: 'buildCost', values: [0.98, 0.95, 0.92] },
  { id: 'good_name', name: 'Good Name', icon: 'happy', levels: ['+1 happiness', '+2 happiness', '+4 happiness'], key: 'happiness', values: [1, 2, 4] },
  { id: 'bright_minds', name: 'Bright Minds', icon: 'flask', levels: ['Tech points +10%', 'Tech points +20%', 'Tech points +35%'], key: 'tech', values: [1.1, 1.2, 1.35] },
  { id: 'green_thumbs', name: 'Green Thumbs', icon: 'food', levels: ['Farms and docks +6%', 'Farms and docks +12%', 'Farms and docks +20%'], key: 'food', values: [1.06, 1.12, 1.2] },
  { id: 'market_town', name: 'Market Town', icon: 'shop', levels: ['Shops earn 4% more', 'Shops earn 8% more', 'Shops earn 12% more'], key: 'commerce', values: [1.04, 1.08, 1.12] },
];

const byId = new Map(PERKS.map((p) => [p.id as string, p]));
export const perkDef = (id: string): PerkDef | undefined => byId.get(id);

/** Medals for finishing a city, and extra ones the first time on each map. */
export const CITY_MEDALS = 5;
export const NEW_MAP_MEDALS = 3;

/** What the perks of a city change for one key. Undefined when nothing does. */
export function perkEffect(perks: Perks, key: ModifierKey): number | undefined {
  for (const p of PERKS) if (p.key === key) { const lv = perks[p.id]; return lv ? p.values?.[lv - 1] : undefined; }
  return undefined;
}
