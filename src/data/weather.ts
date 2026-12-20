import type { ModifierKey } from './types.ts';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'sand';
export type Climate = 'temperate' | 'tropical' | 'desert' | 'alpine';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_NAMES: Record<Season, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
/** In-game days per season. */
export const SEASON_DAYS = 10;
/** The weather is rolled again this often. */
export const WEATHER_HOURS = 8;
/** New cities start under a blue sky. */
export const FAIR_HOURS = 48;

export interface WeatherDef {
  name: string;
  icon: string;
  /** Shown to the player next to the name. */
  note: string;
  /** Small on purpose: weather is a mood, not a punishment. */
  effects: Partial<Record<ModifierKey, number>>;
}
export const WEATHER: Record<Weather, WeatherDef> = {
  clear: { name: 'Clear sky', icon: 'sun', note: 'A fine day.', effects: {} },
  cloudy: { name: 'Cloudy', icon: 'cloud', note: 'Nothing to worry about.', effects: {} },
  rain: { name: 'Rain', icon: 'rain', note: 'Farms grow 10% more.', effects: { food: 1.1 } },
  storm: { name: 'Thunderstorm', icon: 'storm', note: 'Farms grow 10% more, shops sell 5% less.', effects: { food: 1.1, commerce: 0.95 } },
  snow: { name: 'Snow', icon: 'snow', note: 'People enjoy the snow. Heating uses 5% more power.', effects: { happiness: 1, powerUse: 1.05 } },
  sand: { name: 'Sandstorm', icon: 'sand', note: 'Shops sell 5% less.', effects: { commerce: 0.95 } },
};

type Odds = Partial<Record<Weather, number>>;
/** Relative chances. A climate without seasons uses the same row all year. */
export const CLIMATES: Record<Climate, { seasons: boolean; odds: Record<Season, Odds> }> = {
  temperate: {
    seasons: true,
    odds: {
      spring: { clear: 5, cloudy: 3, rain: 3 }, summer: { clear: 7, cloudy: 2, rain: 1, storm: 1 },
      autumn: { clear: 4, cloudy: 4, rain: 3, storm: 1 }, winter: { clear: 4, cloudy: 3, snow: 5 },
    },
  },
  tropical: {
    seasons: false,
    odds: {
      spring: { clear: 6, cloudy: 2, rain: 3, storm: 1 }, summer: { clear: 6, cloudy: 1, rain: 2, storm: 2 },
      autumn: { clear: 5, cloudy: 2, rain: 3, storm: 2 }, winter: { clear: 7, cloudy: 2, rain: 2 },
    },
  },
  desert: {
    seasons: false,
    odds: { spring: { clear: 9, cloudy: 1, sand: 2 }, summer: { clear: 9, sand: 2 }, autumn: { clear: 8, cloudy: 2, sand: 2 }, winter: { clear: 8, cloudy: 2, rain: 1, sand: 1 } },
  },
  alpine: {
    seasons: false,
    odds: { spring: { clear: 5, cloudy: 3, snow: 3 }, summer: { clear: 7, cloudy: 2, snow: 1 }, autumn: { clear: 4, cloudy: 4, snow: 4 }, winter: { clear: 3, cloudy: 3, snow: 7 } },
  },
};
