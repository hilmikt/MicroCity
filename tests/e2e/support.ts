import { expect, test as base, type Page } from '@playwright/test';
import type { Game } from '../../src/app/Game.ts';
import type { Ui } from '../../src/ui/Ui.ts';
import type { DevelopmentSaveAdapter } from '../../src/platform/DevelopmentAdapter.ts';

declare global {
  interface Window { microcity: { game: Game; ui: Ui; platform: DevelopmentSaveAdapter } }
}
export const SAVE_KEY = 'microcity.dev.save';

/** Every test fails on an uncaught error, a console error or a request that leaves the page's own host. */
export const test = base.extend<{ trouble: string[] }>({
  trouble: [async ({ page, baseURL }, use) => {
    const trouble: string[] = [];
    page.on('pageerror', (e) => trouble.push(`page error: ${e.stack ?? e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') trouble.push(`console: ${m.text()}`); });
    page.on('request', (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(baseURL as string)) trouble.push(`external request: ${u}`); });
    await use(trouble);
    expect(trouble).toEqual([]);
  }, { auto: true }],
});
export { expect };

/** Asks the test setup: the browser itself can report the touch screen of the computer. */
export const isTouch = (_page: Page): boolean => base.info().project.use.hasTouch === true;
export const id = (name: string): string => `[data-id="${name}"]`;

export async function press(page: Page, selector: string): Promise<void> {
  const el = page.locator(selector).first();
  if (isTouch(page)) await el.tap(); else await el.click();
}
export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-dialog=menu]')).toBeVisible();
  await page.waitForFunction(() => window.microcity !== undefined);
}
export async function startCity(page: Page, name = 'Testville'): Promise<void> {
  await open(page);
  await press(page, id('new-city'));
  await page.locator(id('city-name')).fill(name);
  await press(page, id('found'));
  await expect(page.locator('.hud')).toBeVisible();
}
/** Puts a prepared save in place and continues it. */
export async function continueCity(page: Page, save: string): Promise<void> {
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k as string, v as string); } }, [SAVE_KEY, save]);
  await open(page);
  await press(page, id('continue'));
  await expect(page.locator('.hud')).toBeVisible();
}

const spot = (page: Page, x: number, y: number): Promise<{ x: number; y: number }> => page.evaluate(([a, b]) => window.microcity.game.scene.tileToCss(a as number, b as number), [x, y]);

/** Pans by dragging until a tile is well inside the free part of the map. */
export async function reveal(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const size = page.viewportSize() as { width: number; height: number };
  for (let i = 0; i < 6; i++) {
    const p = await spot(page, x, y);
    if (p.x > 40 && p.x < size.width - 40 && p.y > size.height * 0.36 && p.y < size.height * 0.62) return p;
    await page.evaluate(([dx, dy]) => { const r = window.microcity.game.scene.rig; r.stop(); r.pan((dx as number) * r.density, (dy as number) * r.density); }, [size.width / 2 - p.x, size.height / 2 - p.y]);
    await page.waitForTimeout(80);
  }
  return spot(page, x, y);
}
export async function pressTile(page: Page, x: number, y: number): Promise<void> {
  const p = await reveal(page, x, y);
  if (isTouch(page)) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
}

/** Real touch drag through the browser's input pipeline. */
export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 12): Promise<void> {
  const at = (i: number): { x: number; y: number } => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  if (isTouch(page)) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) { const p = at(i); await page.mouse.move(p.x, p.y); await page.waitForTimeout(16); }
    await page.mouse.up();
  }
}

/** Places a building the way a player does: catalogue, map, confirm. */
export async function build(page: Page, def: string, category: string, x: number, y: number): Promise<void> {
  const before = await count(page, def);
  if ((await page.evaluate(() => window.microcity.game.scene.mode.kind)) !== 'view') await press(page, '.mode-actions .btn.grey');
  if ((await page.evaluate(() => window.microcity.ui.openPanel)) !== 'build') await press(page, '.tool-build');
  await press(page, id(`tab-${category}`));
  await press(page, id(`card-${def}`));
  await expect(page.locator('.mode-bar')).toBeVisible();
  await pressTile(page, x, y);
  // A mouse click builds; a tap only moves the plan, so thumbs never build by accident.
  if (isTouch(page)) await press(page, '.mode-actions .btn.green');
  await expect.poll(() => count(page, def)).toBe(before + 1);
  const done = page.locator('.mode-actions .btn.grey');
  if (await done.isVisible()) await press(page, '.mode-actions .btn.grey');
}
export const count = (page: Page, def: string): Promise<number> => page.evaluate((d) => window.microcity.game.city?.state.buildings.filter((b) => b.def === d).length ?? 0, def);
export const state = <T>(page: Page, pick: (s: NonNullable<Game['city']>['state']) => T): Promise<T> =>
  page.evaluate((f) => (new Function('s', `return (${f})(s)`))(window.microcity.game.city?.state) as T, pick.toString());
