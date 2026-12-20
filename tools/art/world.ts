/** Roads, nature, traffic, people, construction sites and the baked terrain. */
import type { WorldMap } from '../../src/data/maps.ts';
import { MAP_SIZE, zoneIdAt } from '../../src/data/world.ts';
import type { Terrain } from '../../src/data/types.ts';
import { Model, TILE, hash, noise, render, type Material, type Sprite } from './engine.ts';
import { R, SNOW, mix, type Ramp, type RampName } from './palette.ts';
import { bush, dirt, glow, pine, plain, soft, tree } from './parts.ts';

type Entry = [name: string, sprite: Sprite];

// ---- Roads ------------------------------------------------------------------

/** Neighbour bits: 1 = y-1, 2 = x+1, 4 = y+1, 8 = x-1. */
function roadSurface(mask: number): Material {
  const EDGE = 6;
  const arms = [1, 2, 4, 8].filter((b) => mask & b).length;
  return {
    ramp: R.asphalt, outline: false,
    tex: ({ u, v }) => {
      const midU = u >= EDGE && u < TILE - EDGE;
      const midV = v >= EDGE && v < TILE - EDGE;
      const open = (midU && midV) || (midU && v < EDGE && mask & 1) || (midU && v >= TILE - EDGE && mask & 4) || (midV && u >= TILE - EDGE && mask & 2) || (midV && u < EDGE && mask & 8);
      if (!open) {
        const kerb = (midU && ((v === EDGE - 1 && !(mask & 1)) || (v === TILE - EDGE && !(mask & 4)))) || (midV && ((u === EDGE - 1 && !(mask & 8)) || (u === TILE - EDGE && !(mask & 2))))
          || ((u === EDGE - 1 || u === TILE - EDGE) && ((v < EDGE && mask & 1) || (v >= TILE - EDGE && mask & 4))) || ((v === EDGE - 1 || v === TILE - EDGE) && ((u < EDGE && mask & 8) || (u >= TILE - EDGE && mask & 2)));
        return { ramp: R.concrete, flat: kerb ? 5 : u % 4 === 0 || v % 4 === 0 ? 3 : 4 };
      }
      const grain = hash(u, v, mask) > 0.95 ? 1 : 0;
      const straightX = mask === 10 || mask === 8 || mask === 2;
      const straightY = mask === 5 || mask === 1 || mask === 4;
      if ((straightX && (v === 15 || v === 16) && u % 10 >= 2 && u % 10 < 7) || (straightY && (u === 15 || u === 16) && v % 10 >= 2 && v % 10 < 7)) return { ramp: R.gold, flat: 4 };
      if (arms >= 3) {
        const zebraV = midU && ((mask & 1 && v >= 1 && v < 5) || (mask & 4 && v >= TILE - 5 && v < TILE - 1)) && u % 4 < 2;
        const zebraU = midV && ((mask & 8 && u >= 1 && u < 5) || (mask & 2 && u >= TILE - 5 && u < TILE - 1)) && v % 4 < 2;
        if (zebraV || zebraU) return { ramp: R.white, flat: 4 };
      }
      return { flat: 2 + grain };
    },
  };
}

/** A road tile over water: deck, parapets on the closed sides and a pier below. */
function bridge(m: Model, mask: number): void {
  m.drop = 11;
  m.ground(roadSurface(mask));
  const girder: Material = { ramp: R.concrete, outline: false, tex: (c) => ({ flat: c.v >= -2 ? 4 : c.v === -6 ? 1 : c.u % 8 === 0 ? 1 : 2 }) };
  const pier: Material = { ramp: R.concrete, outline: false, tex: (c) => ({ flat: (c.face === 'left' ? 2 : 1) - (c.v < -9 ? 1 : 0) }) };
  const rail: Material = { ramp: R.white, outline: false, tex: (c) => ({ flat: c.face === 'top' ? 5 : c.u % 4 === 0 || c.v >= 2 ? 3 : 1 }) };
  if (!(mask & 4)) m.box(0, 31, -6, 32, 32, -0.01, girder).box(12, 30.5, -11, 20, 32, -6, pier).box(0, 30.4, 0, 32, 31.6, 3, rail);
  if (!(mask & 2)) m.box(31, 0, -6, 32, 32, -0.01, girder).box(30.5, 12, -11, 32, 20, -6, pier).box(30.4, 0, 0, 31.6, 32, 3, rail);
  if (!(mask & 1)) m.box(0, 0.4, 0, 32, 1.6, 3, rail);
  if (!(mask & 8)) m.box(0.4, 0, 0, 1.6, 32, 3, rail);
}

// ---- Plants of warmer places --------------------------------------------------

function palm(m: Model, x: number, y: number, s: number, lean = 1): void {
  const top = 17 * s;
  for (let i = 0; i < 6; i++) { const t = i / 6; m.tube(x + lean * t * t * 4, y - lean * t * t * 2, top * t, top * (t + 1 / 6) + 0.3, (1.5 - t * 0.5) * s, (1.3 - t * 0.5) * s, plain('wood', i % 2 ? 0.7 : 0)); }
  const cx = x + lean * 3.4;
  const cy = y - lean * 1.7;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    for (const [d, drop, r] of [[2, 0, 2], [4.4, 0.6, 1.8], [6.6, 2.6, 1.4], [8, 5, 0.9]] as const) m.blob(cx + Math.cos(a) * d * s, cy + Math.sin(a) * d * s, top + (1.6 - drop) * s, r * s, 0.9 * s, plain(i % 2 ? 'leaf' : 'green', 0.5 - drop * 0.1));
  }
  m.blob(cx + 1, cy + 1, top - 0.6, 1.1 * s, 1.1 * s, plain('wood', 0.2)).blob(cx - 0.6, cy + 1.4, top - 0.8, 1 * s, 1 * s, plain('wood', 0.4));
}
const cactusSkin: Material = { ramp: R.green, tex: (c) => ({ tone: Math.floor(c.p[0] - c.p[1]) % 2 ? -0.5 : 0.3 }) };
function cactus(m: Model, x: number, y: number, s: number, arms = 2): void {
  m.tube(x, y, 0, 15 * s, 2 * s, 1.9 * s, cactusSkin).blob(x, y, 15 * s, 1.9 * s, 1.8 * s, cactusSkin);
  if (arms > 0) m.box(x, y + 1, 6 * s, x + 1.4 * s, y + 5 * s, 7.8 * s, cactusSkin).tube(x + 0.6, y + 5 * s, 6 * s, 11 * s, 1.2 * s, 1.1 * s, cactusSkin).blob(x + 0.6, y + 5 * s, 11 * s, 1.1 * s, 1.1 * s, cactusSkin);
  if (arms > 1) m.box(x, y - 5 * s, 8 * s, x + 1.4 * s, y, 9.8 * s, cactusSkin).tube(x + 0.6, y - 5 * s, 8 * s, 13 * s, 1.2 * s, 1.1 * s, cactusSkin).blob(x + 0.6, y - 5 * s, 13 * s, 1.1 * s, 1.1 * s, cactusSkin);
}
function barrel(m: Model, x: number, y: number, r: number): void { m.blob(x, y, r * 0.8, r, r, cactusSkin).blob(x, y, r * 1.8, r * 0.35, r * 0.3, plain('pink', 0.8)); }

// ---- Traffic and people -----------------------------------------------------

const DIRS = ['e', 's', 'w', 'n'] as const;

/** A car whose centre sits at the middle of its one-tile canvas. */
function vehicle(m: Model, dir: (typeof DIRS)[number], kind: 'car' | 'taxi' | 'van' | 'bus', body: RampName): void {
  const L = kind === 'bus' ? 18 : kind === 'van' ? 12 : 10;
  const W = kind === 'bus' ? 6 : 5;
  const forward = dir === 'e' || dir === 's';
  // Build along x facing +x, then place each box for the real direction.
  const put = (a0: number, b0: number, z0: number, a1: number, b1: number, z1: number, mat: Material): void => {
    const p0 = forward ? a0 : L - a1;
    const p1 = forward ? a1 : L - a0;
    const x = 16 - L / 2;
    const y = 16 - W / 2;
    if (dir === 'e' || dir === 'w') m.box(x + p0, y + b0, z0, x + p1, y + b1, z1, mat);
    else m.box(y + b0, x + p0, z0, y + b1, x + p1, z1, mat);
  };
  const tyre = soft('slate', -2.4);
  for (const a of kind === 'bus' ? [2, 13] : [1, L - 3]) put(a, -0.2, 0, a + 2.4, W + 0.2, 1.8, tyre);
  const glassy = (top: number, from: number, to: number, post: number): Material => ({
    ramp: R[body],
    tex: (c) => (c.face === 'top' ? { tone: top } : c.v >= from && c.v < to && (c.u - Math.floor(c.u0)) % post !== post - 1 ? { ramp: R.glass, flat: c.face === 'left' ? 3 : 2, glow: 0xffe2a0 } : { tone: 0.3 }),
  });
  if (kind === 'bus') put(0, 0, 1.2, L, W, 8.4, glassy(0.6, 4, 7, 4));
  else if (kind === 'van') { put(0, 0, 1, 8, W, 7.6, plain('white', 0.3)); put(8, 0.2, 1, L, W - 0.2, 5.6, glassy(0.6, 3, 5, 9)); }
  else {
    put(0, 0, 1, L, W, 3.4, plain(body, 0.4));
    put(2, 0.4, 3.4, 7, W - 0.4, 5.6, { ramp: R[body], tex: (c) => (c.face === 'top' ? { tone: 0.7 } : { ramp: R.glass, flat: c.face === 'left' ? 3 : 2 }) });
    if (kind === 'taxi') put(4, 1.8, 5.6, 5.4, 3.2, 6.8, glow('white', 0xfff0bd));
  }
  put(L - 0.3, 0.4, 1.8, L + 0.2, 1.6, 3, { ...glow('gold', 0xfff6cc), outline: false });
  put(L - 0.3, W - 1.6, 1.8, L + 0.2, W - 0.4, 3, { ...glow('gold', 0xfff6cc), outline: false });
  put(-0.2, 0.4, 1.8, 0.3, W - 0.4, 2.8, { ...glow('red', 0xff5a4a, 0), outline: false });
}

const OUTFITS: readonly [RampName, RampName, RampName][] = [
  ['red', 'slate', 'wood'], ['blue', 'soil', 'gold'], ['gold', 'blue', 'slate'], ['teal', 'slate', 'orange'], ['pink', 'purple', 'wood'], ['white', 'teal', 'slate'],
];
function person(m: Model, axis: 'x' | 'y', frame: number, [shirt, trousers, hair]: readonly [RampName, RampName, RampName]): void {
  const s = frame === 0 ? 0 : frame === 1 ? 0.9 : -0.9;
  const leg = (side: number, shift: number): void => {
    const [a, b] = axis === 'x' ? [shift, side] : [side, shift];
    m.box(16 + a - 0.55, 16 + b - 0.55, 0, 16 + a + 0.55, 16 + b + 0.55, 3, soft(trousers, 0.4));
  };
  leg(-0.65, s);
  leg(0.65, -s);
  m.box(14.8, 14.8, 3, 17.2, 17.2, 6.4, soft(shirt, 0.8));
  m.box(15, 15, 6.4, 17, 17, 8.4, { ramp: R.skin, outline: false, tex: (c) => (c.face === 'top' || c.v >= 8 ? { ramp: R[hair], tone: 0.3 } : { tone: 0.8 }) });
}

/** Small four-legged animal walking along an axis. The picture is centred on the tile. */
function critter(m: Model, axis: 'x' | 'y', frame: number, coat: RampName, o: { long: number; leg: number; tail: 'up' | 'flat'; ears: RampName; sit?: boolean }): void {
  const put = (a0: number, b0: number, z0: number, a1: number, b1: number, z1: number, mat: Material): void => {
    if (axis === 'x') m.box(16 + a0, 16 + b0, z0, 16 + a1, 16 + b1, z1, mat); else m.box(16 + b0, 16 + a0, z0, 16 + b1, 16 + a1, z1, mat);
  };
  const L = o.long / 2;
  const fur = soft(coat, 0.6);
  const s = frame === 0 ? 0 : 0.7;
  if (o.sit) {
    put(-L, -1, 0, L * 0.5, 1, o.leg + 2.2, fur);
    put(L * 0.2, -0.9, 0, L * 0.8, 0.9, o.leg + 3, fur);
  } else {
    for (const [a, d] of [[-L + 0.2, s], [L - 1, -s]] as const) for (const b of [-0.9, 0.3]) put(a + (b < 0 ? d : -d), b, 0, a + 0.8 + (b < 0 ? d : -d), b + 0.6, o.leg, soft(coat, -0.4));
    put(-L, -1, o.leg, L, 1, o.leg + 2, fur);
  }
  const hz = o.leg + (o.sit ? 2.6 : 1.4);
  const ha = o.sit ? L * 0.1 : L - 0.6;
  put(ha, -1.1, hz, ha + 2.2, 1.1, hz + 2.2, fur);
  put(ha + 0.2, -1.1, hz + 2.2, ha + 0.9, -0.4, hz + 3.1, soft(o.ears, 0.2));
  put(ha + 0.2, 0.4, hz + 2.2, ha + 0.9, 1.1, hz + 3.1, soft(o.ears, 0.2));
  if (o.tail === 'up') put(-L - 0.6, -0.3, o.leg + 1, -L + 0.1, 0.4, o.leg + 4 + (frame ? 0.8 : 0), fur);
  else put(-L - 1.6, -0.3 + (frame ? 0.5 : 0), o.leg + 1.2, -L, 0.4 + (frame ? 0.5 : 0), o.leg + 2, fur);
}

/** A pedestrian's umbrella: a shallow dome on a stick. */
function umbrella(m: Model, colour: RampName): void {
  m.box(17, 15.8, 4, 17.4, 16.2, 10, soft('slate'));
  m.tube(16.6, 16, 9.4, 12, 4.2, 0.5, plain(colour, 0.7));
}

// ---- Construction -----------------------------------------------------------

function site(m: Model, n: number, stage: number): void {
  const S = n * TILE;
  const a = 4;
  const b = S - 5;
  m.ground(dirt());
  m.box(a, a, 0, b, b, 1.6, { ramp: R.concrete, tex: (c) => (c.face !== 'top' ? {} : { tone: c.u % 13 === 5 || c.v % 13 === 5 ? -1 : noise(c.u / 7, c.v / 7, 6) > 0.6 ? 0.3 : -0.5 }) });
  const floors = [0, 1, n === 1 ? 2 : 3][stage] as number;
  const H = 9;
  const step = n === 1 ? 10 : 13;
  for (let f = 0; f < floors; f++) {
    const z = 1.6 + f * H;
    for (let x = a + 1; x <= b - 2; x += step) for (let y = a + 1; y <= b - 2; y += step) m.box(x, y, z, x + 1.6, y + 1.6, z + H - 1.2, soft('concrete', -0.2));
    m.box(a, a, z + H - 1.2, b, b, z + H, { ramp: R.wood, tex: (c) => (c.face !== 'top' ? { tone: 0.4 } : { tone: (c.v % 4 === 0 ? -1.2 : hash(Math.floor(c.v / 4), Math.floor((c.u + Math.floor(c.v / 4) * 5) / 12), 2) > 0.6 ? 0.8 : 0) }) });
  }
  // Columns rising out of the top deck, plus loose materials.
  const deck = 1.6 + floors * H;
  if (stage < 2) for (let x = a + 1; x <= b - 2; x += step) for (let y = a + 1; y <= b - 2; y += step) m.box(x, y, deck, x + 1.6, y + 1.6, deck + 5, soft('concrete', -0.2)).box(x + 0.4, y + 0.4, deck + 5, x + 1, y + 1, deck + 7, soft('orange', -1));
  else {
    for (let y = a + 3; y < b - 3; y += 6) m.box(a + 2, y, deck, b - 2, y + 1, deck + 1.4, plain('wood', 0.9));
    m.box(a, a, deck, b, a + 1.6, deck + 6, plain('brick', 0.2)).box(a, a, deck, a + 1.6, b, deck + 6, plain('brick', 0.2));
  }
  if (n > 1) { m.box(S * 0.55, S * 0.4, deck, S * 0.55 + 8, S * 0.4 + 6, deck + 3.4, plain('brick', 0.5)).box(S * 0.3, S * 0.6, deck, S * 0.3 + 12, S * 0.6 + 4, deck + 2.4, plain('metal', 0.5)); }
  if (stage > 0) {
    const top = 1.6 + floors * H;
    const pole = soft('gold', 0.2);
    for (let x = a; x <= b; x += 8) m.box(x, b + 1.6, 0, x + 0.8, b + 2.4, top + 3, pole);
    for (let z = 6; z < top + 2; z += 6) m.box(a, b + 1.6, z, b, b + 2.4, z + 0.8, pole);
  }
  m.box(2, S - 2, 0, 9, S - 1.2, 4, { ramp: R.orange, tex: (c) => ({ ramp: Math.floor((c.u + c.v) / 2) % 2 ? R.white : R.orange, tone: 0.6 }) });
  m.box(S - 10, 3, 0, S - 5, 8, 3.5, plain('wood', 0.5)).box(S - 3, 12, 0, S - 1.4, 20, 3, plain('brick', 0.4));
  if (n > 1) {
    const h = 26 + n * 9 + stage * 5;
    const c = soft('gold', 0.3);
    m.box(6, 6, 0, 8.4, 8.4, h, { ...c, tex: (k) => ({ tone: (Math.floor(k.v) + k.u) % 3 === 0 ? -1.4 : 0.4 }) });
    m.box(1, 6.4, h, n * 20, 8, h + 2, { ...c, tex: (k) => ({ tone: k.u % 3 === 0 ? -1.4 : 0.6 }) }).box(5.6, 5.6, h - 4, 8.8, 8.8, h, plain('white')).box(1, 5.6, h - 3, 4, 8.8, h, plain('slate'));
    m.box(n * 16, 7, h - 12, n * 16 + 0.5, 7.5, h, soft('slate', -1)).box(n * 16 - 2, 5, h - 16, n * 16 + 3, 9, h - 12, plain('red', 0.4));
  }
}

// ---- Sprites ----------------------------------------------------------------

const solo = (draw: (m: Model) => void, w = 1, h = 1): Sprite => { const m = new Model(w, h); m.castShadow(); draw(m); return render(m); };

export function worldSprites(): Entry[] {
  const out: Entry[] = [];
  for (let mask = 0; mask < 16; mask++) out.push([`road_${mask}`, render(new Model(1, 1).ground(roadSurface(mask)))]);

  for (let mask = 0; mask < 16; mask++) { const m = new Model(1, 1); bridge(m, mask); out.push([`bridge_${mask}`, render(m)]); }

  const woods: ((m: Model) => void)[] = [
    (m) => { tree(m, 9, 8, 1); tree(m, 23, 12, 0.9, 'leaf', 3); pine(m, 12, 23, 0.95); bush(m, 25, 25, 2.4); },
    (m) => { pine(m, 8, 9, 1.05); pine(m, 22, 8, 0.85); tree(m, 20, 23, 1.05, 'leaf', 8); bush(m, 7, 23, 2.2); },
    (m) => { tree(m, 15, 13, 1.2, 'leaf', 5); pine(m, 26, 22, 0.8); tree(m, 8, 25, 0.75, 'autumn', 6); bush(m, 26, 8, 2); },
    (m) => { pine(m, 10, 12, 0.9); pine(m, 21, 10, 1.1); pine(m, 18, 24, 0.95); bush(m, 8, 25, 2.2, 'pine'); },
  ];
  woods.forEach((d, i) => out.push([`forest_${i}`, solo(d)]));

  const palms: ((m: Model) => void)[] = [
    (m) => { palm(m, 12, 12, 1); palm(m, 22, 22, 0.8, -1); bush(m, 8, 25, 2.4, 'green'); },
    (m) => { palm(m, 20, 14, 1.1, -1); bush(m, 9, 12, 2.6, 'green'); bush(m, 22, 26, 2, 'leaf'); },
    (m) => { palm(m, 10, 18, 0.95); palm(m, 20, 9, 0.85); bush(m, 25, 24, 2.6, 'green'); bush(m, 14, 27, 1.8, 'blossom'); },
    (m) => { palm(m, 14, 10, 0.9); palm(m, 9, 22, 0.8); palm(m, 24, 20, 1, -1); },
  ];
  palms.forEach((d, i) => out.push([`palm_${i}`, solo(d)]));

  const dry: ((m: Model) => void)[] = [
    (m) => { cactus(m, 12, 13, 1); barrel(m, 23, 22, 2.8); bush(m, 8, 25, 1.8, 'autumn'); },
    (m) => { barrel(m, 10, 10, 2.6); barrel(m, 15, 12, 2); cactus(m, 21, 21, 0.85, 1); },
    (m) => { cactus(m, 19, 11, 1.15); cactus(m, 9, 22, 0.7, 1); bush(m, 24, 26, 1.8, 'autumn'); },
    (m) => { bush(m, 10, 12, 2.6, 'autumn'); barrel(m, 22, 11, 2.4); cactus(m, 15, 23, 0.75, 0); m.blob(25, 25, 1, 2, 1.6, plain('mesa', 0.4)); },
  ];
  dry.forEach((d, i) => out.push([`cactus_${i}`, solo(d)]));

  const firs: ((m: Model) => void)[] = [
    (m) => { pine(m, 10, 10, 1.25); pine(m, 23, 14, 1); pine(m, 13, 24, 0.85); },
    (m) => { pine(m, 21, 10, 1.15); pine(m, 9, 18, 1); pine(m, 23, 25, 0.8); },
    (m) => { pine(m, 15, 14, 1.4); pine(m, 25, 24, 0.75); pine(m, 6, 26, 0.7); },
    (m) => { pine(m, 8, 8, 0.95); pine(m, 24, 9, 0.9); pine(m, 17, 21, 1.2); },
  ];
  firs.forEach((d, i) => out.push([`fir_${i}`, solo(d)]));

  // Red sandstone: flat tops, steep walls and coloured layers.
  const layers: Material = { ramp: R.mesa, tex: (c) => ({ tone: (c.face === 'top' ? 0.4 : [0, 0.6, 0, -0.7, 0.3][Math.floor((c.p[2] + noise(c.p[0] / 6, c.p[1] / 6, 3) * 2) / 2.4) % 5] as number) + (noise(c.p[0] / 4, (c.p[1] + c.p[2]) / 4, 6) > 0.66 ? 0.5 : 0) }) };
  const butte = (m: Model, x: number, y: number, r: number, h: number): void => {
    m.hip(x - r * 1.25, y - r * 1.2, 0, x + r * 1.25, y + r * 1.2, h * 0.36, r * 0.5, layers).hip(x - r * 0.8, y - r * 0.78, h * 0.36, x + r * 0.8, y + r * 0.78, h * 0.64, r * 0.16, layers);
  };
  const mesas: ((m: Model) => void)[] = [
    (m) => { butte(m, 13, 13, 8, 20); butte(m, 25, 24, 3.8, 8); },
    (m) => { butte(m, 19, 12, 7, 26); butte(m, 8, 23, 4.4, 10); },
    (m) => { butte(m, 10, 10, 6, 13); butte(m, 22, 20, 6.4, 17); },
    (m) => { butte(m, 15, 15, 9.4, 29); m.blob(27, 27, 1.4, 2.6, 2.2, layers); },
  ];
  mesas.forEach((d, i) => out.push([`mesa_${i}`, solo(d)]));

  const stone = (tone = 0): Material => ({ ramp: R.rock, tex: (c) => ({ tone: tone + (noise(c.p[0] / 3, (c.p[1] + c.p[2]) / 3, 4) > 0.6 ? 0.7 : -0.2) }) });
  const boulder = (m: Model, x: number, y: number, r: number, h: number): void => {
    m.hip(x - r, y - r * 0.9, 0, x + r, y + r * 0.9, h * 0.62, r * 0.3, stone()).hip(x - r * 0.7, y - r * 0.62, h * 0.62, x + r * 0.66, y + r * 0.6, h * 0.38, r * 0.4, stone(0.3));
  };
  const rocks: ((m: Model) => void)[] = [
    (m) => { boulder(m, 12, 12, 8, 17); boulder(m, 23, 20, 5.5, 9); boulder(m, 9, 25, 3.4, 5); },
    (m) => { boulder(m, 19, 12, 9, 22); boulder(m, 8, 19, 4.6, 8); bush(m, 24, 26, 2.2); },
    (m) => { boulder(m, 9, 9, 5.6, 10); boulder(m, 22, 16, 7, 14); boulder(m, 11, 24, 4.6, 7); },
    (m) => { boulder(m, 15, 15, 10, 25); boulder(m, 27, 25, 3.2, 5); pine(m, 6, 26, 0.6); },
  ];
  rocks.forEach((d, i) => out.push([`rock_${i}`, solo(d)]));

  for (let n = 1; n <= 4; n++) for (let s = 0; s < 3; s++) { const m = new Model(n, n); site(m, n, s); out.push([`site_${n}_${s}`, render(m)]); }

  for (const dir of DIRS) {
    for (const body of ['red', 'blue', 'white', 'teal'] as const) out.push([`car_${body}_${dir}`, solo((m) => vehicle(m, dir, 'car', body))]);
    out.push([`car_taxi_${dir}`, solo((m) => vehicle(m, dir, 'taxi', 'gold'))]);
    out.push([`car_van_${dir}`, solo((m) => vehicle(m, dir, 'van', 'green'))]);
    out.push([`car_bus_${dir}`, solo((m) => vehicle(m, dir, 'bus', 'orange'))]);
  }
  OUTFITS.forEach((o, i) => { for (const axis of ['x', 'y'] as const) for (let f = 0; f < 3; f++) out.push([`person_${i}_${axis}_${f}`, solo((m) => person(m, axis, f, o))]); });

  const RAINWEAR = ['red', 'blue', 'gold', 'teal', 'purple', 'green'] as const;
  OUTFITS.forEach((o, i) => { for (const axis of ['x', 'y'] as const) for (let f = 0; f < 3; f++) out.push([`rainy_${i}_${axis}_${f}`, solo((m) => { person(m, axis, f, o); umbrella(m, RAINWEAR[i] as RampName); })]); });

  const DOGS = [['wood', 'soil'], ['white', 'wood'], ['slate', 'slate']] as const;
  DOGS.forEach(([coat, ears], i) => { for (const axis of ['x', 'y'] as const) for (let f = 0; f < 2; f++) out.push([`dog_${i}_${axis}_${f}`, solo((m) => critter(m, axis, f, coat, { long: 4.4, leg: 1.2, tail: 'up', ears }))]); });
  for (let f = 0; f < 2; f++) {
    out.push([`cat_${f}`, solo((m) => critter(m, 'x', f, 'orange', { long: 5.4, leg: 1.6, tail: 'up', ears: 'orange', sit: true }))]);
    out.push([`puppy_${f}`, solo((m) => critter(m, 'y', f, 'sand', { long: 5.4, leg: 1.6, tail: 'up', ears: 'wood', sit: true }))]);
    out.push([`duck_${f}`, solo((m) => { const c = f ? 'white' : 'sand'; m.blob(16, 16, 1, 2.6, 1.6, soft(c, 0.5), 1.7).blob(18, 16, 3, 1.2, 1.3, soft(f ? 'white' : 'green', 0.4)).box(19, 15.6, 2.6, 20.2, 16.4, 3.2, soft('orange', 0.6)); })]);
  }

  out.push(['lamp', solo((m) => { m.box(15.3, 15.3, 0, 16.7, 16.7, 1.6, soft('slate')).box(15.6, 15.6, 1.6, 16.4, 16.4, 14, soft('slate', -0.6)).box(14.8, 14.8, 14, 17.2, 17.2, 16.6, { ...glow('gold', 0xfff0bd), outline: false }).box(14.6, 14.6, 16.6, 17.4, 17.4, 17.4, soft('slate')); })]);
  out.push(['for_sale', solo((m) => { m.box(15.4, 15.6, 0, 16.6, 16.4, 12, soft('wood')); m.box(7, 16.4, 9, 25, 17.4, 21, { ramp: R.wood, tex: (c) => (c.face === 'left' && c.v > 9 && c.v < 20 && c.u > 7 && c.u < 24 ? { ramp: R.cream, tone: 0.4 } : { tone: 0.6 }) }); })]);
  out.push(['boat', solo((m) => { m.hip(9, 13, 0, 23, 19, 3, -1.4, plain('wood', 0.4)); m.box(15.6, 15.6, 3, 16.4, 16.4, 18, soft('wood')); m.shed(16.6, 15.7, 4.5, 22, 16.3, 12, 'x', plain('white', 0.6)).box(11, 15.7, 5, 15.2, 16.3, 11, plain('red', 0.7)); })]);

  const flat = (draw: (m: Model) => void): Sprite => { const m = new Model(1, 1); draw(m); return render(m); };
  for (const [i, r] of [1.6, 2.6, 3.8, 4.8].entries()) out.push([`puff_${i}`, flat((m) => m.blob(16, 16, 6, r, r * 0.9, { ramp: R.white, outline: false }))]);
  out.push(['pointer', flat((m) => m.hip(11, 11, 0, 21, 21, 1, -3, plain('gold')).tube(16, 16, 1, 12, 1.2, 6, plain('gold', 0.4)))]);

  // Birds seen from afar: two wing positions, heading east.
  for (let f = 0; f < 2; f++) out.push([`bird_${f}`, flat((m) => { const w = soft('white', 0.6); const z = f ? 3.4 : 0.4; m.box(14.6, 15.6, 2, 17.6, 16.4, 2.8, w).box(15.4, 13, z, 16.8, 15.6, z + 0.7, w).box(15.4, 16.4, z, 16.8, 19, z + 0.7, w); })]);
  out.push(['balloon', (() => {
    const m = new Model(2, 2);
    const canvas: Material = { ramp: R.red, tex: (c) => { const a = Math.atan2(c.p[1] - 32, c.p[0] - 32); return { ramp: [R.red, R.cream, R.gold, R.cream][(Math.floor(((a + Math.PI) / (Math.PI * 2)) * 16) + 16) % 4]!, tone: 0.2 }; } };
    m.blob(32, 32, 40, 12.5, 15, canvas).tube(32, 32, 20, 30, 3.4, 9.6, canvas);
    for (const [x, y] of [[29.6, 29.6], [34, 29.6], [29.6, 34], [34, 34]] as const) m.box(x, y, 12, x + 0.5, y + 0.5, 21, soft('soil'));
    m.box(29, 29, 6, 35, 35, 12, plain('wood', 0.4));
    return render(m);
  })()]);

  const cloud = (seed: number): Sprite => {
    const m = new Model(4, 4);
    for (let i = 0; i < 9; i++) m.blob(30 + i * 7.5, 72 - i * 7.5 + (hash(i, seed) - 0.5) * 12, 18 + hash(i, seed, 1) * 5, 11 + hash(i, seed, 2) * 7 * Math.sin(((i + 1) / 10) * Math.PI), 7 + 9 * Math.sin(((i + 1) / 10) * Math.PI) * (0.6 + hash(i, seed, 3) * 0.6), { ramp: R.white, outline: false });
    return render(m);
  };
  out.push(['cloud_0', cloud(1)], ['cloud_1', cloud(7)]);
  return out;
}

// ---- Terrain ----------------------------------------------------------------

interface Look {
  water: Ramp;
  shore: Ramp;
  /** How far the beach reaches inland: the share of water that still counts as shore. */
  beach: number;
  ground: Ramp;
  /** Second ground colour, in soft patches where `lush` says so. */
  lush: Ramp;
  rock: Ramp;
  foot: Ramp;
  flowers: readonly number[];
}
const GREEN: Look = { water: R.water, shore: R.sand, beach: 0.28, ground: R.grass, lush: R.meadow, rock: R.rock, foot: R.soil, flowers: [0xfdf0a6, 0xffffff, 0xe6abb2, 0xac91c9] };
const LOOKS: Record<WorldMap['id'], Look> = {
  valley: GREEN,
  delta: GREEN,
  island: { ...GREEN, water: R.lagoon, beach: 0.1, flowers: [0xe6abb2, 0xffffff, 0xf0655a, 0xfdf0a6] },
  desert: { ...GREEN, ground: R.dune, lush: R.grass, rock: R.mesa, foot: R.mesa, flowers: [] },
  snow: { ...GREEN, water: R.ice, shore: R.ice, ground: SNOW, lush: SNOW, foot: R.slate, flowers: [] },
};

/** A whole map, painted once. Trees, rocks and roads are separate sprites on top. */
export function terrainImage(map: WorldMap): Sprite {
  const look = LOOKS[map.id];
  const N = MAP_SIZE * TILE;
  const DEPTH = 34;
  const w = N * 2;
  const h = N + DEPTH + 4;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const clamp = (v: number): number => Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(v / TILE)));
  const tileAt = (x: number, y: number): Terrain => map.terrain[clamp(y) * MAP_SIZE + clamp(x)] as Terrain;
  /** Where the second ground colour grows: on good soil, and in the desert only around water. */
  const lushAt = (x: number, y: number): boolean => {
    if (map.id === 'desert') return share(x, y, 'water', 62) + noise(x / 14, y / 14, 61) * 0.16 > 0.2;
    if (map.id === 'valley') return x >= 320 && y >= 480 && noise(x / 30, y / 30, 60) > 0.45;
    return map.zones[zoneIdAt(clamp(x), clamp(y))]?.bonus?.category === 'agriculture' && noise(x / 30, y / 30, 60) > 0.4;
  };

  /** Share of a terrain type around a point. Softens tile borders into natural shapes. */
  const share = (x: number, y: number, kind: Terrain, r: number): number => {
    const jx = x + (noise(x / 9, y / 9, 41) - 0.5) * 9;
    const jy = y + (noise(x / 9, y / 9, 42) - 0.5) * 9;
    let n = tileAt(jx, jy) === kind ? 2 : 0;
    for (let i = 0; i < 12; i++) { const a = i * 0.5236; const q = i % 2 ? r : r * 0.55; if (tileAt(jx + Math.cos(a) * q, jy + Math.sin(a) * q) === kind) n++; }
    return n / 14;
  };
  const tone = (ramp: readonly number[], t: number): number => ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(t)))] as number;

  const colourAt = (x: number, y: number): number => {
    const water = share(x, y, 'water', 11);
    const fine = hash(x, y, 1);
    if (water > 0.5) {
      const deep = share(x, y, 'water', 34);
      const wave = noise(x / 11 + y / 15, y / 5 - x / 17, 3);
      if (water < 0.6) return tone(look.water, 5);
      if (water < 0.72) return tone(look.water, 4 + (wave > 0.7 ? 1 : 0));
      // Floes drift on the cold lake.
      if (map.id === 'snow' && noise(x / 13, y / 13, 33) > 0.72) return tone(look.water, 5);
      return tone(look.water, (deep > 0.97 ? 2 : 3) + (wave > 0.74 ? 1 : wave < 0.18 ? -0.6 : 0));
    }
    if (water > look.beach || (map.id === 'island' && share(x, y, 'water', 24) > 0.16)) return tone(look.shore, water > 0.43 ? 2 : 3 + (fine > 0.9 ? 1 : fine < 0.07 ? -1 : 0));
    const patch = noise(x / 46, y / 46, 12) * 0.6 + noise(x / 15, y / 15, 13) * 0.4;
    const rocky = share(x, y, 'rock', 13);
    if (map.id === 'snow' && rocky > 0.66 && patch > 0.52) return tone(SNOW, 3 + (patch > 0.64 ? 1 : 0));
    if (rocky > 0.5) return tone(rocky > 0.66 ? look.rock : look.foot, (rocky > 0.66 ? 3 : 4) + (patch > 0.58 ? 1 : 0) + (fine > 0.95 ? 1 : fine < 0.06 ? -1 : 0));
    const woods = share(x, y, 'forest', 13);
    const mx = x + (noise(x / 24, y / 24, 91) - 0.5) * 90;
    const my = y + (noise(x / 24, y / 24, 92) - 0.5) * 90;
    let t = 3 + (patch > 0.6 ? 1 : patch < 0.36 ? -1 : 0);
    if (woods > 0.5) t -= 1;
    // Tufts are two pixels tall, so they read as blades of grass.
    const tuft = hash(x - y, Math.floor((x + y) / 4), 5);
    if (tuft > 0.985) t += 1; else if (tuft < 0.02) t -= 1;
    const bloom = hash(x, y, 77);
    if (look.flowers.length && bloom > 0.9986 && woods < 0.3) return look.flowers[Math.floor(hash(x, y, 78) * look.flowers.length)] as number;
    const lush = lushAt(map.id === 'valley' ? mx : x + (mx - x) / 3, map.id === 'valley' ? my : y + (my - y) / 3);
    if (map.id === 'desert' && !lush) {
      // Wind ripples instead of patches of grass.
      const ripple = noise(x / 60, y / 60, 24) > 0.56 ? Math.sin((x - y * 0.45) / 4.4 + noise(x / 50, y / 50, 23) * 9) : 0;
      t = 3 + (patch > 0.62 ? 1 : patch < 0.3 ? -1 : 0) + (ripple > 0.86 ? 1 : 0) + (fine > 0.985 ? 1 : fine < 0.012 ? -1 : 0);
    }
    if (map.id === 'snow') t = 3 + (patch > 0.6 ? 1 : patch < 0.34 ? -1 : 0) - (woods > 0.5 ? 1 : 0) + (tuft < 0.012 ? -1 : 0);
    return tone(lush ? look.lush : look.ground, t);
  };

  const put = (px: number, py: number, c: number): void => { rgba.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], (py * w + px) * 4); };
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const sx = px - N + 0.5;
    const sy = py + 0.5;
    const x = sy + sx / 2;
    const y = sy - sx / 2;
    if (x >= 0 && y >= 0 && x < N && y < N) { put(px, py, colourAt(Math.floor(x), Math.floor(y))); continue; }
    // Cut sides of the island: left face (y = N) and right face (x = N).
    if (x < 0 || y < 0) continue;
    const left = sx < 0;
    const along = left ? sx + N : N - sx;
    const z = left ? sy - (along + N) / 2 : sy - (N + along) / 2;
    if (z < 0 || along < 0 || along >= N) continue;
    const bottom = DEPTH - 5 + noise(along / 13, left ? 1 : 2, 9) * 7 - Math.max(0, 8 - along) * 0.6;
    if (z > bottom) continue;
    const kind = left ? tileAt(along, N - 1) : tileAt(N - 1, along);
    const shade = left ? 0 : -1;
    let c: number;
    if (kind === 'water' && z < 11) c = tone(look.water, 3 - z / 5 + shade + (z < 1 ? 2 : 0));
    else if (z < 4 + noise(along / 5, 3, 8) * 3) c = tone(kind === 'rock' ? look.rock : kind === 'water' ? look.shore : look.ground, 2 + shade + (z < 1 ? 1 : 0));
    else {
      const layer = z + noise(along / 22, 1, 7) * 6;
      const stoneDot = hash(Math.floor(along / 4), Math.floor(z / 3), 15) > 0.9;
      c = tone(layer > 22 ? look.rock : map.id === 'desert' ? R.mesa : R.soil, (layer > 22 ? 2 : layer > 13 ? 2 : 3) + shade + (stoneDot ? 1 : 0) + (Math.floor(layer) % 9 === 0 ? -1 : 0));
    }
    if (z > bottom - 1.5) c = mix(c, 0x1d1a30, 0.35);
    put(px, py, c);
  }
  return { w, h, ax: N, ay: 0, rgba, smoke: [] };
}
