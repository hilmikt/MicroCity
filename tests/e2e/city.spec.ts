import { freshCity, grownCity } from './fixtures.ts';
import { SAVE_KEY, build, continueCity, count, drag, expect, id, isTouch, open, press, pressTile, reveal, startCity, state, test } from './support.ts';

const town = grownCity(14, (c) => { c.state.treasury = 60_000; c.state.tech = 40; });

test('upgrade, shut down, reopen and demolish a building', async ({ page }) => {
  await continueCity(page, town);
  const b = await state(page, (s) => { const x = s.buildings.find((q) => q.def === 'grocery_store' && q.status === 'active' && q.level === 1) ?? s.buildings.find((q) => q.def !== 'town_hall' && q.status === 'active' && q.level === 1); return x && { id: x.id, x: x.x, y: x.y }; });
  if (!b) throw new Error('no building to test');
  const read = (): Promise<{ status: string; off: boolean } | null> => page.evaluate((i) => { const x = window.microcity.game.city?.byId(i); return x ? { status: x.status, off: x.off } : null; }, b.id);
  await pressTile(page, b.x, b.y);
  await expect(page.locator('.drawer-building')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.microcity.game.scene.selected)).toBe(b.id);
  await press(page, id('toggle'));
  expect((await read())?.off).toBe(true);
  await expect(page.locator('.problems')).toContainText('Shut down');
  await press(page, id('toggle'));
  expect((await read())?.off).toBe(false);
  await press(page, id('upgrade'));
  expect((await read())?.status).toBe('upgrading');
  await expect(page.locator('.progress')).toContainText('Upgrading to level 2');
  const money = await state(page, (s) => s.treasury);
  await press(page, id('demolish'));
  await expect(page.locator('.confirm')).toContainText('Demolish and get');
  await press(page, id('keep'));
  expect(await read()).not.toBeNull();
  await press(page, id('demolish'));
  await press(page, id('demolish-yes'));
  expect(await read()).toBeNull();
  expect(await state(page, (s) => s.treasury)).toBeGreaterThan(money);
  await expect(page.locator('.drawer')).toBeHidden();
});

test('taxes, loans and research respond to the player', async ({ page }) => {
  await continueCity(page, town);
  await press(page, '.tool-economy');
  for (let i = 0; i < 3; i++) await press(page, id('tax-up'));
  expect(await state(page, (s) => Math.round(s.taxRate * 100))).toBe(13);
  await expect(page.locator('.tax-value')).toHaveText('13%');
  await page.locator(id('tax')).fill('5');
  expect(await state(page, (s) => Math.round(s.taxRate * 100))).toBe(5);
  await expect(page.locator('.drawer')).toContainText(/Low taxes add \d+ happiness/);
  const before = await state(page, (s) => s.treasury);
  await press(page, id('borrow'));
  expect(await state(page, (s) => s.treasury)).toBeGreaterThan(before);
  await press(page, id('repay'));
  expect(await state(page, (s) => s.loan)).toBeNull();
  await press(page, '.tool-research');
  const ready = page.locator('.row.ready').first();
  const name = await ready.locator('b').textContent();
  const known = await state(page, (s) => s.research.length);
  await press(page, '.row.ready');
  expect(await state(page, (s) => s.research.length)).toBe(known + 1);
  await expect(page.locator('.row.done', { hasText: name as string })).toBeVisible();
  // Locked content explains itself instead of doing nothing.
  await press(page, '.row.locked');
  await expect(page.locator('.toast.bad')).toBeVisible();
});

test('buy land, lay and remove roads, then build there', async ({ page }) => {
  await continueCity(page, freshCity(60_000));
  const zones = await state(page, (s) => s.zones.length);
  await pressTile(page, 12, 17);
  await expect(page.locator('.drawer-zone')).toBeVisible();
  await press(page, id('buy-land'));
  await expect.poll(() => state(page, (s) => s.zones.length)).toBe(zones + 1);
  await press(page, '.tool-roads');
  await reveal(page, 10, 15);
  const tile = (x: number, y: number): Promise<{ x: number; y: number }> => page.evaluate(([a, b]) => window.microcity.game.scene.tileToCss(a as number, b as number), [x, y]);
  const roads = await state(page, (s) => s.roads.length);
  await drag(page, await tile(10, 12), await tile(10, 17));
  await expect.poll(() => state(page, (s) => s.roads.length)).toBe(roads + 6);
  await press(page, '.mode-actions .btn:has-text("Remove")');
  await pressTile(page, 10, 17);
  await expect.poll(() => state(page, (s) => s.roads.length)).toBe(roads + 5);
  await press(page, '.mode-actions .btn.grey');
  await build(page, 'small_house', 'residential', 11, 16);
});

test('placement refuses water, occupied land and missing money', async ({ page }) => {
  await startCity(page);
  await press(page, id('tut-skip'));
  await press(page, '.tool-build');
  await press(page, id('card-small_house'));
  await pressTile(page, 9, 9);
  await expect(page.locator('.mode-info')).toContainText(/occupied|already|taken|here/i);
  // The button looks disabled but still explains why, so the tap has to be forced.
  if (isTouch(page)) await page.locator('.mode-actions .btn.green').tap({ force: true });
  await expect(page.locator('.toast.bad')).toBeVisible();
  expect(await count(page, 'small_house')).toBe(0);
  await press(page, '.mode-actions .btn:has-text("Turn")');
  expect(await page.evaluate(() => { const m = window.microcity.game.scene.mode; return m.kind === 'place' ? m.rot : -1; })).toBe(1);
  await press(page, '.mode-actions .btn.grey');
  await page.evaluate(() => { const c = window.microcity.game.city; if (c) c.state.treasury = 100; });
  await press(page, '.tool-build');
  await press(page, id('card-family_house'));
  await expect(page.locator('.toast.bad').last()).toContainText('costs');
  await press(page, id('tab-industrial'));
  await press(page, id('card-steel_plant'));
  await expect(page.locator('.toast').last()).toContainText(/City stage/i);
});

test('event decisions hold time and take effect', async ({ page }) => {
  await continueCity(page, grownCity(14, (c) => { c.state.treasury = 60_000; c.state.pendingEvent = 'drought'; }));
  const dialog = page.locator('[data-dialog=event]');
  await expect(dialog).toContainText('Drought');
  const tick = await state(page, (s) => s.tick);
  await page.waitForTimeout(800);
  expect(await state(page, (s) => s.tick)).toBe(tick);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await press(page, id('choice-1'));
  await expect(dialog).toBeHidden();
  expect(await state(page, (s) => s.modifiers.filter((m) => m.source === 'Drought').length)).toBe(3);
  await press(page, '.tool-overview');
  await expect(page.locator('.drawer')).toContainText('Happening now');
});

test('reaching a new stage is celebrated and unlocks buildings', async ({ page }) => {
  await continueCity(page, grownCity(1));
  await page.evaluate(() => { const c = window.microcity.game.city; if (!c) return; c.state.treasury = 1e5; let x = 5; for (let i = 0; i < 400 && c.state.stage === 1; i++) { if (i % 10 === 0) c.build('family_house', x++ % 15, 10 + (i % 3)); for (let k = 0; k < 20; k++) c.step(); if (c.state.pendingEvent) c.resolveEvent(0); } });
  expect(await state(page, (s) => s.stage)).toBe(2);
  const dialog = page.locator('[data-dialog=stage]');
  await expect(dialog).toContainText('You are now a Town!');
  await press(page, id('stage-ok'));
  await press(page, '.tool-build');
  await press(page, id('tab-industrial'));
  await expect(page.locator(`${id('card-sawmill')}.locked`)).toHaveCount(0);
});

test('a city in debt is warned and can recover', async ({ page }) => {
  await continueCity(page, grownCity(14, (c) => { c.state.treasury = -9000; }));
  await press(page, '.speed button[aria-label="Speed 4x"]');
  const dialog = page.locator('[data-dialog=crisis], [data-dialog=relief]');
  await expect(dialog.first()).toBeVisible({ timeout: 30_000 });
  if (await page.locator(id('crisis-economy')).isVisible()) { await press(page, id('crisis-economy')); await expect(page.locator('.drawer-economy')).toBeVisible(); }
  await page.evaluate(() => { const c = window.microcity.game.city; if (c) c.state.treasury = 5000; });
  await expect.poll(() => state(page, (s) => s.finance.status), { timeout: 30_000 }).toBe('stable');
});

test('speeds run at 120, 60 and 30 seconds a day', async ({ page }) => {
  await continueCity(page, town);
  for (const speed of [1, 2, 4]) {
    await press(page, `.speed button[aria-label="Speed ${speed}x"]`);
    const run = await page.evaluate(async () => {
      const c = window.microcity.game.city as NonNullable<typeof window.microcity.game.city>;
      const edge = (): Promise<[number, number]> => new Promise((r) => { const t0 = c.state.tick; const look = (): void => { if (c.state.tick !== t0) r([c.state.tick, performance.now()]); else requestAnimationFrame(look); }; look(); });
      const [a, ta] = await edge();
      await new Promise((r) => { setTimeout(r, 4000); });
      const [b, tb] = await edge();
      return (tb - ta) / (b - a);
    });
    // 24 hours of 20 ticks each.
    const secondsPerDay = (run * 480) / 1000;
    expect(secondsPerDay).toBeGreaterThan((120 / speed) * 0.93);
    expect(secondsPerDay).toBeLessThan((120 / speed) * 1.07);
  }
  await press(page, '.speed button[aria-label="Pause time"]');
  const tick = await state(page, (s) => s.tick);
  await page.waitForTimeout(700);
  expect(await state(page, (s) => s.tick)).toBe(tick);
});

test('settings are remembered', async ({ page }) => {
  await open(page);
  await press(page, id('settings'));
  await page.locator(id('set-music')).fill('20');
  await press(page, id('set-daynight'));
  await press(page, id('settings-done'));
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').settings?.music, SAVE_KEY)).toBe(0.2);
  await page.reload();
  await press(page, id('settings'));
  await expect(page.locator(id('set-music'))).toHaveValue('20');
  await expect(page.locator(id('set-daynight'))).toHaveAttribute('aria-checked', 'false');
});

test('a damaged save is reported and never silently replaced', async ({ page, trouble }) => {
  await page.addInitScript((k) => localStorage.setItem(k, '{"city":"broken'), SAVE_KEY);
  await page.goto('/');
  await expect(page.locator('[data-dialog=load]')).toContainText('damaged');
  await page.waitForTimeout(2500);
  expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toContain('broken');
  await press(page, id('load-new'));
  await expect(page.locator(id('daily'))).toHaveCount(0); // It could not be saved yet.
  await press(page, id('new-city'));
  await press(page, id('found'));
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k) ?? '', SAVE_KEY)).not.toContain('broken');
  // Reporting the damage is expected; anything else is not.
  expect(trouble).toHaveLength(1);
  trouble.length = 0;
});

test('the map can be dragged, zoomed and explored', async ({ page }) => {
  await startCity(page);
  await press(page, id('tut-skip'));
  const view = (): Promise<{ x: number; y: number; zoom: number }> => page.evaluate(() => { const r = window.microcity.game.scene.rig; return { x: r.x, y: r.y, zoom: r.zoom }; });
  const size = page.viewportSize() as { width: number; height: number };
  const mid = { x: size.width / 2, y: size.height / 2 };
  const a = await view();
  await drag(page, mid, { x: mid.x - 120, y: mid.y - 40 });
  await page.waitForTimeout(600);
  const b = await view();
  expect(b.x).toBeGreaterThan(a.x + 20);
  expect(b.y).toBeGreaterThan(a.y + 5);
  if (isTouch(page)) {
    const cdp = await page.context().newCDPSession(page);
    const pair = (d: number): { x: number; y: number }[] => [{ x: mid.x - d, y: mid.y }, { x: mid.x + d, y: mid.y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pair(40) });
    for (let d = 45; d <= 100; d += 5) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pair(d) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.wheel(0, -300);
  }
  await page.waitForTimeout(600);
  expect((await view()).zoom).toBeGreaterThan(b.zoom * 1.2);
});

test('the map keeps filling the screen after a resize and after the slow-device fallback', async ({ page }) => {
  await continueCity(page, town);
  /** How far the canvas on the page is from the screen size. */
  const picture = (): Promise<Record<string, number>> => page.evaluate(() => {
    const r = document.querySelector('canvas')?.getBoundingClientRect();
    return { width: Math.round(r?.width ?? 0) - innerWidth, height: Math.round(r?.height ?? 0) - innerHeight };
  });
  const fits = { width: 0, height: 0 };
  await expect.poll(picture).toEqual(fits);
  const size = page.viewportSize() ?? { width: 800, height: 600 };
  await page.setViewportSize({ width: size.width - 60, height: size.height - 90 });
  await expect.poll(picture).toEqual(fits);
  await page.setViewportSize(size);
  await expect.poll(picture).toEqual(fits);
  // Feed the performance watcher slow frames, as a slow phone would.
  await page.evaluate(() => {
    const game = window.microcity.game as unknown as { watchPerformance(ms: number): void };
    for (let i = 0; i < 500; i++) game.watchPerformance(40);
  });
  expect(await page.evaluate(() => window.microcity.game.scene.rig.density)).toBe(1);
  await expect.poll(picture).toEqual(fits);
});

test('the game still runs where the browser blocks storage, and says progress is not kept', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('Access is denied', 'SecurityError'); } }));
  await startCity(page, 'Nowhere');
  await page.evaluate(() => window.microcity.ui.dialogs.pause());
  await expect(page.locator('[data-dialog=pause]')).toContainText('only while this page is open');
  await expect(page.locator('[data-dialog=load]')).toHaveCount(0);
});
