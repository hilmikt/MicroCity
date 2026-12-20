import { buildingDef } from '../../src/data/buildings.ts';
import { City } from '../../src/sim/City.ts';
import { TICKS_PER_DAY, TICKS_PER_HOUR, createState } from '../../src/sim/state.ts';

export const newCity = (money?: number): City => {
  const c = new City(createState('Test', 42));
  if (money !== undefined) c.state.treasury = money;
  // Random events are tested on their own.
  c.state.nextEventHour = Number.MAX_SAFE_INTEGER;
  c.state.nextRequestHour = Number.MAX_SAFE_INTEGER;
  return c;
};
export const hours = (c: City, n: number): void => { for (let i = 0; i < n * TICKS_PER_HOUR; i++) c.step(); };
export const days = (c: City, n: number): void => { for (let i = 0; i < n * TICKS_PER_DAY; i++) c.step(); };

/** Builds and finishes immediately. */
export function place(c: City, def: string, x: number, y: number, rot: 0 | 1 = 0): number {
  const r = c.build(def, x, y, rot);
  if (!r.ok) throw new Error(`${def} at ${x},${y}: ${r.reason}`);
  const b = c.state.buildings.at(-1);
  if (!b) throw new Error('no building');
  hours(c, buildingDef(def).buildHours + 1);
  return b.id;
}

/** The small self-sufficient settlement the tutorial leads to. */
export function starterCity(): City {
  const c = newCity();
  for (const [d, x, y] of [
    ['small_house', 7, 10], ['small_house', 8, 10], ['small_house', 11, 10], ['small_house', 12, 10],
    ['water_well', 7, 12], ['small_farm', 8, 12], ['grocery_store', 10, 12],
  ] as const) {
    const r = c.build(d, x, y);
    if (!r.ok) throw new Error(`${d}: ${r.reason}`);
  }
  return c;
}
