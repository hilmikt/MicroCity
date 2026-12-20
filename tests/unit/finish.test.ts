import { expect, it } from 'vitest';
import { MAPS } from '../../src/data/maps.ts';
import { Bot, invariantErrors } from '../support/bot.ts';

// Slow on purpose: whole games, played to the very end.
for (const map of MAPS) {
  it(`${map.name} can be finished: a patient mayor reaches 25,000 citizens`, () => {
    const bot = new Bot({ name: 'casual', tax: 0.1, everyHours: 8, upgrades: true, renews: true, map: map.id }, 7);
    bot.run(230, () => bot.city.state.finished);
    expect(bot.city.state.finished, bot.summary()).toBe(true);
    expect(bot.city.state.population).toBeGreaterThanOrEqual(25_000);
    expect(invariantErrors(bot.city)).toEqual([]);
  }, 400_000);
}
