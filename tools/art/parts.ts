import { hash, noise, type Ctx, type Material, type Model, type Surface } from './engine.ts';
import { LIT, R, type Ramp, type RampName } from './palette.ts';

const ramp = (r: Ramp | RampName): Ramp => (typeof r === 'string' ? R[r] : r);
type RR = Ramp | RampName;
const pmod = (a: number, b: number): number => ((a % b) + b) % b;

// ---- Surfaces ---------------------------------------------------------------

export const plain = (r: RR, tone = 0): Material => ({ ramp: ramp(r), ...(tone ? { tex: () => ({ tone }) } : {}) });
export const soft = (r: RR, tone = 0): Material => ({ ...plain(r, tone), outline: false });

type Pattern = 'plain' | 'brick' | 'plank' | 'panel' | 'block';
function pattern(kind: Pattern, c: Ctx): number {
  if (c.face === 'top') return 0;
  const row = Math.floor(c.v - c.v0);
  switch (kind) {
    case 'brick': return pmod(row, 3) === 2 ? -0.6 : pmod(c.u + (pmod(Math.floor(row / 3), 2) ? 3 : 0), 6) === 0 ? -0.6 : hash(Math.floor((c.u + (pmod(Math.floor(row / 3), 2) ? 3 : 0)) / 6), Math.floor(row / 3), c.id) > 0.86 ? 0.8 : 0;
    case 'plank': return pmod(row, 3) === 0 ? -0.8 : 0;
    case 'panel': return pmod(c.u - c.u0, 8) === 0 || pmod(row, 9) === 0 ? -0.6 : 0;
    case 'block': return pmod(row, 5) === 0 ? -0.5 : 0;
    default: return 0;
  }
}

export interface WallOptions {
  style?: Pattern;
  win?: { w?: number; h?: number; gx?: number; gz?: number; margin?: number; bottom?: number; top?: number; lit?: number; glass?: RR; frame?: RR; faces?: 'both' | 'left' | 'right' };
  /** Darker base course and lighter cornice. */
  base?: RR;
  cornice?: RR;
  roof?: RR;
}

/** A wall with optional windows that are centred automatically and light up at night. */
export function wall(r: RR, o: WallOptions = {}): Material {
  const body = ramp(r);
  return {
    ramp: body,
    tex: (c): Surface => {
      if (c.face === 'top') return o.roof ? { ramp: ramp(o.roof), tone: noise(c.u / 5, c.v / 5, 3) > 0.72 ? -0.5 : 0 } : {};
      const row = c.v - c.v0;
      if (o.cornice && c.v >= c.v1 - 2) return { ramp: ramp(o.cornice), tone: 0.6 };
      if (o.win && (o.win.faces ?? 'both') !== (c.face === 'left' ? 'right' : 'left')) {
        const { w = 3, h = 4, gx = 3, gz = 4, margin = 2, bottom = 4, top = 2, lit = 0.6 } = o.win;
        const span = c.u1 - c.u0;
        const n = Math.floor((span - 2 * margin + gx) / (w + gx));
        const start = c.u0 + Math.floor((span - (n * w + (n - 1) * gx)) / 2);
        const iu = Math.floor((c.u - start) / (w + gx)); const ru = c.u - start - iu * (w + gx);
        const iz = Math.floor((row - bottom) / (h + gz)); const rz = row - bottom - iz * (h + gz);
        const zTop = c.v0 + bottom + iz * (h + gz) + h;
        if (n > 0 && iu >= 0 && iu < n && zTop <= c.v1 - top) {
          if (iz >= 0 && ru < w && rz < h) {
            const glass = ramp(o.win.glass ?? 'glass');
            const shade = c.face === 'left' ? 1 : 0;
            const on = hash(iu, iz, c.id * 13 + (c.face === 'left' ? 5 : 9)) < lit;
            return { ramp: glass, flat: (rz >= h - 1 ? 1 : ru === 0 ? 4 : rz === 0 ? 2 : 3) - 1 + shade, ...(on ? { glow: LIT[Math.floor(hash(iu, iz, c.id) * 4)] as number } : {}) };
          }
          if (ru < w && rz === h + gz - 1 && iz >= -1) return { ramp: ramp(o.win.frame ?? body), tone: 0.9 };
        } else if (n > 0 && iu >= 0 && iu < n && iz === -1 && rz === h + gz - 1 && ru < w && c.v0 + bottom + h <= c.v1 - top) return { ramp: ramp(o.win.frame ?? body), tone: 0.9 };
      }
      if (o.base && row < 3) return { ramp: ramp(o.base), tone: 0 };
      return { tone: pattern(o.style ?? 'plain', c) };
    },
  };
}

/** Shingled or tiled roof with rows that follow the slope. */
export const roof = (r: RR): Material => ({
  ramp: ramp(r),
  tex: (c) => {
    const z = Math.floor(c.p[2] * 1.0001);
    const along = Math.floor(Math.abs(c.p[0] - c.p[1]));
    return { tone: pmod(z, 3) === 0 ? -0.7 : hash(Math.floor((along + (pmod(Math.floor(z / 3), 2) * 2)) / 4), Math.floor(z / 3), c.id) > 0.84 ? 0.7 : 0 };
  },
});
/** Ribbed metal sheet. */
export const ribbed = (r: RR): Material => ({ ramp: ramp(r), tex: (c) => ({ tone: pmod(c.u, 4) === 0 ? -0.7 : pmod(c.u, 4) === 1 ? 0.4 : 0 }) });
export const stripes = (a: RR, b: RR, width = 3): Material => ({ ramp: ramp(a), tex: (c) => ({ ramp: pmod(Math.floor((c.u - c.u0) / width), 2) ? ramp(b) : ramp(a) }) });
export const flatRoof = (r: RR = 'concrete'): Material => ({ ramp: ramp(r), tex: (c) => ({ tone: noise(c.u / 6, c.v / 6, c.id) > 0.7 ? -0.5 : 0 }) });

/** Curtain-wall glass for modern towers. */
export function curtain(r: RR = 'glass', o: { mullion?: RR; floor?: number; bay?: number; lit?: number; roof?: RR } = {}): Material {
  const { floor = 6, bay = 4, lit = 0.42 } = o;
  return {
    ramp: ramp(r),
    tex: (c) => {
      if (c.face === 'top') return { ramp: ramp(o.roof ?? 'concrete'), tone: -0.4 };
      const row = Math.floor(c.v - c.v0); const col = Math.floor(c.u - c.u0);
      if (pmod(row, floor) === 0) return { ramp: ramp(o.mullion ?? 'metal'), tone: -0.2 };
      if (pmod(col, bay) === 0) return { ramp: ramp(o.mullion ?? 'metal'), tone: -0.9 };
      const ix = Math.floor(col / bay); const iz = Math.floor(row / floor);
      const sky = noise((c.u + c.v * 0.7) / 13, (c.v - c.u * 0.4) / 17, 5) > 0.58 ? 1 : 0;
      const on = hash(ix, iz, c.id * 17 + (c.face === 'left' ? 3 : 8)) < lit;
      return { tone: sky + (hash(ix, iz, c.id) > 0.82 ? -0.8 : 0), ...(on ? { glow: LIT[Math.floor(hash(ix, iz, 2) * 4)] as number } : {}) };
    },
  };
}
export const glow = (r: RR, colour: number, tone = 1): Material => ({ ramp: ramp(r), tex: () => ({ tone, glow: colour }) });

// ---- Ground -----------------------------------------------------------------

export const lawn = (r: RR = 'grass'): Material => ({
  ramp: ramp(r),
  tex: (c) => {
    const n = noise(c.u / 7, c.v / 7, 11); const t = hash(c.u, c.v, 4);
    return { tone: (n > 0.62 ? 0.5 : n < 0.3 ? -0.6 : 0) - 0.4 + (t > 0.955 ? 0.9 : t < 0.05 ? -0.9 : 0) };
  },
});
export const paving = (r: RR = 'concrete', size = 8, tone = -0.3): Material => ({
  ramp: ramp(r), outline: false,
  tex: (c) => ({ tone: tone + (pmod(c.u, size) === 0 || pmod(c.v, size) === 0 ? -0.8 : hash(Math.floor(c.u / size), Math.floor(c.v / size), 6) > 0.75 ? -0.4 : 0) }),
});
export const tarmac = (): Material => ({ ramp: R.asphalt, outline: false, tex: (c) => ({ tone: -1 + (hash(c.u, c.v, 8) > 0.94 ? 0.8 : 0) }) });
export const dirt = (r: RR = 'soil'): Material => ({
  ramp: ramp(r), outline: false,
  tex: (c) => ({ tone: -0.7 + (noise(c.u / 5, c.v / 5, 21) > 0.6 ? 0.8 : 0) + (hash(c.u, c.v, 9) > 0.93 ? 0.9 : 0) }),
});
export const pond = (): Material => ({
  ramp: R.water, outline: false,
  tex: (c) => ({ tone: -0.6 + (noise(c.u / 6 + c.v / 9, c.v / 4, 2) > 0.64 ? 1.2 : 0) }),
});
/** Ploughed rows with plants. `axis` is the direction rows run along. */
export const crop = (plant: RR, axis: 'x' | 'y', density = 0.8): Material => ({
  ramp: R.soil, outline: false,
  tex: (c) => {
    const a = axis === 'x' ? c.v : c.u; const b = axis === 'x' ? c.u : c.v;
    const lane = pmod(a, 4);
    if (lane < 2 && hash(Math.floor(b / 2), Math.floor(a / 4), 7) < density) return { ramp: ramp(plant), tone: (lane === 0 ? 0.6 : -0.5) + (hash(b, a, 3) > 0.7 ? 0.6 : 0) - 0.4 };
    return { tone: lane === 3 ? -1.4 : -0.6 };
  },
});

// ---- Plants -----------------------------------------------------------------

export const foliage = (r: RR): Material => ({
  ramp: ramp(r),
  tex: (c) => {
    const x = Math.floor(c.p[0] - c.p[1]); const y = Math.floor((c.p[0] + c.p[1]) / 2 - c.p[2]);
    const n = hash(Math.floor(x / 2), Math.floor((y + pmod(Math.floor(x / 2), 2)) / 2), 31);
    return { tone: n > 0.74 ? 0.9 : n < 0.22 ? -0.9 : 0 };
  },
});
export function tree(m: Model, x: number, y: number, s = 1, kind: RR = 'leaf', seed = x * 7 + y): void {
  m.tube(x, y, 0, 7 * s, 1.2 * s, 0.9 * s, plain('wood', -0.4));
  const f = foliage(kind);
  const j = (k: number): number => hash(seed, k) - 0.5;
  m.blob(x, y, 12 * s, 5 * s, 6.5 * s, f);
  m.blob(x + 2.4 * s + j(1), y - 1.6 * s + j(2), 10 * s, 3.5 * s, 4.4 * s, f);
  m.blob(x - 2 * s + j(3), y + 2.2 * s + j(4), 10.4 * s, 3.4 * s, 4.4 * s, f);
  m.blob(x + j(5), y + j(6), 16 * s, 3.4 * s, 4 * s, f);
}
export function pine(m: Model, x: number, y: number, s = 1, kind: RR = 'pine'): void {
  m.tube(x, y, 0, 5 * s, 1.1 * s, 1 * s, plain('wood', -0.6));
  const f = foliage(kind);
  for (const [z, r, h] of [[4, 5.6, 9], [9, 4.6, 8], [14, 3.4, 8]] as const) m.tube(x, y, z * s, (z + h) * s, r * s, 0.25, f);
}
export function bush(m: Model, x: number, y: number, r = 2.6, kind: RR = 'leaf'): void { m.blob(x, y, r * 0.7, r, r * 1.1, foliage(kind)); }
export function hedge(m: Model, x0: number, y0: number, x1: number, y1: number, h = 3.5, kind: RR = 'leaf'): void { m.box(x0, y0, 0, x1, y1, h, foliage(kind)); }
export const flowers = (a: RR, r: RR = 'grass'): Material => ({
  ramp: ramp(r), outline: false,
  tex: (c) => (hash(c.u, c.v, 17) > 0.6 ? { ramp: ramp(a), tone: 0.5 } : { tone: -0.6 }),
});

// ---- Street furniture and details --------------------------------------------

export function fence(m: Model, x0: number, y0: number, x1: number, y1: number, r: RR = 'white', h = 4): void {
  const len = Math.max(x1 - x0, y1 - y0); const alongX = x1 - x0 > y1 - y0;
  for (let i = 0; i <= len; i += 4) m.box(alongX ? x0 + i : x0, alongX ? y0 : y0 + i, 0, (alongX ? x0 + i : x0) + 1, (alongX ? y0 : y0 + i) + 1, h, soft(r));
  if (alongX) m.box(x0, y0 + 0.2, h - 2, x1 + 1, y0 + 0.8, h - 1, soft(r)); else m.box(x0 + 0.2, y0, h - 2, x0 + 0.8, y1 + 1, h - 1, soft(r));
}
export function lamp(m: Model, x: number, y: number, h = 13): void {
  m.box(x - 0.5, y - 0.5, 0, x + 0.5, y + 0.5, h, soft('slate', -0.5));
  m.box(x - 1.2, y - 1.2, h, x + 1.2, y + 1.2, h + 2.4, { ...glow('gold', 0xfff0bd), outline: false });
}
export function bench(m: Model, x: number, y: number, axis: 'x' | 'y' = 'x'): void {
  if (axis === 'x') m.box(x, y, 1.4, x + 6, y + 2, 2.4, soft('wood', 0.6)); else m.box(x, y, 1.4, x + 2, y + 6, 2.4, soft('wood', 0.6));
}
/** Door on the lower-left (`y`) or lower-right (`x`) wall, whose plane is at `at`. */
export function door(m: Model, side: 'x' | 'y', at: number, pos: number, w = 4, h = 8, r: RR = 'wood', lit = false): void {
  const mat: Material = { ramp: ramp(r), tex: (c) => (c.v >= h - 2 && c.u1 - c.u > 1 && c.u - c.u0 >= 1 ? { ramp: R.glass, flat: 3, ...(lit ? { glow: LIT[0] } : {}) } : { tone: -0.2 }) };
  if (side === 'y') m.box(pos, at, 0, pos + w, at + 0.7, h, mat); else m.box(at, pos, 0, at + 0.7, pos + w, h, mat);
}
export function chimney(m: Model, x: number, y: number, z0: number, z1: number, r: RR = 'brick', w = 3): void {
  m.box(x, y, z0, x + w, y + w, z1, wall(r, { style: 'brick' }));
  m.box(x - 0.5, y - 0.5, z1, x + w + 0.5, y + w + 0.5, z1 + 1.4, plain('concrete', -0.6));
}
export function acUnit(m: Model, x: number, y: number, z: number, s = 5): void {
  m.box(x, y, z, x + s, y + s, z + 3.4, { ramp: R.metal, tex: (c) => (c.face === 'top' && Math.hypot(c.u - c.u0 - s / 2 + 0.5, c.v - c.v0 - s / 2 + 0.5) < s / 2 - 1 ? { tone: -2 } : c.face !== 'top' && pmod(c.v, 2) === 0 ? { tone: -0.8 } : {}) });
}
export function awning(m: Model, side: 'x' | 'y', at: number, p0: number, p1: number, z: number, a: RR, b: RR = 'white', depth = 4): void {
  const mat: Material = { ramp: ramp(a), tex: (c) => {
    const along = side === 'y' ? c.p[m.flip ? 1 : 0] : c.p[m.flip ? 0 : 1];
    return { ramp: pmod(Math.floor((along - p0) / 3), 2) ? ramp(b) : ramp(a), tone: 0.3 };
  } };
  if (side === 'y') m.shed(p0, at, z, p1, at + depth, 3, 'y', mat); else m.shed(at, p0, z, at + depth, p1, 3, 'x', mat);
}
/** Illuminated sign board. `letters` draws abstract lettering. */
export function sign(m: Model, side: 'x' | 'y', at: number, p0: number, p1: number, z: number, h: number, back: RR, ink: RR = 'white', light = 0xfff0bd): void {
  const mat: Material = { ramp: ramp(back), tex: (c) => {
    if (c.face === 'top') return { tone: 0 };
    const u = c.u - c.u0; const v = c.v - c.v0; const W = c.u1 - c.u0; const H = c.v1 - c.v0;
    if (u < 1.5 || u > W - 2.5 || v < 1 || v >= H - 1) return { tone: -0.6 };
    const k = Math.floor((u - 2) / 3);
    const on = pmod(u - 2, 3) < 2 && hash(k, Math.floor(v), 5) > 0.25;
    return on ? { ramp: ramp(ink), flat: 5, glow: light } : { tone: 0 };
  } };
  if (side === 'y') m.box(p0, at, z, p1, at + 1, z + h, mat); else m.box(at, p0, z, at + 1, p1, z + h, mat);
}
/** Parked or driving car. Length runs along `axis`. */
export function car(m: Model, x: number, y: number, axis: 'x' | 'y', body: RR): void {
  const b = plain(body, 0.4);
  const cab: Material = { ramp: ramp(body), tex: (c) => (c.face === 'top' ? { tone: 0.6 } : { ramp: R.glass, flat: c.face === 'left' ? 3 : 2 }) };
  const wheel = soft('slate', -2.2);
  if (axis === 'x') {
    m.box(x + 1, y - 0.2, 0, x + 3, y + 5.2, 1.6, wheel).box(x + 7, y - 0.2, 0, x + 9, y + 5.2, 1.6, wheel);
    m.box(x, y, 1, x + 10, y + 5, 3.4, b).box(x + 2, y + 0.5, 3.4, x + 7.5, y + 4.5, 5.6, cab);
  } else {
    m.box(x - 0.2, y + 1, 0, x + 5.2, y + 3, 1.6, wheel).box(x - 0.2, y + 7, 0, x + 5.2, y + 9, 1.6, wheel);
    m.box(x, y, 1, x + 5, y + 10, 3.4, b).box(x + 0.5, y + 2, 3.4, x + 4.5, y + 7.5, 5.6, cab);
  }
}
export function barrelTank(m: Model, x: number, y: number, r: number, h: number, c: RR = 'metal'): void {
  m.tube(x, y, 0, h, r, r, { ramp: ramp(c), tex: (k) => (k.face !== 'top' && pmod(Math.floor(k.p[2]), 6) === 0 ? { tone: -0.7 } : {}) });
  m.tube(x, y, h, h + r * 0.5, r, r * 0.35, plain(c, 0.3));
}
export function stack(m: Model, x: number, y: number, z: number, h: number, r = 3, c: RR = 'concrete', band: RR = 'red'): void {
  m.tube(x, y, z, z + h, r, r * 0.78, { ramp: ramp(c), tex: (k) => (k.p[2] > z + h - 7 && k.p[2] < z + h - 3 ? { ramp: ramp(band) } : {}) });
  m.smokeAt(x, y, z + h);
}
export function crate(m: Model, x: number, y: number, z = 0, s = 3, r: RR = 'wood'): void { m.box(x, y, z, x + s, y + s, z + s * 1.1, plain(r, 0.4)); }
