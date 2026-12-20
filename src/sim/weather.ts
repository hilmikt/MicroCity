import { CLIMATES, FAIR_HOURS, SEASONS, SEASON_DAYS, WEATHER_HOURS, type Climate, type Season, type Weather } from '../data/weather.ts';
import { mapDef } from '../data/maps.ts';
import { HOURS_PER_DAY, TICKS_PER_HOUR, type CityState } from './state.ts';

/** A number from 0 to 1 that depends only on its inputs. */
function roll(seed: number, n: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export const seasonOn = (day: number): Season => SEASONS[Math.floor((day - 1) / SEASON_DAYS) % SEASONS.length] as Season;

/** The weather never needs saving: it follows from the seed and the hour. */
export function weatherAt(seed: number, climate: Climate, hour: number): Weather {
  if (hour < FAIR_HOURS) return 'clear';
  const odds = Object.entries(CLIMATES[climate].odds[seasonOn(Math.floor(hour / HOURS_PER_DAY) + 1)]) as [Weather, number][];
  let pick = roll(seed, Math.floor(hour / WEATHER_HOURS)) * odds.reduce((n, [, w]) => n + w, 0);
  for (const [w, weight] of odds) if ((pick -= weight) < 0) return w;
  return 'clear';
}

export const climateOf = (state: CityState): Climate => mapDef(state.map).climate;
export function weatherNow(s: CityState): Weather {
  const w = weatherAt(s.weatherSeed, climateOf(s), Math.floor(s.tick / TICKS_PER_HOUR));
  // A drought with rain pouring down would look silly.
  const dry = s.pendingEvent === 'drought' || s.modifiers.some((m) => m.source === 'Drought');
  return dry && (w === 'rain' || w === 'storm') ? 'clear' : w;
}
