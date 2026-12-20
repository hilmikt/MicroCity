import { BRIDGE_COST, LANDMARKS } from '../../src/data/buildings.ts';
import { createState } from '../../src/sim/state.ts';
import { DEFAULT_SETTINGS, encodeSave } from '../../src/platform/saveCodec.ts';
import type { MapId } from '../../src/data/maps.ts';
import { build, continueCity, drag, expect, id, isTouch, open, press, reveal, startCity, state, test } from './support.ts';

const rich = (map: MapId, change: (s: ReturnType<typeof createState>) => void = () => {}): string => {
  const s = createState('Richton', 3, map);
  Object.assign(s, { treasury: 5_000_000, tutorial: 99, nextEventHour: 1e9, nextRequestHour: 1e9 });
  change(s);
  return encodeSave({ settings: { ...DEFAULT_SETTINGS }, city: s });
};

test('a city can be founded on every map', async ({ page }) => {
  await startCity(page, 'First');
  expect(await state(page, (s) => s.map)).toBe('valley');
  for (const [map, name] of [['delta', 'River Delta'], ['island', 'Coral Island'], ['desert', 'Golden Desert'], ['snow', 'Snowy Peaks']] as const) {
    await page.evaluate(() => window.microcity.ui.dialogs.newCity());
    await press(page, id(`map-${map}`));
    await expect(page.locator('.map-about')).toContainText(name);
    await expect(page.locator(id(`map-${map}`))).toHaveAttribute('aria-checked', 'true');
    await page.locator(id('city-name')).fill(name);
    await press(page, id('found'));
    await expect.poll(() => state(page, (s) => s.map)).toBe(map);
    await expect.poll(() => page.evaluate(() => window.microcity.game.scene.stats().sprites)).toBeGreaterThan(20);
    expect(await state(page, (s) => [s.name, s.buildings.length])).toEqual([name, 1]);
  }
  // The choice survives leaving the game.
  await page.evaluate(() => window.microcity.game.saves.flush());
  await open(page);
  await press(page, id('continue'));
  await expect(page.locator('.hud')).toBeVisible();
  expect(await state(page, (s) => s.map)).toBe('snow');
});

test('dragging a road over water builds a bridge at its own price', async ({ page }) => {
  // The second area of the delta's east side, with its river, belongs to the city already.
  await continueCity(page, rich('delta', (s) => { s.stage = 2; s.zones.push(4); }));
  await page.evaluate(() => { window.microcity.game.clock.paused = true; });
  await press(page, '.tool-roads');
  const to = await reveal(page, 4, 6);
  const from = await page.evaluate(() => window.microcity.game.scene.tileToCss(7, 6));
  const water = await page.evaluate(() => window.microcity.game.city!.map.terrain.slice(6 * 20 + 4, 6 * 20 + 8));
  const wet = water.filter((t) => t === 'water').length;
  expect(wet).toBeGreaterThan(0);
  const money = await state(page, (s) => s.treasury);
  await drag(page, from, to, 20);
  if (await isTouch(page)) { const ok = page.locator('.mode-actions .btn.green'); if (await ok.isVisible()) await press(page, '.mode-actions .btn.green'); }
  await expect.poll(() => page.evaluate(() => window.microcity.game.city!.grid.bridges)).toBe(wet);
  expect(money - await state(page, (s) => s.treasury)).toBeGreaterThanOrEqual(wet * BRIDGE_COST);
});

test('a landmark grows phase by phase until its bonus arrives', async ({ page }) => {
  await continueCity(page, rich('valley'));
  await build(page, 'founders_statue', 'landmark', 11, 10);
  await press(page, '.speed button[aria-label="Speed 4x"]');
  for (const phase of [2, 3]) {
    await expect.poll(() => state(page, (s) => s.buildings.at(-1)?.status), { timeout: 60_000 }).toBe('active');
    await page.evaluate(() => { const { ui, game } = window.microcity; const b = game.city!.state.buildings.at(-1); if (b) ui.buildingTapped(b); });
    await expect(page.locator('.drawer')).toContainText('When finished: +2 happiness');
    await press(page, id('upgrade'));
    await expect.poll(() => state(page, (s) => s.buildings.at(-1)?.status)).toBe('upgrading');
    await expect(page.locator('.drawer')).toContainText(`Phase ${phase}`);
  }
  await expect.poll(() => state(page, (s) => s.buildings.at(-1)?.level), { timeout: 60_000 }).toBe(3);
  await expect(page.locator('.drawer')).toContainText('Finished');
  // It is in the catalogue as built, and tapping it there leads to the real one.
  await press(page, id('close'));
  await press(page, '.tool-build');
  await press(page, id('tab-landmark'));
  await expect(page.locator('.drawer .card')).toHaveCount(LANDMARKS.length);
  await expect(page.locator(id('card-founders_statue'))).toContainText('Finished');
  await press(page, id('card-founders_statue'));
  await expect(page.locator('.drawer-building')).toContainText("Founders' Statue");
});
