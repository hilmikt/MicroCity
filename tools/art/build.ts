/**
 * Draws every sprite in the game and writes the texture atlases.
 *   npm run art
 * All artwork is original and produced by this code; there are no source images.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { BUILDINGS } from '../../src/data/buildings.ts';
import { MAPS } from '../../src/data/maps.ts';
import { homesFarmsShops } from './buildings1.ts';
import { industryAndServices } from './buildings2.ts';
import { Model, render, type Sprite } from './engine.ts';
import { ICONS, ICON_SIZE, iconPixels } from './icons.ts';
import { WHEEL_FRAMES, landmarkExtras, landmarks } from './landmarks.ts';
import { OUTLINE, SKINS, mix } from './palette.ts';
import { encodePng } from './png.ts';
import { terrainImage, worldSprites } from './world.ts';

const OUT = 'public/assets';
const PAGE = 2048;

interface Frame { name: string; w: number; h: number; px: Uint8ClampedArray; ax: number; ay: number }

function trim(name: string, s: Sprite, data: Uint8ClampedArray): Frame {
  let x0 = s.w; let y0 = s.h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (data[(y * s.w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) throw new Error(`${name} is empty`);
  const w = x1 - x0 + 1; const h = y1 - y0 + 1;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) px.set(data.subarray(((y + y0) * s.w + x0) * 4, ((y + y0) * s.w + x0 + w) * 4), y * w * 4);
  return { name, w, h, px, ax: s.ax - x0, ay: s.ay - y0 };
}

// A typing mistake in an icon should not surface after minutes of rendering.
for (const n of Object.keys(ICONS)) iconPixels(n);

const frames: Frame[] = [];
const smoke: Record<string, [number, number][]> = {};
const add = (name: string, s: Sprite): void => {
  frames.push(trim(name, s, s.rgba));
  if (s.lights) frames.push(trim(`${name}_n`, s, s.lights));
  if (s.smoke.length) smoke[name] = s.smoke;
};

const models = { ...homesFarmsShops, ...industryAndServices, ...landmarks };
for (const b of BUILDINGS) {
  const draw = models[b.sprite];
  if (!draw) throw new Error(`No artwork for ${b.sprite}`);
  for (let level = 1; level <= 3; level++) for (const rot of b.unique ? [0] : [0, 1]) {
    const m = new Model(b.size[0], b.size[1], rot === 1);
    draw(m, level);
    add(`${b.sprite}_${level}_${rot}`, render(m));
  }
}
for (const [name, sprite] of [...worldSprites(), ...landmarkExtras()]) add(name, sprite);

// Shelf packing with shared storage for identical images.
interface Placed { page: number; x: number; y: number }
const unique = new Map<string, Frame>();
const keyOf = new Map<Frame, string>();
for (const f of frames) { const k = `${f.w}x${f.h}:${Buffer.from(f.px.buffer).toString('base64')}`; keyOf.set(f, k); if (!unique.has(k)) unique.set(k, f); }
const placed = new Map<string, Placed>();
const pages: { shelves: { y: number; h: number; x: number }[]; bottom: number }[] = [];
for (const [k, f] of [...unique].sort((a, b) => b[1].h - a[1].h || b[1].w - a[1].w)) {
  const w = f.w + 2; const h = f.h + 2;
  let spot: Placed | undefined;
  for (let p = 0; p < pages.length && !spot; p++) {
    const page = pages[p]!;
    const shelf = page.shelves.filter((s) => s.h >= h && s.x + w <= PAGE).sort((a, b) => a.h - b.h)[0];
    if (shelf && (shelf.h <= h * 1.5 || page.bottom + h > PAGE)) { spot = { page: p, x: shelf.x + 1, y: shelf.y + 1 }; shelf.x += w; }
    else if (page.bottom + h <= PAGE) { page.shelves.push({ y: page.bottom, h, x: w }); spot = { page: p, x: 1, y: page.bottom + 1 }; page.bottom += h; }
  }
  if (!spot) { pages.push({ shelves: [{ y: 0, h, x: w }], bottom: h }); spot = { page: pages.length - 1, x: 1, y: 1 }; }
  placed.set(k, spot);
}

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (/\.png$/.test(f)) rmSync(`${OUT}/${f}`);
const sizes: string[] = [];
const write = (name: string, w: number, h: number, px: Uint8ClampedArray): void => { const png = encodePng(w, h, px); writeFileSync(`${OUT}/${name}`, png); sizes.push(`${name} ${w}x${h} ${(png.length / 1024).toFixed(0)} KiB`); };

const heights = pages.map((p) => Math.min(PAGE, p.bottom));
const canvases = heights.map((h) => new Uint8ClampedArray(PAGE * h * 4));
for (const [k, f] of unique) {
  const at = placed.get(k)!;
  const c = canvases[at.page]!;
  for (let y = 0; y < f.h; y++) c.set(f.px.subarray(y * f.w * 4, (y + 1) * f.w * 4), ((at.y + y) * PAGE + at.x) * 4);
}
canvases.forEach((c, i) => write(`city-${i}.png`, PAGE, heights[i]!, c));

const terrains = MAPS.map((map) => ({ id: map.id, image: terrainImage(map) }));
for (const { id, image } of terrains) write(`terrain-${id}.png`, image.w, image.h, image.rgba);
const terrain = terrains[0]!.image;

const names = Object.keys(ICONS);
const cols = 8;
const iw = cols * ICON_SIZE; const ih = Math.ceil(names.length / cols) * ICON_SIZE;
const sheet = new Uint8ClampedArray(iw * ih * 4);
names.forEach((n, i) => { const px = iconPixels(n); for (let y = 0; y < ICON_SIZE; y++) sheet.set(px.subarray(y * ICON_SIZE * 4, (y + 1) * ICON_SIZE * 4), ((Math.floor(i / cols) * ICON_SIZE + y) * iw + (i % cols) * ICON_SIZE) * 4); });
write('icons.png', iw, ih, sheet);

const tab = iconPixels('city');
const favicon = new Uint8ClampedArray(56 * 56 * 4);
for (let y = 0; y < 56; y++) for (let x = 0; x < 56; x++) { const q = ((y >> 2) * ICON_SIZE + (x >> 2)) * 4; favicon.set(tab.subarray(q, q + 4), (y * 56 + x) * 4); }
write('favicon.png', 56, 56, favicon);

/** Colour swaps per season, including the darkened and lightened versions that outlines use. */
const skins = Object.fromEntries(Object.entries(SKINS).map(([name, pairs]) => {
  const swap = new Map<number, number>();
  const tones: ((c: number) => number)[] = [(c) => c, (c) => mix(c, OUTLINE, 0.5), (c) => mix(c, OUTLINE, 0.28), (c) => mix(c, 0xffffff, 0.22)];
  for (const tone of tones) for (const [from, to] of pairs) from.forEach((c, i) => { if (!swap.has(tone(c))) swap.set(tone(c), tone(to[i] as number)); });
  return [name, [...swap].flat()];
}));

mkdirSync('src/generated', { recursive: true });
writeFileSync('src/generated/art.json', `${JSON.stringify({
  pages: heights.map((h, i) => ({ image: `city-${i}.png`, w: PAGE, h })),
  /** name: [page, x, y, width, height, anchorX, anchorY] */
  frames: Object.fromEntries(frames.map((f) => { const p = placed.get(keyOf.get(f)!)!; return [f.name, [p.page, p.x, p.y, f.w, f.h, f.ax, f.ay]]; })),
  smoke,
  /** season: [from, to, from, to, ...] */
  skins,
  wheelFrames: WHEEL_FRAMES,
  terrain: { w: terrain.w, h: terrain.h, ax: terrain.ax, ay: terrain.ay },
  icons: { size: ICON_SIZE, cols, rows: Math.ceil(names.length / cols), names },
})}\n`);
console.log(`${frames.length} frames, ${unique.size} unique\n${sizes.join('\n')}`);
