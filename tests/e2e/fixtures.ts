import { DEFAULT_SETTINGS, encodeSave } from '../../src/platform/saveCodec.ts';
import type { City } from '../../src/sim/City.ts';
import { createState } from '../../src/sim/state.ts';
import { Bot } from '../support/bot.ts';

/** A city that the automatic player has run for a while, as a save file. */
export function grownCity(days: number, change: (c: City) => void = () => {}): string {
  const bot = new Bot({ name: 'fixture', tax: 0.1, everyHours: 1, upgrades: true }, 7);
  bot.run(days);
  const c = bot.city;
  c.state.tutorial = 99;
  c.state.pendingEvent = null;
  c.state.nextEventHour = 1e9;
  c.state.request = null;
  c.state.nextRequestHour = 1e9;
  change(c);
  return encodeSave({ settings: { ...DEFAULT_SETTINGS }, city: c.state });
}

/** An untouched city with a chosen amount of money. */
export function freshCity(money: number): string {
  const state = createState('Freshton', 3);
  state.treasury = money;
  state.tutorial = 99;
  state.nextEventHour = 1e9;
  state.nextRequestHour = 1e9;
  return encodeSave({ settings: { ...DEFAULT_SETTINGS }, city: state });
}
