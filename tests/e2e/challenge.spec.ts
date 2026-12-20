import { PERKS } from '../../src/data/legacy.ts';
import { challengeCity, dailyFor, dateKey } from '../../src/meta/daily.ts';
import { DEFAULT_SETTINGS, decodeSave, encodeSave } from '../../src/platform/saveCodec.ts';
import { grownCity } from './fixtures.ts';
import { SAVE_KEY, continueCity, expect, id, open, press, startCity, state, test } from './support.ts';

const saved = (page: Parameters<typeof open>[0]): Promise<string | null> => page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);

test('a daily challenge is played next to the own city, pays medals and is remembered', async ({ page }) => {
  await startCity(page, 'Hometown');
  await page.evaluate(() => window.microcity.game.showMenu());
  const today = dailyFor(await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); }));
  expect(today.date).toBe(dateKey(new Date()));
  await expect(page.locator(id('daily'))).toContainText(today.challenge.name);
  await press(page, id('daily'));
  await expect(page.locator(id('date-0'))).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.daily-head')).toContainText(today.challenge.name);
  await press(page, id('daily-go'));
  await expect(page.locator('.hud')).toBeVisible();
  expect(await state(page, (s) => [s.name, s.map, s.challenge?.id])).toEqual([today.challenge.name, today.challenge.map, today.challenge.id]);
  await press(page, '.tool-missions');
  await expect(page.locator('.drawer')).toContainText('Bonus of the day');
  await expect(page.locator('.drawer')).toContainText(today.challenge.goals[0]!.label);
  await press(page, id('close'));

  // Win it: the goals are met, the rest is up to the game.
  await page.evaluate(() => {
    const { city } = window.microcity.game;
    if (!city) return;
    Object.defineProperty(city, 'challengeProgress', { value: () => [{ label: 'x', unit: 'count', target: 1, value: 1, met: true }] });
    window.microcity.ui.dialogs.closeAll();
  });
  await press(page, '.speed button[aria-label="Speed 4x"]');
  await expect(page.locator('[data-dialog=challenge]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.big-stars .stars')).toHaveAttribute('aria-label', '3 of 3 stars');
  await expect(page.locator('[data-dialog=challenge]')).toContainText('+3 medals');
  await press(page, id('challenge-menu'));

  // The own city is untouched, and the medals buy a legacy.
  await expect(page.locator(id('continue'))).toContainText('Hometown');
  await expect(page.locator(`${id('daily')} .stars`)).toHaveAttribute('aria-label', '3 of 3 stars');
  await press(page, id('legacy'));
  await expect(page.locator('.purse')).toHaveText('3');
  await expect(page.locator('[data-dialog=legacy] .row')).toHaveCount(PERKS.length);
  await press(page, id('perk-head_start'));
  await expect(page.locator('.purse')).toHaveText('1');
  await expect(page.locator(id('perk-head_start'))).toHaveAttribute('aria-disabled', 'true');
  await press(page, id('legacy-done'));
  await expect.poll(async () => decodeSave(await saved(page) as string).profile).toMatchObject({ medals: 1, starsTotal: 3, perks: { head_start: 1 } });

  // After a reload everything is still there, and the next city starts richer.
  await open(page);
  await expect(page.locator(id('continue'))).toContainText('Hometown');
  await press(page, id('new-city'));
  await expect(page.locator('.legacy-line')).toContainText('+$4,000');
  await press(page, id('found'));
  await expect.poll(() => state(page, (s) => s.treasury)).toBeGreaterThan(13_000);
});

test('an unfinished challenge can be continued, and older days can be chosen', async ({ page }) => {
  await open(page);
  await press(page, id('daily'));
  await press(page, id('date-3'));
  const name = await page.locator('.daily-head b').textContent();
  await press(page, id('daily-go'));
  await page.evaluate(() => { const c = window.microcity.game.city; if (c) c.state.treasury = 4321; window.microcity.game.showMenu(); });
  await expect(page.locator(id('continue'))).toHaveCount(0);
  await open(page);
  await press(page, id('daily'));
  await expect(page.locator(id('date-3'))).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator(id('daily-go'))).toContainText('Continue');
  await press(page, id('date-0'));
  await expect(page.locator('[data-dialog=daily] .caution')).toContainText(name as string);
  await press(page, id('date-3'));
  await press(page, id('daily-go'));
  expect(await state(page, (s) => Math.round(s.treasury / 100))).toBe(43);
});

test('a challenge from weeks ago can still be finished, and a finished one can be visited', async ({ page }) => {
  const trial = challengeCity(dailyFor('2026-01-05'));
  trial.treasury = 1234;
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, v as string), [SAVE_KEY, encodeSave({ settings: { ...DEFAULT_SETTINGS }, city: null, trial })]);
  await open(page);
  await press(page, id('daily'));
  await expect(page.locator('.date')).toHaveCount(8);
  await expect(page.locator(id('daily-go'))).toContainText('Continue');
  await press(page, id('daily-go'));
  expect(await state(page, (s) => Math.round(s.treasury))).toBe(1234);
  await page.evaluate(() => { const c = window.microcity.game.city; if (c) c.state.finished = true; window.microcity.game.showMenu(); });
  await press(page, id('daily'));
  await expect(page.locator('.date')).toHaveCount(7);
  await page.evaluate(() => { const c = window.microcity.game.trial?.state.challenge; const d = document.querySelector<HTMLElement>('[data-id=date-0]')?.dataset['date']; if (c && d) c.date = d; window.microcity.ui.dialogs.close(); window.microcity.ui.dialogs.daily(); });
  await press(page, id('daily-visit'));
  expect(await state(page, (s) => Math.round(s.treasury))).toBe(1234);
});

test('a city finished before 1.3 earns its medals on the next start', async ({ page }) => {
  const file = JSON.parse(grownCity(3, (c) => { c.state.finished = true; c.state.stage = 4; }));
  file.version = 3;
  delete file.city.rewarded;
  await continueCity(page, JSON.stringify(file));
  await expect.poll(() => page.evaluate(() => window.microcity.game.profile.medals)).toBe(8);
  await expect.poll(async () => decodeSave(await saved(page) as string).profile?.medals, { timeout: 20_000 }).toBe(8);
  await open(page);
  expect(await page.evaluate(() => window.microcity.game.profile.medals)).toBe(8);
});

test('finishing a city offers a legacy for the next one', async ({ page }) => {
  await continueCity(page, encodeSave({ settings: { ...DEFAULT_SETTINGS }, city: JSON.parse(grownCity(3)).city }));
  await page.evaluate(() => {
    const { city } = window.microcity.game;
    if (!city) return;
    city.state.stage = 4;
    Object.defineProperty(city, 'stageProgress', { value: () => [] });
  });
  await press(page, '.speed button[aria-label="Speed 4x"]');
  await expect(page.locator('[data-dialog=finished]')).toContainText('+8 medals', { timeout: 30_000 });
  await press(page, id('finished-legacy'));
  await expect(page.locator('.purse')).toHaveText('8');
});
