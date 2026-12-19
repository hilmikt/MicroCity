import { test as base, expect, type Page } from '@playwright/test';
import { grownCity } from './fixtures.ts';

/** Stand-in for the official SDK. Records calls so the tests can check order and content. */
const MOCK = `
(() => {
  const log = []; const cb = { pause: [], resume: [], audio: [] };
  const host = window.__host = { log, cb, audio: true, data: window.__seed ?? '', failLoads: window.__failLoads ?? 0,
    pause() { cb.pause.forEach((f) => f()); }, resume() { cb.resume.forEach((f) => f()); }, setAudio(on) { host.audio = on; cb.audio.forEach((f) => f(on)); } };
  const off = () => () => {};
  window.ytgame = { IN_PLAYABLES_ENV: true, SDK_VERSION: 'mock',
    game: {
      firstFrameReady() { log.push(['firstFrameReady', document.getElementById('boot')?.offsetWidth > 0]); },
      gameReady() { log.push(['gameReady', document.getElementById('boot') === null && document.querySelector('[data-dialog]') !== null]); },
      async loadData() { log.push(['loadData']); await new Promise((r) => setTimeout(r, 50)); if (host.failLoads-- > 0) throw new Error('offline'); return host.data; },
      async saveData(d) { log.push(['saveData', d.length]); await new Promise((r) => setTimeout(r, 30)); host.data = d; } },
    system: { getLanguage: async () => 'en', isAudioEnabled: () => host.audio, onAudioEnabledChange(f) { cb.audio.push(f); return off(); }, onPause(f) { cb.pause.push(f); return off(); }, onResume(f) { cb.resume.push(f); return off(); } },
    engagement: { async sendScore(s) { log.push(['sendScore', s.value]); } },
    health: { logError() { log.push(['logError']); }, logWarning() { log.push(['logWarning']); } },
    ads: { async requestInterstitialAd() { log.push(['ad']); }, async requestRewardedAd() { log.push(['ad']); return false; } } };
})();`;

type Host = { log: [string, ...unknown[]][]; data: string; pause(): void; resume(): void; setAudio(on: boolean): void };
const host = <T>(page: Page, f: (h: Host) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.__host)`) as Promise<T>;
const calls = (page: Page, name: string): Promise<unknown[][]> => page.evaluate((n) => (window as unknown as { __host: Host }).__host.log.filter((l) => l[0] === n), name);

const test = base.extend<{ trouble: string[] }>({
  trouble: [async ({ page, baseURL }, use) => {
    const list: string[] = [];
    page.on('pageerror', (e) => list.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') list.push(`console: ${m.text()}`); });
    page.on('request', (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(baseURL as string) && u !== 'https://www.youtube.com/game_api/v1') list.push(`external request: ${u}`); });
    await page.route('https://www.youtube.com/game_api/v1', (r) => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
    await use(list);
    expect(list).toEqual([]);
  }, { auto: true }],
});
const tap = (page: Page, id: string): Promise<void> => page.locator(`[data-id="${id}"]`).first().tap();
const boot = async (page: Page): Promise<void> => { await page.goto('/'); await expect.poll(() => calls(page, 'gameReady')).toHaveLength(1); };

test('starts in the order YouTube requires and within five seconds', async ({ page }) => {
  const t0 = Date.now();
  await boot(page);
  expect(Date.now() - t0).toBeLessThan(5000);
  const log = await host(page, (h) => h.log);
  const order = log.map((l) => l[0]);
  expect(order.indexOf('firstFrameReady')).toBe(0);
  expect(order.indexOf('gameReady')).toBeGreaterThan(order.indexOf('loadData'));
  expect(order.indexOf('saveData')).toBe(-1);
  // The loading screen was visible for the first signal, and gone for the second.
  expect(log.find((l) => l[0] === 'firstFrameReady')?.[1]).toBe(true);
  expect(log.find((l) => l[0] === 'gameReady')?.[1]).toBe(true);
  expect(await calls(page, 'ad')).toEqual([]);
});

test('saves to the cloud, restores after a reload and reports the best population', async ({ page }) => {
  await boot(page);
  await tap(page, 'new-city');
  await page.locator('[data-id=city-name]').fill('Cloudton');
  await tap(page, 'found');
  await expect.poll(() => host(page, (h) => h.data)).toContain('Cloudton');
  const data = await host(page, (h) => h.data);
  expect(data.length * 2).toBeLessThan(500 * 1024);
  expect(await page.evaluate(() => Object.keys(localStorage).length + Object.keys(sessionStorage).length + document.cookie.length)).toBe(0);
  await page.addInitScript((d) => { (window as unknown as { __seed: string }).__seed = d; }, data);
  await page.reload();
  await expect(page.locator('[data-id=continue]')).toContainText('Cloudton');
});

test('sends a score that matches the save', async ({ page }) => {
  await page.addInitScript((d) => { (window as unknown as { __seed: string }).__seed = d; }, grownCity(14));
  await boot(page);
  await tap(page, 'continue');
  await page.evaluate(() => (window as unknown as { __host: Host }).__host.pause());
  await page.evaluate(() => (window as unknown as { __host: Host }).__host.resume());
  await page.locator('.speed button[aria-label="Speed 4x"]').tap();
  await expect.poll(() => calls(page, 'sendScore').then((c) => c.length), { timeout: 60_000 }).toBeGreaterThan(0);
  await page.evaluate(() => (window as unknown as { __host: Host }).__host.pause());
  await page.waitForTimeout(200);
  const best = Math.max(...(await calls(page, 'sendScore')).map((c) => c[1] as number));
  const saved = JSON.parse(await host(page, (h) => h.data)) as { city: { stats: { peakPopulation: number } } };
  expect(best).toBe(saved.city.stats.peakPopulation);
});

test('a host pause stops everything until the host resumes', async ({ page }) => {
  await page.addInitScript((d) => {
    (window as unknown as { __seed: string }).__seed = d;
    const w = window as unknown as { __draws: number };
    w.__draws = 0;
    for (const P of [WebGLRenderingContext, WebGL2RenderingContext]) { const f = P.prototype.drawArrays; P.prototype.drawArrays = function (...a) { w.__draws++; return f.apply(this, a); }; }
  }, grownCity(14));
  await boot(page);
  await tap(page, 'continue');
  await page.waitForTimeout(500);
  const clock = page.locator('.chip-time small');
  const draws = (): Promise<number> => page.evaluate(() => (window as unknown as { __draws: number }).__draws);
  expect(await draws()).toBeGreaterThan(0);
  const saves = (await calls(page, 'saveData')).length;
  await host(page, (h) => h.pause());
  await page.waitForTimeout(300);
  expect((await calls(page, 'saveData')).length).toBeGreaterThan(saves);
  const time = await clock.textContent();
  const drawn = await draws();
  const calm = (await host(page, (h) => h.log)).length;
  await page.waitForTimeout(7000);
  expect(await clock.textContent()).toBe(time);
  expect(await draws()).toBe(drawn);
  expect((await host(page, (h) => h.log)).length).toBe(calm);
  // Input is dead while paused.
  const b = await page.locator('.tool-build').boundingBox();
  if (b) await page.touchscreen.tap(b.x + 20, b.y + 20);
  await page.keyboard.press('b');
  await expect(page.locator('.drawer')).toBeHidden();
  await host(page, (h) => h.resume());
  await expect.poll(() => clock.textContent(), { timeout: 15_000 }).not.toBe(time);
  await page.locator('.tool-build').tap();
  await expect(page.locator('.drawer')).toBeVisible();
});

test('a save that cannot be loaded is never overwritten', async ({ page, trouble }) => {
  await page.addInitScript((d) => { Object.assign(window, { __seed: d, __failLoads: 3 }); }, grownCity(5));
  await boot(page);
  await expect(page.locator('[data-dialog=load]')).toContainText('has not been changed');
  await page.waitForTimeout(2500);
  expect(await calls(page, 'saveData')).toEqual([]);
  await tap(page, 'load-retry');
  await expect(page.locator('[data-id=continue]')).toContainText('Botville');
  // The failure itself is reported to YouTube's health log and the console.
  expect(await calls(page, 'logError')).toHaveLength(1);
  trouble.splice(0, trouble.length, ...trouble.filter((t) => !t.includes('offline')));
});

test('survives an empty viewport at start', async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => { const s = document.createElement('style'); s.id = 'zero'; s.textContent = '#map{width:0!important;height:0!important;inset:auto!important}'; document.head.append(s); }, { once: true }));
  await boot(page);
  await page.evaluate(() => document.getElementById('zero')?.remove());
  await expect.poll(async () => (await page.locator('#map canvas').boundingBox())?.width).toBe(390);
});
