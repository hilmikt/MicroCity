/** Landmarks. Level 1 is the foundation, level 2 the rough building and level 3 the finished sight. */
import { Model, hash, noise, render, type Material, type Sprite } from './engine.ts';
import { LIT, R } from './palette.ts';
import {
  acUnit, bench, bush, car, crate, curtain, dirt, door, flowers, glow, hedge, lamp, lawn, paving, plain, roof, soft, tarmac, tree, wall,
} from './parts.ts';

type Draw = (m: Model, level: number) => void;

/** Poles and planks around something that is still being built. */
function scaffold(m: Model, x0: number, y0: number, x1: number, y1: number, h: number): void {
  const pole = soft('gold', 0.2);
  for (let x = x0; x <= x1; x += (x1 - x0) / 2) m.box(x, y1, 0, x + 0.8, y1 + 0.8, h + 2, pole);
  for (let y = y0; y <= y1; y += (y1 - y0) / 2) m.box(x1, y, 0, x1 + 0.8, y + 0.8, h + 2, pole);
  for (let z = 7; z < h; z += 7) m.box(x0, y1, z, x1 + 0.8, y1 + 1.6, z + 0.9, plain('wood', 0.8)).box(x1, y0, z, x1 + 1.6, y1 + 1.6, z + 0.9, plain('wood', 0.8));
}

// ---- Wheel --------------------------------------------------------------------

const WHEEL = { x: 48, y: 46, z: 64, r: 50, cabins: 12 } as const;
/** One step of the x axis is longer on screen than one step of height, so circles need squeezing. */
const SQUEEZE = Math.SQRT2 / 1.1547;

/** `turn` runs from 0 to 1 and carries every cabin to the place of the next one. */
function wheel(m: Model, turn: number): void {
  const { x: cx, y, z: cz, r, cabins } = WHEEL;
  const step = (Math.PI * 2) / cabins;
  const polar = (x: number, z: number): [number, number] => [Math.hypot((x - cx) * SQUEEZE, z - cz), Math.atan2(z - cz, (x - cx) * SQUEEZE) - turn * step];
  const metal = (tone: number): Material => ({
    ramp: R.white, outline: false,
    tex: (c) => {
      const [d, a] = polar(c.p[m.flip ? 1 : 0], c.p[2]);
      const k = ((a % (step / 3)) + step / 3) % (step / 3);
      // Bulbs sit on the rim, three for every cabin.
      return d > r - 2.4 && k < 0.05 ? { ramp: R.gold, flat: 5, glow: LIT[1] } : { tone };
    },
  });
  const frame = (x: number, z: number): boolean => {
    const [d, a] = polar(x, z);
    if (Math.abs(d - r) < 1.15 || Math.abs(d - r + 6) < 0.8 || d < 4) return true;
    const off = Math.abs(((((a + step / 2) % step) + step) % step) - step / 2);
    if (d < r && off * d < 0.75) return true;
    // Lattice between the two rims.
    const t = (d - r + 6) / 6;
    return t > 0 && t < 1 && Math.abs(((((a / step) * 2 - t) % 1) + 1) % 1) * step * 0.5 * d < 1;
  };
  const w = r / SQUEEZE + 2;
  m.plate(y - 5, cx - w, cz - r - 2, cx + w, cz + r + 2, frame, metal(-1.4));
  m.plate(y + 1, cx - w, cz - r - 2, cx + w, cz + r + 2, frame, metal(0.8));
  m.box(cx - 2.4, y - 6, cz - 3, cx + 2.4, y + 3, cz + 3, plain('gold', 0.4));
  for (let i = 0; i < cabins; i++) {
    const a = (i + turn) * step;
    const x = cx + (Math.cos(a) * r) / SQUEEZE;
    const z = cz + Math.sin(a) * r;
    m.box(x - 3, y - 4, z - 8, x + 3, y, z - 2.4, { ramp: R.red, tex: (c) => (c.face !== 'top' && c.v >= z - 5.6 && c.v < z - 3 ? { ramp: R.glass, flat: c.face === 'left' ? 4 : 3, glow: LIT[2] } : { tone: 0.5 }) });
    m.box(x - 3.4, y - 4.4, z - 2.4, x + 3.4, y + 0.4, z - 1.4, plain('white', 0.4));
  }
}
function wheelLegs(m: Model, h: number): void {
  const { x: cx, y } = WHEEL;
  for (const dy of [-9, 4]) for (const side of [-1, 1]) {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const z0 = (64 * i) / n;
      if (z0 >= h) break;
      const x = cx + side * 22 * (1 - (i + 0.5) / n);
      m.box(x - 1.4, y + dy, z0, x + 1.4, y + dy + 2.6, z0 + 64 / n + 0.4, soft('blue', dy > 0 ? 0.8 : 0));
    }
  }
}

function fairground(m: Model, lv: number): void {
  m.ground(paving('sand', 8, 0.3)).patch(0, 0, 96, 8, lawn()).patch(0, 0, 8, 96, lawn());
  m.box(20, 32, 0, 76, 58, 3, plain('concrete', 0.3));
  if (lv === 1) {
    wheelLegs(m, 26);
    for (const x of [26, 46, 66]) m.box(x, 40, 3, x + 6, 48, 8, plain('concrete', 0.5));
    crate(m, 14, 74, 0, 5);
    crate(m, 20, 78, 0, 4);
    m.box(60, 72, 0, 84, 76, 3, plain('metal', 0.4)).box(60, 78, 0, 84, 81, 3, plain('metal', 0.4));
    return;
  }
  wheelLegs(m, 64);
  if (lv === 2) {
    const { x: cx, y, z: cz, r } = WHEEL;
    m.box(cx - 2.4, y - 6, cz - 3, cx + 2.4, y + 3, cz + 3, plain('gold', 0.4));
    m.plate(y, cx - 40, 6, cx + 40, cz, (x, z) => { const d = Math.hypot((x - cx) * SQUEEZE, z - cz); const a = Math.atan2(z - cz, (x - cx) * SQUEEZE); return z < cz && (Math.abs(d - r) < 1.2 || (d < r && Math.abs(Math.sin(a * 6)) * d < 4.2)); }, soft('white', 0.4));
    crate(m, 16, 74, 0, 5);
    m.box(64, 72, 0, 84, 78, 4, plain('red', 0.4));
    return;
  }
  // Ticket booth, stalls and trees.
  m.box(14, 70, 0, 28, 82, 11, wall('cream', { base: 'red', win: { w: 4, h: 4, bottom: 4, lit: 1 } })).hip(12, 68, 11, 30, 84, 7, 7, { ramp: R.red, tex: (c) => ({ ramp: Math.floor((c.p[0] - c.p[1] + 300) / 4) % 2 ? R.white : R.red, tone: 0.4 }) });
  m.box(66, 72, 0, 82, 82, 9, wall('white', { base: 'blue', win: { w: 4, h: 4, bottom: 3, lit: 1 } })).hip(64, 70, 9, 84, 84, 6, 7, { ramp: R.blue, tex: (c) => ({ ramp: Math.floor((c.p[0] - c.p[1] + 300) / 4) % 2 ? R.white : R.blue, tone: 0.4 }) });
  m.patch(36, 84, 60, 92, flowers('pink'));
  for (const [x, y] of [[4, 14], [5, 40], [4, 66], [18, 4], [44, 4], [70, 4], [90, 5]] as const) tree(m, x, y, 0.75, hash(x, y) > 0.6 ? 'blossom' : 'leaf');
  bench(m, 36, 74);
  bench(m, 52, 74);
  for (const [x, y] of [[33, 66], [62, 66], [33, 90], [64, 90]] as const) lamp(m, x, y, 11);
}

// ---- Space center ---------------------------------------------------------------

/** Where the rocket stands, in model units. */
export const PAD = { x: 96, y: 88, z: 5 } as const;
export function rocket(m: Model, x: number, y: number, z: number): void {
  const skin: Material = { ramp: R.white, tex: (c) => (c.p[2] - z > 30 && c.p[2] - z < 34 ? { ramp: R.red, tone: 0.4 } : c.p[2] - z > 14 && c.p[2] - z < 16 ? { ramp: R.slate, tone: 0 } : { tone: 0.3 }) };
  for (const [dx, dy] of [[-6, 0], [6, 0], [0, -6], [0, 6]] as const) m.tube(x + dx, y + dy, z, z + 3, 2.6, 1.8, plain('slate')).tube(x + dx, y + dy, z + 3, z + 22, 2.4, 2.4, plain('orange', 0.5)).tube(x + dx, y + dy, z + 22, z + 29, 2.4, 0.3, plain('white', 0.4));
  m.tube(x, y, z, z + 4, 3.4, 2.6, plain('slate', -0.4)).tube(x, y, z + 4, z + 48, 4.6, 4.6, skin).tube(x, y, z + 48, z + 58, 4.6, 3, plain('white', 0.4)).tube(x, y, z + 58, z + 66, 3, 0.3, plain('red', 0.5));
}
function spaceport(m: Model, lv: number, withRocket: boolean): void {
  m.ground(lv === 1 ? dirt() : lawn('meadow')).patch(6, 6, 122, 122, tarmac()).patch(64, 56, 124, 120, paving('concrete', 10, 0.1));
  const stripe = soft('gold', 0.4);
  // Launch pad
  m.hip(76, 68, 0, 116, 108, 5, 5, plain('concrete', 0.5));
  m.tube(PAD.x, PAD.y, 5, 5.2, 12, 12, plain('slate', -0.4));
  for (let i = 0; i < 4; i++) m.patch(66 + i * 12, 114, 72 + i * 12, 116, stripe);
  // Assembly hall
  const h = [12, 64, 64][lv - 1] as number;
  m.box(10, 14, 0, 48, 50, h, lv === 1 ? plain('concrete', 0.2) : wall('white', { style: 'panel', base: 'slate', cornice: 'blue', roof: 'concrete' }));
  if (lv === 1) { scaffold(m, 10, 14, 48, 50, 34); crate(m, 60, 20, 0, 6); crate(m, 68, 24, 0, 5); m.box(60, 36, 0, 92, 41, 4, plain('metal', 0.4)).box(60, 44, 0, 92, 48, 4, plain('metal', 0.4)); return; }
  m.box(18, 50, 0, 40, 50.8, 54, { ramp: R.slate, tex: (c) => ({ tone: Math.floor(c.v) % 6 === 0 ? -0.8 : 0.3, ...(c.v > 48 ? { glow: LIT[0] } : {}) }) });
  m.box(48, 18, 40, 48.8, 34, 56, { ramp: R.blue, tex: (c) => { const u = c.u - 26; const v = c.v - 48; return Math.hypot(u, v) < 5 && !(Math.abs(u - v * 0.4) < 1) ? { ramp: R.white, tone: 1 } : { tone: 0.2 }; } });
  acUnit(m, 16, 20, h, 7);
  acUnit(m, 28, 20, h, 7);
  m.box(12, 52, 0, 12.8, 52.8, h + 8, soft('metal'));
  // Crawler way from the hall to the pad
  m.patch(22, 52, 36, 92, { ramp: R.soil, outline: false, tex: (c) => ({ tone: noise(c.u / 3, c.v / 3, 2) > 0.5 ? 0.6 : 0 }) }).patch(22, 82, 78, 94, { ramp: R.soil, outline: false, tex: (c) => ({ tone: noise(c.u / 3, c.v / 3, 2) > 0.5 ? 0.6 : 0 }) });
  // Service tower
  const gantry: Material = { ramp: R.red, tex: (c) => (c.face === 'top' ? {} : { ramp: (Math.floor(c.v) + c.u) % 5 === 0 || (Math.floor(c.v) - c.u + 200) % 5 === 0 || Math.floor(c.v) % 9 === 0 ? R.red : R.slate, tone: 0 }) };
  m.box(92, 70, 5, 100, 77, lv === 2 ? 40 : 74, gantry);
  if (lv === 2) return void scaffold(m, 88, 66, 104, 80, 44);
  for (const z of [28, 52]) m.box(94, 77, z, 98, 82, z + 2, plain('metal', 0.4));
  m.box(95.5, 73, 74, 96.5, 74, 86, soft('metal')).box(95, 72.5, 86, 97, 74.5, 88, glow('red', 0xff6a5a, 2));
  if (withRocket) rocket(m, PAD.x, PAD.y, PAD.z);
  // Mission control, dish and fuel
  m.box(60, 12, 0, 92, 32, 13, curtain('glass', { floor: 6, bay: 4, mullion: 'white', lit: 0.9, roof: 'white' })).box(58, 10, 13, 94, 34, 14.6, plain('white', 0.4));
  m.box(104, 20, 0, 110, 26, 9, plain('concrete', 0.4)).tube(107, 23, 9, 17, 2, 10, plain('white', 0.3)).tube(107, 23, 12, 21, 0.5, 0.5, soft('red'));
  for (const y of [88, 104]) m.blob(17, y + 4, 8, 7, 8, { ramp: R.white, tex: (c) => ({ tone: Math.abs(c.p[2] - 8) < 1 ? -1 : 0.3 }) }).box(12, y - 1, 0, 22, y + 9, 2, plain('concrete'));
  car(m, 62, 42, 'x', 'white');
  car(m, 78, 42, 'x', 'blue');
  car(m, 94, 42, 'x', 'red');
  for (const [x, y] of [[4, 4], [58, 4], [100, 5], [122, 10], [123, 46], [4, 64], [5, 122], [60, 122]] as const) tree(m, x, y, 0.85);
  for (const [x, y] of [[70, 62], [118, 62], [70, 112], [118, 112]] as const) m.box(x, y, 0, x + 1.4, y + 1.4, 22, plain('metal')).box(x - 1, y - 1, 22, x + 2.4, y + 2.4, 24.6, glow('white', 0xffffff, 1.6));
}

// ---- All landmarks ----------------------------------------------------------------

export const landmarks: Record<string, Draw> = {
  founders_statue(m, lv) {
    m.ground(paving('sand', 5, 0.2));
    for (const [x0, y0, x1, y1] of [[1, 1, 8, 8], [24, 1, 31, 8], [1, 24, 8, 31], [24, 24, 31, 31]] as const) { m.patch(x0, y0, x1, y1, lv > 2 ? flowers((x0 + y0) % 3 ? 'red' : 'gold') : lawn()); if (lv > 1) hedge(m, x0, y0, x1, y0 + 1.2, 2.2); }
    m.box(8, 8, 0, 24, 24, 2, plain('concrete', 0.3));
    if (lv === 1) { m.box(11, 11, 2, 21, 21, 6, plain('rock', 0.4)); scaffold(m, 7, 7, 24, 24, 14); crate(m, 3, 26, 0, 3); return; }
    m.box(10, 10, 2, 22, 22, 4, plain('concrete', 0.5)).box(11.5, 11.5, 4, 20.5, 20.5, 17, { ramp: R.cream, tex: (c) => (c.face !== 'top' && c.v > 8 && c.v < 14 && c.u > c.u0 + 1.6 && c.u < c.u1 - 2 ? { ramp: R.gold, tone: Math.floor(c.v) % 2 ? 0 : 0.8 } : { tone: 0 }) }).box(10.5, 10.5, 17, 21.5, 21.5, 19, plain('cream', 0.6));
    if (lv === 2) { m.hip(12, 12, 19, 20, 20, 17, 2.4, { ramp: R.white, tex: (c) => ({ tone: Math.floor(c.p[0] - c.p[1]) % 3 === 0 ? -0.8 : 0.2 }) }).box(12, 12, 24, 20.4, 20.4, 25, soft('red')); return; }
    const bronze = plain('gold', -0.2);
    // A founder in a long coat, one hand on a walking stick and one pointing at the horizon.
    m.box(13.6, 14.4, 19, 18.4, 17.6, 25, plain('gold', -1.2)).hip(12.4, 13.4, 23, 19.6, 18.6, 12, 1.4, bronze).box(13, 14, 32, 19, 18, 36, plain('gold', 0.2));
    m.tube(16, 16, 36, 41, 2.2, 2.2, plain('gold', 0.6)).tube(16, 16, 41, 42, 3.8, 3.8, plain('gold', -0.9)).tube(16, 16, 42, 46, 2.3, 2.3, plain('gold', -0.6));
    m.box(19, 15, 33, 27, 17, 35, plain('gold', 0.7)).box(11, 17, 26, 13, 19, 34, bronze).box(11, 19, 19, 12, 20, 28, plain('gold', -1.6));
    for (const [x, y] of [[9, 27], [27, 9]] as const) lamp(m, x, y, 10);
  },

  clock_tower(m, lv) {
    m.ground(paving('cream', 6, -0.2)).patch(0, 0, 32, 4, lawn()).patch(0, 0, 4, 32, lawn());
    const stone = (o = {}): Material => wall('brick', { style: 'brick', base: 'concrete', cornice: 'cream', ...o });
    m.box(6, 6, 0, 26, 26, 14, stone({ win: { w: 3, h: 5, gx: 4, bottom: 5, lit: 0.8, faces: 'right' } }));
    door(m, 'y', 26, 13, 6, 10, 'wood', true);
    if (lv === 1) { m.box(8, 8, 14, 24, 24, 17, plain('concrete')); scaffold(m, 6, 6, 27, 27, 24); return; }
    m.box(9, 9, 14, 23, 23, 50, stone({ win: { w: 2, h: 6, gx: 3, gz: 6, bottom: 5, margin: 3, lit: 0.5, frame: 'cream' } }));
    if (lv === 2) { scaffold(m, 7, 7, 25, 25, 52); return; }
    m.box(7.5, 7.5, 50, 24.5, 24.5, 52, plain('cream', 0.5));
    const face: Material = {
      ramp: R.cream,
      tex: (c) => {
        if (c.face === 'top') return { tone: 0 };
        const u = c.p[c.face === 'left' ? 0 : 1] - 16;
        const v = c.p[2] - 60;
        const d = Math.hypot(u * 1.15, v);
        if (d > 7.2) return { ramp: R.brick, tone: 0 };
        if (d > 5.9) return { ramp: R.gold, tone: 0.6 };
        // Ten past ten, as on every clock in a shop window.
        const hand = (a: number, l: number): boolean => { const t = u * Math.sin(a) + v * Math.cos(a); return t > -0.5 && t < l && Math.abs(u * Math.cos(a) - v * Math.sin(a)) < 0.75; };
        return hand(-1, 3.6) || hand(1.05, 5) ? { ramp: R.slate, flat: 0, glow: 0x5a4a3a } : { ramp: R.white, flat: 5, glow: 0xfff3c9 };
      },
    };
    m.box(8.5, 8.5, 52, 23.5, 23.5, 68, face).box(7.5, 7.5, 68, 24.5, 24.5, 70, plain('cream', 0.5));
    m.hip(8, 8, 70, 24, 24, 16, 6.6, roof('teal')).box(14.4, 14.4, 86, 17.6, 17.6, 90, plain('gold', 0.4)).hip(14, 14, 90, 18, 18, 6, 1.8, plain('gold', 0.6)).box(15.6, 15.6, 96, 16.4, 16.4, 101, soft('gold', 0.8));
    bush(m, 29, 4, 2);
    bush(m, 4, 29, 2, 'blossom');
    lamp(m, 29, 29, 11);
  },

  lighthouse(m, lv) {
    m.ground({ ramp: R.sand, tex: (c) => ({ tone: -0.2 + (hash(c.u, c.v, 3) > 0.92 ? 0.8 : 0) }) });
    const stone: Material = { ramp: R.rock, tex: (c) => ({ tone: noise(c.p[0] / 3, (c.p[1] + c.p[2]) / 3, 4) > 0.6 ? 0.7 : -0.2 }) };
    m.hip(5, 5, 0, 27, 25, 4, 2, stone).blob(26, 24, 1, 4, 3.4, stone).blob(6, 26, 1, 3.4, 3, stone).blob(28, 10, 1, 3, 3, stone);
    const tower: Material = { ramp: R.white, tex: (c) => {
      const z = c.p[2];
      const side = c.p[0] - c.p[1];
      if (c.face !== 'top' && z > 12 && Math.abs(side) < 1.4 && z % 14 > 8 && z % 14 < 12) return { ramp: R.glass, flat: 2, glow: LIT[0] };
      return { ramp: Math.floor((z - 4) / 10) % 2 ? R.red : R.white, tone: 0.2 };
    } };
    const top = [18, 40, 56][lv - 1] as number;
    m.tube(15, 14, 4, top, 6.6, 6.6 - (top - 4) * 0.045, tower);
    if (lv < 3) { scaffold(m, 7, 6, 24, 23, top); return; }
    m.tube(15, 14, 56, 58, 6.4, 6.4, plain('slate')).tube(15, 14, 58, 65, 3.6, 3.6, { ramp: R.gold, tex: (c) => ({ flat: Math.floor(c.p[0] - c.p[1]) % 3 === 0 ? 2 : 5, glow: 0xfff6cc }) }).tube(15, 14, 65, 70, 5, 0.6, plain('red', 0.4)).box(14.6, 13.6, 70, 15.4, 14.4, 74, soft('slate'));
    m.box(18, 17, 4, 27, 25, 10, wall('white', { base: 'red', win: { w: 3, h: 3, bottom: 2, lit: 1 } })).gable(17, 16, 10, 28, 26, 5, 'x', roof('red'), plain('white'));
  },

  glass_garden(m, lv) {
    m.ground(lawn()).patch(26, 0, 38, 64, paving('sand', 5, 0.2)).patch(0, 26, 64, 38, paving('sand', 5, 0.2));
    // Leaves show through the panes; white bars hold them.
    const pane = (bar: (c: { p: readonly number[] }) => boolean): Material => ({
      ramp: R.glass,
      tex: (c) => {
        if (bar(c)) return { ramp: R.white, flat: c.face === 'right' ? 3 : 5 };
        const g = noise(c.p[0] / 4, (c.p[1] + c.p[2] * 1.3) / 4, 8);
        return g > 0.56 ? { ramp: R.green, tone: 0.9, glow: 0xbfe39a } : { tone: g < 0.2 ? 1.8 : 1, glow: 0xd9f0c0 };
      },
    });
    const grid = (c: { p: readonly number[] }): boolean => Math.floor(c.p[0] as number) % 6 === 0 || Math.floor(c.p[1] as number) % 6 === 0 || Math.floor(c.p[2] as number) % 7 === 0;
    for (const [x0, y0, x1, y1] of [[3, 3, 23, 12], [41, 3, 61, 12], [3, 52, 23, 61], [41, 52, 61, 61]] as const) m.patch(x0, y0, x1, y1, flowers(['red', 'gold', 'pink', 'purple'][(x0 + y0) % 4] as 'red'));
    m.box(8, 22, 0, 56, 42, 3, plain('concrete', 0.4)).tube(32, 32, 0, 3.4, 18, 18, plain('concrete', 0.5));
    if (lv === 1) { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; m.box(32 + Math.cos(a) * 16 - 0.6, 32 + Math.sin(a) * 16 - 0.6, 3, 32 + Math.cos(a) * 16 + 0.6, 32 + Math.sin(a) * 16 + 0.6, 12, soft('white')); } m.patch(22, 22, 42, 42, dirt()); crate(m, 46, 46, 0, 4); crate(m, 12, 46, 0, 4); return; }
    m.box(8, 23, 3, 20, 41, 12, pane(grid)).gable(8, 23, 12, 20, 41, 7, 'x', pane(grid), pane(grid)).box(44, 23, 3, 56, 41, 12, pane(grid)).gable(44, 23, 12, 56, 41, 7, 'x', pane(grid), pane(grid));
    const ribs = (c: { p: readonly number[] }): boolean => { const a = Math.atan2((c.p[1] as number) - 32, (c.p[0] as number) - 32); return Math.abs(Math.sin(a * 8)) < 0.13 || Math.floor((c.p[2] as number) + 0.5) % 8 === 0; };
    m.tube(32, 32, 3, 14, 16, 16, pane(ribs));
    if (lv === 2) { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; for (let k = 0; k < 5; k++) m.box(32 + Math.cos(a) * (16 - k * 2.2) - 0.6, 32 + Math.sin(a) * (16 - k * 2.2) - 0.6, 14 + k * 3.4, 32 + Math.cos(a) * (16 - k * 2.2) + 0.6, 32 + Math.sin(a) * (16 - k * 2.2) + 0.6, 18 + k * 3.4, soft('white')); } return; }
    m.blob(32, 32, 14, 16, 22, pane(ribs)).tube(32, 32, 35, 39, 3, 3, plain('white', 0.4)).blob(32, 32, 39, 3, 2.4, plain('gold', 0.5));
    m.box(28, 46, 0, 36, 50, 9, pane(grid)).gable(27, 45, 9, 37, 51, 4, 'y', plain('white', 0.4));
    for (const [x, y, kind] of [[6, 18, 'leaf'], [58, 18, 'blossom'], [6, 47, 'blossom'], [58, 47, 'leaf'], [22, 58, 'leaf'], [43, 8, 'leaf']] as const) tree(m, x, y, 0.65, kind);
    for (const [x, y] of [[24, 60], [40, 60], [60, 25], [60, 39]] as const) lamp(m, x, y, 9);
  },

  sky_wheel(m, lv) { fairground(m, lv); if (lv === 3) wheel(m, 0); },
  space_center(m, lv) { spaceport(m, lv, true); },
};

/** Pictures used only while something moves. */
export const WHEEL_FRAMES = 6;
export function landmarkExtras(): [name: string, sprite: Sprite][] {
  const out: [string, Sprite][] = [];
  for (const rot of [0, 1]) {
    for (let f = 1; f < WHEEL_FRAMES; f++) { const m = new Model(3, 3, rot === 1); fairground(m, 3); wheel(m, f / WHEEL_FRAMES); out.push([`sky_wheel_3_${rot}_f${f}`, render(m)]); }
    const m = new Model(4, 4, rot === 1);
    spaceport(m, 3, false);
    out.push([`space_center_3_${rot}_empty`, render(m)]);
  }
  const r = new Model(1, 1);
  rocket(r, 16, 16, 0);
  out.push(['rocket', render(r)]);
  return out;
}
