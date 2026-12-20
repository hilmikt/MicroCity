import { grownCity } from './fixtures.ts';
import { continueCity, expect, id, isTouch, press, state, test } from './support.ts';

/** A town with an open request from one of its homes. */
const asking = (request: string): string => grownCity(14, (c) => {
  c.state.treasury = 60_000;
  const home = c.state.buildings.find((b) => b.def === 'small_house' && b.status === 'active');
  if (!home) throw new Error('no home');
  let at = { x: home.x, y: home.y };
  if (request === 'kitty') {
    const free = (x: number, y: number): boolean => c.grid.occupant[y * 20 + x] === 0 && c.grid.road[y * 20 + x] === 0;
    for (let y = 5; y < 14; y++) for (let x = 5; x < 14; x++) if (free(x, y) && free(x + 1, y) && free(x, y + 1) && free(x + 1, y + 1)) at = { x, y };
  }
  c.state.request = { id: request, building: home.id, hours: 40, ...at };
});

test('a wish for a park can be granted in a few taps', async ({ page }) => {
  await continueCity(page, asking('park'));
  await press(page, '.wish');
  await expect(page.locator('.drawer-request')).toContainText('nowhere to play');
  await press(page, id('wish-small_park'));
  await expect(page.locator('.mode-info')).toContainText('Grants the request');
  await press(page, '.mode-actions .btn.green');
  await press(page, '.mode-actions .btn.grey');
  await press(page, '.speed button[aria-label="Speed 4x"]');
  await expect.poll(() => state(page, (s) => s.stats.requestsDone), { timeout: 40_000 }).toBe(1);
  await expect(page.locator('.wish')).toBeHidden();
});

test('a lost cat can be found on the map', async ({ page }) => {
  await continueCity(page, asking('kitty'));
  await page.evaluate(() => { const { scene, city } = window.microcity.game; const r = city?.state.request; if (!r) return; const p = scene.tileToCss(r.x, r.y); scene.rig.stop(); scene.rig.pan((innerWidth / 2 - p.x) * scene.rig.density, (innerHeight / 2 - p.y) * scene.rig.density); });
  await page.waitForTimeout(400);
  const at = await page.evaluate(() => { const { scene, city } = window.microcity.game; const r = city?.state.request; return r ? scene.tileToCss(r.x, r.y) : { x: 0, y: 0 }; });
  if (await isTouch(page)) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
  await expect.poll(() => state(page, (s) => s.stats.requestsDone)).toBe(1);
  // Small screens show only the two newest messages, so this one may be out of sight already.
  await expect(page.locator('.toast', { hasText: 'purring' })).toBeAttached();
});

test('the combo collection shows what was found and what to try', async ({ page }) => {
  await continueCity(page, asking('park'));
  await press(page, '.tool-missions');
  await press(page, id('tab-combos'));
  await expect(page.locator('.drawer .row')).toHaveCount(16);
  const found = await state(page, (s) => s.combos.length);
  await expect(page.locator('.drawer .row.done')).toHaveCount(found);
  await expect(page.locator('.drawer .row.locked').first()).toContainText(/From the (City|Metropolis) stage/);
});

test('seasons repaint the city and can be switched off', async ({ page }) => {
  // Day 35 is in winter.
  await continueCity(page, grownCity(14, (c) => { c.state.tick = 480 * 34 + 240; }));
  const skin = (): Promise<string> => page.evaluate(() => window.microcity.game.scene.stats().skin);
  await expect.poll(skin).toBe('snow');
  await press(page, '.tool-overview');
  await expect(page.locator('.sky-line')).toContainText('Winter');
  await press(page, id('close'));
  await press(page, '.chip-menu');
  await press(page, id('pause-settings'));
  await press(page, id('set-weather'));
  await expect.poll(skin).toBe('base');
  expect(await page.evaluate(() => window.microcity.game.scene.weather.strength)).toBeLessThanOrEqual(1);
  await press(page, id('set-weather'));
  await expect.poll(skin).toBe('snow');
});
