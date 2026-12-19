import { build, drag, expect, id, press, reveal, startCity, state, test } from './support.ts';

/** The first minutes of a real game, start to finish, with no shortcuts through the code. */
test('a new player founds a city, follows the tour and comes back later', async ({ page }) => {
  await startCity(page, 'Mapleton');
  await expect(page.locator('.city-tag')).toHaveText(/Mapleton/);
  await expect(page.locator('.chip-coin b')).toHaveText('$10,000');
  const step = page.locator('.tutorial .tut-head b');

  await expect(step).toHaveText('Welcome, Mayor!');
  await press(page, id('tut-next'));
  await expect(step).toHaveText('Give people a home');
  await build(page, 'small_house', 'residential', 8, 10);
  await build(page, 'small_house', 'residential', 11, 10);
  await expect(step).toHaveText('Fresh water');
  await build(page, 'water_well', 'public', 7, 12);
  await expect(step).toHaveText('Something to eat');
  await build(page, 'small_farm', 'agriculture', 8, 12);
  await expect(step).toHaveText('Make time fly');
  expect(await state(page, (s) => s.treasury)).toBeLessThan(10_000);

  await press(page, '.speed button[aria-label="Speed 4x"]');
  await expect(step).toHaveText('Open a shop');
  await build(page, 'grocery_store', 'commercial', 10, 12);
  await build(page, 'small_house', 'residential', 12, 10);

  await expect(step).toHaveText('Room to grow');
  const roads = await state(page, (s) => s.roads.length);
  await press(page, '.tool-roads');
  await reveal(page, 13, 12);
  const tile = (x: number, y: number): Promise<{ x: number; y: number }> => page.evaluate(([a, b]) => window.microcity.game.scene.tileToCss(a as number, b as number), [x, y]);
  await drag(page, await tile(13, 11), await tile(13, 13));
  await expect.poll(() => state(page, (s) => s.roads.length)).toBe(roads + 3);
  await press(page, '.mode-actions .btn.grey');

  await expect(step).toHaveText('Collect rewards');
  await expect(page.locator('.tool-missions .badge')).toBeVisible();
  await press(page, '.tool-missions');
  const purse = await state(page, (s) => s.treasury);
  await press(page, '.row.ready .btn.green');
  expect(await state(page, (s) => s.treasury)).toBeGreaterThan(purse);
  await press(page, id('close'));
  await expect(step).toHaveText('It is all yours');
  await press(page, id('tut-next'));
  await expect(page.locator('.tutorial')).toBeHidden();

  // Citizens arrive, pay taxes and the city earns money.
  await expect.poll(() => state(page, (s) => s.population), { timeout: 60_000 }).toBeGreaterThan(8);
  await expect.poll(() => state(page, (s) => s.history.length), { timeout: 60_000 }).toBeGreaterThan(0);
  await expect(page.locator('.chip-coin small')).toHaveText(/^\+\$/);

  // Pause stops time, resume continues it.
  await press(page, '.chip-menu');
  await expect(page.locator('[data-dialog=pause]')).toBeVisible();
  const held = await state(page, (s) => s.tick);
  await page.waitForTimeout(1200);
  expect(await state(page, (s) => s.tick)).toBe(held);
  await press(page, id('resume'));
  await expect.poll(() => state(page, (s) => s.tick)).toBeGreaterThan(held);

  // Leave and return.
  await press(page, '.chip-menu');
  await press(page, id('main-menu'));
  await expect(page.locator(id('continue'))).toContainText('Mapleton');
  const left = await state(page, (s) => ({ tick: s.tick, people: s.population, money: s.treasury, buildings: s.buildings.length, roads: s.roads.length }));
  await page.waitForTimeout(400);
  await page.reload();
  await press(page, id('continue'));
  const back = await state(page, (s) => ({ tick: s.tick, people: s.population, money: s.treasury, buildings: s.buildings.length, roads: s.roads.length }));
  expect(back.buildings).toBe(left.buildings);
  expect(back.roads).toBe(left.roads);
  expect(back.tick).toBeGreaterThanOrEqual(left.tick);
  expect(back.tick).toBeLessThan(left.tick + 20);
  expect(Math.abs(back.people - left.people)).toBeLessThanOrEqual(2);
  await expect(page.locator('.tutorial')).toBeHidden();
});
