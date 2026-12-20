/** Plays whole games headlessly with different strategies and prints how they went. */
import { MAPS } from '../src/data/maps.ts';
import { Bot, invariantErrors, type Strategy } from '../tests/support/bot.ts';

const strategies: Strategy[] = [
  { name: 'balanced', tax: 0.1, everyHours: 1, upgrades: true },
  { name: 'casual', tax: 0.1, everyHours: 8, upgrades: true },
  { name: 'high-tax', tax: 0.2, everyHours: 1, upgrades: true },
  { name: 'low-tax', tax: 0.05, everyHours: 1, upgrades: true },
  { name: 'no-upgrades', tax: 0.1, everyHours: 1, upgrades: false },
  { name: 'shop-spam', tax: 0.1, everyHours: 1, upgrades: false, spam: ['small_house', 'grocery_store', 'general_store'] },
  { name: 'farm-spam', tax: 0.1, everyHours: 1, upgrades: false, spam: ['small_farm'] },
  { name: 'house-spam', tax: 0.2, everyHours: 1, upgrades: false, spam: ['family_house', 'small_house'] },
];
/** npm run balance -- 150 all : every map with a sensible player, landmarks included. */
if (process.argv[3]) {
  const wanted = process.argv[3] === 'all' ? MAPS : MAPS.filter((m) => m.id === process.argv[3]);
  strategies.splice(0, strategies.length, ...wanted.flatMap((m): Strategy[] => [
    { name: m.id, tax: 0.1, everyHours: 1, upgrades: true, map: m.id }, { name: `${m.id}+marks`, tax: 0.1, everyHours: 2, upgrades: true, map: m.id, landmarks: true },
  ]));
}
const days = Number(process.argv[2] ?? 150);
for (const s of strategies) {
  const bot = new Bot(s, 7);
  for (let d = 0; d < days; d += days / 5) { bot.run(days / 5); console.log(bot.summary()); }
  console.log('  min treasury', Math.round(bot.minTreasury), 'errors', invariantErrors(bot.city), '\n');
}
