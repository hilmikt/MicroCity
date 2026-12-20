import { buildingDef } from '../../src/data/buildings.ts';
import { grownCity } from './fixtures.ts';
import { continueCity, expect, id, test } from './support.ts';

/** Shapes from the Playables requirement of 9:32 to 32:9, plus common devices. */
const SIZES = [[240, 853], [320, 568], [360, 640], [390, 844], [768, 1024], [600, 600], [844, 390], [667, 375], [1024, 768], [1280, 720], [1920, 1080], [1600, 450]] as const;
const save = grownCity(14, (c) => {
  c.state.treasury = 1_234_567;
  // The request with the longest name and the most buttons.
  const home = c.state.buildings.find((b) => b.def.includes('house'));
  const free = [...Array(400).keys()].find((t) => c.canPlace(buildingDef('founders_statue'), t % 20, Math.floor(t / 20), 0).ok) as number;
  c.build('founders_statue', free % 20, Math.floor(free / 20), 0);
  if (home) c.state.request = { id: 'clinic', building: home.id, hours: 47, x: home.x, y: home.y };
});

for (const [width, height] of SIZES) {
  test(`everything fits and stays tappable at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await continueCity(page, save);
    await page.evaluate(() => { window.microcity.game.clock.paused = true; });
    // The request pops in with a short animation.
    await page.waitForTimeout(400);
    /** Visible controls must be on screen, big enough and not covered by something else. */
    const audit = (): Promise<string[]> => page.evaluate(() => {
      const bad: string[] = [];
      const seen: { r: DOMRect; name: string }[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('#ui button, #ui input')) {
        const r = el.getBoundingClientRect();
        if (!r.width || el.closest('[inert]') || getComputedStyle(el).visibility === 'hidden') continue;
        const scroller = el.closest<HTMLElement>('.panel-body, .scroll, .dialog');
        const name = `${el.dataset['id'] ?? el.getAttribute('aria-label') ?? el.textContent}`.trim();
        if (scroller) { const s = scroller.getBoundingClientRect(); if (r.top < s.top || r.bottom > s.bottom) continue; }
        if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) bad.push(`${name} is off screen`);
        const min = innerWidth < 330 ? 34 : 44;
        if (r.width < min || r.height < 47) bad.push(`${name} is ${Math.round(r.width)}x${Math.round(r.height)}`);
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (at && !el.contains(at) && !at.closest('label')?.contains(el)) bad.push(`${name} is covered by ${at.className}`);
        if (!scroller) { for (const o of seen) if (r.left < o.r.right - 1 && r.right > o.r.left + 1 && r.top < o.r.bottom - 1 && r.bottom > o.r.top + 1) bad.push(`${name} overlaps ${o.name}`); seen.push({ r, name }); }
        if (el.scrollWidth > el.clientWidth + 1 && el.tagName === 'BUTTON') bad.push(`${name} text is cut off`);
      }
      for (const el of document.querySelectorAll<HTMLElement>('.chip-text')) if (el.offsetParent && el.scrollWidth > el.clientWidth + 1) bad.push(`HUD text cut off: ${el.textContent}`);
      const body = document.querySelector<HTMLElement>('.panel-body');
      if (body?.offsetParent && body.scrollWidth > body.clientWidth + 1) bad.push('panel scrolls sideways');
      return bad;
    });
    await expect.poll(audit, { message: 'city view', timeout: 5000 }).toEqual([]);
    for (const panel of ['build', 'economy', 'research', 'missions', 'overview'] as const) {
      await page.evaluate((p) => window.microcity.ui.show(p), panel);
      await expect.poll(audit, { message: panel, timeout: 5000 }).toEqual([]);
    }
    for (const tab of ['combos', 'achievements', 'missions']) {
      await page.evaluate((t) => { const { ui } = window.microcity; ui.tab.missions = t; ui.show('missions'); }, tab);
      await expect.poll(audit, { message: tab, timeout: 5000 }).toEqual([]);
    }
    await page.evaluate(() => { const { ui } = window.microcity; ui.tab.build = 'landmark'; ui.show('build'); });
    await expect.poll(audit, { message: 'landmarks', timeout: 5000 }).toEqual([]);
    await page.evaluate(() => { const { ui } = window.microcity; ui.tab.build = 'residential'; ui.close(); ui.requestTapped(); });
    await expect.poll(audit, { message: 'request', timeout: 5000 }).toEqual([]);
    await page.evaluate(() => { const { ui, game } = window.microcity; ui.close(); const b = game.city?.state.buildings[1]; if (b) ui.buildingTapped(b); });
    await expect.poll(audit, { message: 'building', timeout: 5000 }).toEqual([]);
    await page.evaluate(() => { const { ui, game } = window.microcity; ui.close(); const b = game.city?.state.buildings.find((o) => o.def === 'founders_statue'); if (b) ui.buildingTapped(b); });
    await expect.poll(audit, { message: 'landmark', timeout: 5000 }).toEqual([]);
    await page.evaluate(() => { const { ui } = window.microcity; ui.close(); ui.show('build'); });
    await page.locator(id('card-small_house')).click();
    await expect.poll(audit, { message: 'placing', timeout: 5000 }).toEqual([]);
    await page.evaluate(() => { const { ui, game } = window.microcity; game.setMode({ kind: 'road' }); ui.close(); });
    await expect.poll(audit, { message: 'roads', timeout: 5000 }).toEqual([]);
    await page.evaluate(() => { const { ui, game } = window.microcity; game.setMode({ kind: 'view' }); ui.dialogs.pause(); });
    for (const step of ['pause', 'settings', 'help', 'newCity', 'daily', 'legacy', 'menu'] as const) {
      await page.evaluate((s) => { const d = window.microcity.ui.dialogs; if (s !== 'pause' && s !== 'menu') d[s](); else if (s === 'menu') window.microcity.game.showMenu(); }, step);
      await expect.poll(audit, { message: step, timeout: 5000 }).toEqual([]);
    }
    await page.evaluate(() => { const { game, ui } = window.microcity; game.startChallenge('2026-12-20'); ui.show('missions'); });
    await expect.poll(audit, { message: 'challenge goals', timeout: 5000 }).toEqual([]);
    await page.evaluate(() => { const { game, ui } = window.microcity; ui.close(); if (game.city?.challenge) ui.dialogs.challengeDone(game.city.challenge, 2); });
    await expect.poll(audit, { message: 'challenge done', timeout: 5000 }).toEqual([]);
  });
}

test('rotating the device keeps the city, the camera spot and the open tool', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await continueCity(page, save);
  await page.locator('.tool-build').click();
  await page.locator(id('card-small_house')).click();
  const read = (): Promise<unknown> => page.evaluate(() => { const { game } = window.microcity; const m = game.scene.mode; return [m.kind, Math.round(game.scene.rig.x), Math.round(game.scene.rig.y), game.city?.state.buildings.length]; });
  const before = await read();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  expect(await read()).toEqual(before);
  const canvas = await page.locator('#map canvas').boundingBox();
  expect(canvas).toMatchObject({ x: 0, y: 0, width: 844, height: 390 });
});
