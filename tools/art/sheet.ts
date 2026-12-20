/** Renders chosen models to one enlarged contact sheet for visual review. */
import { writeFileSync } from 'node:fs';
import { homesFarmsShops } from './buildings1.ts';
import { industryAndServices } from './buildings2.ts';
import { landmarks } from './landmarks.ts';
import { buildingDef } from '../../src/data/buildings.ts';
import { Model, render } from './engine.ts';
import { encodePng } from './png.ts';

const [out = 'sheet.png', ids = '', levels = '123', scaleArg = '2', rot = '0'] = process.argv.slice(2);
const all = { ...homesFarmsShops, ...industryAndServices, ...landmarks };
const scale = Number(scaleArg);
const sprites = (ids === 'all' ? Object.keys(all) : ids.split(',')).flatMap((id) => [...levels].map((l) => {
  const [w, h] = buildingDef(id).size;
  const m = new Model(w, h, rot === '1');
  all[id]!(m, Number(l));
  return render(m);
}));
const maxW = 760;
let x = 4; let y = 4; let row = 0; const at: [number, number][] = [];
for (const s of sprites) { if (x + s.w > maxW) { x = 4; y += row + 6; row = 0; } at.push([x, y]); x += s.w + 6; row = Math.max(row, s.h); }
const W = maxW * scale; const H = (y + row + 4) * scale;
const px = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) px.set([98, 163, 82, 255], i * 4);
sprites.forEach((s, k) => { const [ox, oy] = at[k]!; for (let j = 0; j < s.h * scale; j++) for (let i = 0; i < s.w * scale; i++) { const q = (Math.floor(j / scale) * s.w + Math.floor(i / scale)) * 4; if (s.rgba[q + 3]) px.set(s.rgba.subarray(q, q + 4), ((oy * scale + j) * W + ox * scale + i) * 4); } });
writeFileSync(out, encodePng(W, H, px));
console.log(W, H);
