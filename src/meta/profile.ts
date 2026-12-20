import { CITY_MEDALS, NEW_MAP_MEDALS, PERK_COST, PERK_LEVELS, perkDef, type PerkId, type Perks } from '../data/legacy.ts';
import type { MapId } from '../data/maps.ts';
import { createState, type CityState } from '../sim/state.ts';

/** What stays when a city is replaced: medals, the legacy bought with them and challenge stars. */
export interface Profile {
  /** Medals that can be spent. */
  medals: number;
  perks: Perks;
  /** Best result per date, newest dates only. */
  stars: Record<string, number>;
  /** Stars won over all time. */
  starsTotal: number;
  /** Maps on which a city was finished. */
  maps: MapId[];
  /** Cities finished over all time. */
  cities: number;
}
export const STARS_KEPT = 40;
export const emptyProfile = (): Profile => ({ medals: 0, perks: {}, stars: {}, starsTotal: 0, maps: [], cities: 0 });

/** Pays for a finished city, once. Returns the number of medals. */
export function rewardCity(p: Profile, s: CityState): number {
  if (!s.finished || s.rewarded || s.challenge) return 0;
  s.rewarded = true;
  const first = !p.maps.includes(s.map);
  if (first) p.maps.push(s.map);
  p.cities++;
  const medals = CITY_MEDALS + (first ? NEW_MAP_MEDALS : 0);
  p.medals += medals;
  return medals;
}

/** Each star is worth a medal. Playing a day again pays only for the improvement. */
export function recordStars(p: Profile, date: string, stars: number): number {
  const gained = Math.max(0, stars - (p.stars[date] ?? 0));
  if (gained === 0) return 0;
  p.stars[date] = stars;
  p.starsTotal += gained;
  p.medals += gained;
  const old = Object.keys(p.stars).sort().slice(0, -STARS_KEPT);
  for (const k of old) delete p.stars[k];
  return gained;
}

/** Price of the next level, or null when there is none. */
export const perkPrice = (p: Profile, id: PerkId): number | null => PERK_COST[p.perks[id] ?? 0] ?? null;

export function buyPerk(p: Profile, id: PerkId): boolean {
  const price = perkPrice(p, id);
  if (!perkDef(id) || price === null || p.medals < price) return false;
  p.medals -= price;
  p.perks[id] = Math.min(PERK_LEVELS, (p.perks[id] ?? 0) + 1);
  return true;
}

/** A new city that starts with everything the mayor has earned so far. */
export function foundCity(name: string, seed: number, map: MapId, perks: Perks): CityState {
  const s = createState(name, seed, map);
  s.legacy = { ...perks };
  const start = perkDef('head_start');
  const level = perks.head_start ?? 0;
  if (level > 0) s.treasury += start?.money?.[level - 1] ?? 0;
  return s;
}

/** The perks of a city in words, for lists. */
export const perkLines = (perks: Perks): string[] =>
  (Object.entries(perks) as [PerkId, number][]).flatMap(([id, lv]) => { const t = perkDef(id)?.levels[lv - 1]; return t ? [t] : []; });
