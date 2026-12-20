import { OUTLINE, mix, type Ramp } from './palette.ts';

/**
 * A tiny ray caster that turns solid models into isometric pixel art.
 *
 * Units: one tile is 32 x 32 in x and y, and z is measured in screen pixels, so
 * textures on walls line up exactly with the pixel grid.
 *   screen x = x - y        screen y = (x + y) / 2 - z
 * x runs to the lower right and y to the lower left. Every sprite shares one sun.
 */
export const TILE = 32;
export type V3 = [number, number, number];

/** True length of one unit along x/y and z, needed for honest lighting. */
const SX = Math.SQRT2;
const SZ = 1.1547;
const norm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const SUN = norm([-0.32, 0.55, 0.86]);
const SUN_DIR: V3 = norm([SUN[0] / SX, SUN[1] / SX, SUN[2] / SZ]);

export type Face = 'top' | 'left' | 'right';
export interface Ctx {
  face: Face;
  /** Along the wall (or x on top faces). */
  u: number;
  /** Height on walls (or y on top faces). */
  v: number;
  /** Extent of the solid in the same axes. */
  u0: number; u1: number; v0: number; v1: number;
  p: V3;
  id: number;
}
export interface Surface {
  ramp?: Ramp;
  /** Added to the lit tone. */
  tone?: number;
  /** Replace the lit tone entirely. */
  flat?: number;
  /** Colour when lit at night. */
  glow?: number;
}
export interface Material { ramp: Ramp; tex?: (c: Ctx) => Surface | undefined; outline?: boolean; }

interface Hit { t: number; n: V3 }
interface Solid {
  hit: (o: V3, d: V3) => Hit | null;
  mat: Material;
  lo: V3; hi: V3;
  ground?: boolean;
}

export const hash = (x: number, y = 0, z = 0): number => {
  let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263) ^ Math.imul(Math.floor(z) | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
export const noise = (x: number, y: number, seed = 0): number => {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const s = (t: number): number => t * t * (3 - 2 * t);
  const fx = s(x - ix); const fy = s(y - iy);
  const a = hash(ix, iy, seed); const b = hash(ix + 1, iy, seed); const c = hash(ix, iy + 1, seed); const d = hash(ix + 1, iy + 1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
};

type Plane = [number, number, number, number];
const dot = (a: readonly number[], b: readonly number[]): number => (a[0] as number) * (b[0] as number) + (a[1] as number) * (b[1] as number) + (a[2] as number) * (b[2] as number);

function convexHit(planes: Plane[]): Solid['hit'] {
  return (o, d) => {
    let near = -Infinity; let far = Infinity; let n: V3 = [0, 0, 1];
    for (const p of planes) {
      const dn = dot(p, d);
      const dist = p[3] - dot(p, o);
      if (Math.abs(dn) < 1e-9) { if (dist < 0) return null; continue; }
      const t = dist / dn;
      if (dn < 0) { if (t > near) { near = t; n = [p[0], p[1], p[2]]; } } else if (t < far) far = t;
      if (near > far) return null;
    }
    return near > 1e-4 ? { t: near, n } : null;
  };
}

export class Model {
  readonly solids: Solid[] = [];
  readonly w: number;
  readonly h: number;
  /** Swap x and y: the same building facing the other street. Lighting stays correct. */
  readonly flip: boolean;
  /** Points where the engine emits smoke, in model units. */
  readonly smoke: V3[] = [];
  shadowOnly = false;
  /** Extra canvas below the footprint, for things that reach under ground level. */
  drop = 0;
  private patches = 0;

  constructor(w: number, h: number, flip = false) { this.w = w; this.h = h; this.flip = flip; }

  private v(p: V3): V3 { return this.flip ? [p[1], p[0], p[2]] : p; }
  private add(hit: Solid['hit'], mat: Material, lo: V3, hi: V3): void { this.solids.push({ hit, mat, lo, hi }); }

  ground(mat: Material): this {
    const [w, h] = this.flip ? [this.h * TILE, this.w * TILE] : [this.w * TILE, this.h * TILE];
    this.solids.push({
      mat, lo: [0, 0, 0], hi: [w, h, 0], ground: true,
      hit: (o, d) => {
        const t = -o[2] / d[2];
        const x = o[0] + d[0] * t; const y = o[1] + d[1] * t;
        return t > 1e-4 && x >= 0 && y >= 0 && x < w && y < h ? { t, n: [0, 0, 1] } : null;
      },
    });
    return this;
  }
  /** A flat patch drawn just above the ground. */
  patch(x0: number, y0: number, x1: number, y1: number, mat: Material): this {
    // Each patch sits a hair above the last, so later ones cover earlier ones.
    return this.box(x0, y0, 0, x1, y1, 0.02 + 0.004 * ++this.patches, { ...mat, outline: false });
  }
  /** Invisible ground that only shows the shadows falling on it. */
  castShadow(): this { this.shadowOnly = true; return this.ground({ ramp: [0], outline: false }); }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: Material): this {
    const a = this.v([x0, y0, z0]); const b = this.v([x1, y1, z1]);
    this.add(convexHit([[1, 0, 0, b[0]], [-1, 0, 0, -a[0]], [0, 1, 0, b[1]], [0, -1, 0, -a[1]], [0, 0, 1, b[2]], [0, 0, -1, -a[2]]]), mat, a, b);
    return this;
  }
  /** Pitched roof. `axis` is the direction of the ridge. */
  gable(x0: number, y0: number, z0: number, x1: number, y1: number, rise: number, axis: 'x' | 'y', mat: Material, wall?: Material): this {
    const alongX = (axis === 'x') !== this.flip;
    const a = this.v([x0, y0, z0]); const b = this.v([x1, y1, z0 + rise]);
    const k = alongX ? 1 : 0; const j = alongX ? 0 : 1;
    const mid = (a[k] + b[k]) / 2; const half = (b[k] - a[k]) / 2;
    const slope = (sign: number): Plane => {
      const n: V3 = [0, 0, half]; n[k] = sign * rise;
      const p: V3 = [0, 0, z0 + rise]; p[k] = mid; p[j] = a[j];
      return [...n, dot(n, p)];
    };
    const end = (sign: number): Plane => { const n: V3 = [0, 0, 0]; n[j] = sign; return [...n, sign > 0 ? b[j] : -a[j]]; };
    const planes: Plane[] = [slope(1), slope(-1), end(1), end(-1), [0, 0, -1, -z0]];
    const inner = convexHit(planes);
    const base = wall ?? mat;
    this.add(inner, { ramp: mat.ramp, tex: (c) => {
      const isEnd = c.face !== 'top' && c.u1 - c.u0 > 0 && ((alongX && c.face === 'right') || (!alongX && c.face === 'left'));
      if (isEnd) return { ramp: base.ramp, ...(wall?.tex?.(c) ?? {}) };
      return mat.tex?.(c);
    } }, a, b);
    return this;
  }
  /** Four-sided roof or tapered block. `inset` shrinks the top. */
  hip(x0: number, y0: number, z0: number, x1: number, y1: number, rise: number, inset: number, mat: Material): this {
    const a = this.v([x0, y0, z0]); const b = this.v([x1, y1, z0 + rise]);
    const side = (k: 0 | 1, sign: number): Plane => {
      const n: V3 = [0, 0, inset]; n[k] = sign * rise;
      const p: V3 = [0, 0, z0]; p[k] = sign > 0 ? b[k] : a[k];
      return [...n, dot(n, p)];
    };
    this.add(convexHit([side(0, 1), side(0, -1), side(1, 1), side(1, -1), [0, 0, 1, z0 + rise], [0, 0, -1, -z0]]), mat, a, b);
    return this;
  }
  /** Lean-to: high at one side, low at the other. `dir` points downhill. */
  shed(x0: number, y0: number, z0: number, x1: number, y1: number, rise: number, dir: 'x' | 'y', mat: Material): this {
    const a = this.v([x0, y0, z0]); const b = this.v([x1, y1, z0 + rise]);
    const k = (dir === 'x') !== this.flip ? 0 : 1;
    const n: V3 = [0, 0, b[k] - a[k]]; n[k] = rise;
    const p: V3 = [0, 0, z0]; p[k] = b[k];
    this.add(convexHit([[1, 0, 0, b[0]], [-1, 0, 0, -a[0]], [0, 1, 0, b[1]], [0, -1, 0, -a[1]], [0, 0, -1, -z0], [...n, dot(n, p)]]), mat, a, b);
    return this;
  }
  /** Vertical cylinder, cone or frustum. Radii are in x/y units. */
  tube(x: number, y: number, z0: number, z1: number, r0: number, r1: number, mat: Material): this {
    const c = this.v([x, y, z0]);
    const k = (r1 - r0) / (z1 - z0);
    const r = Math.max(r0, r1);
    this.add((o, d) => {
      const ox = o[0] - c[0]; const oy = o[1] - c[1]; const rz = r0 + k * (o[2] - z0); const dr = k * d[2];
      const A = d[0] * d[0] + d[1] * d[1] - dr * dr;
      const B = ox * d[0] + oy * d[1] - rz * dr;
      const C = ox * ox + oy * oy - rz * rz;
      let best: Hit | null = null;
      const D = B * B - A * C;
      if (D >= 0 && Math.abs(A) > 1e-12) {
        for (const s of [-1, 1]) {
          const t = (-B + s * Math.sqrt(D)) / A;
          const z = o[2] + d[2] * t;
          if (t > 1e-4 && z >= z0 && z <= z1 && (!best || t < best.t)) {
            const px = ox + d[0] * t; const py = oy + d[1] * t;
            best = { t, n: [px, py, -k * Math.hypot(px, py)] };
          }
        }
      }
      for (const [z, rad, nz] of [[z1, r1, 1], [z0, r0, -1]] as const) {
        const t = (z - o[2]) / d[2];
        if (t <= 1e-4 || (best && t >= best.t)) continue;
        const px = ox + d[0] * t; const py = oy + d[1] * t;
        if (px * px + py * py <= rad * rad) best = { t, n: [0, 0, nz] };
      }
      return best;
    }, mat, [c[0] - r, c[1] - r, z0], [c[0] + r, c[1] + r, z1]);
    return this;
  }
  /**
   * A thin upright sheet across the y axis with holes in it: lattices, wheels, rigging.
   * `solid` decides for every point (x, z) whether there is material.
   */
  plate(y: number, x0: number, z0: number, x1: number, z1: number, solid: (x: number, z: number) => boolean, mat: Material): this {
    const k = this.flip ? 0 : 1;
    const n: V3 = [0, 0, 0]; n[k] = 1;
    const back: V3 = [0, 0, 0]; back[k] = -1;
    this.add((o, d) => {
      const t = (y - (o[k] as number)) / (d[k] as number);
      if (t <= 1e-4) return null;
      const x = (o[1 - k] as number) + (d[1 - k] as number) * t;
      const z = o[2] + d[2] * t;
      return x >= x0 && x <= x1 && z >= z0 && z <= z1 && solid(x, z) ? { t, n: (d[k] as number) < 0 ? n : back } : null;
    }, mat, this.v([x0, y, z0]), this.v([x1, y, z1]));
    return this;
  }
  blob(x: number, y: number, z: number, r: number, rz: number, mat: Material, ry = r): this {
    const c = this.v([x, y, z]); const e = this.v([r, ry, rz]);
    this.add((o, d) => {
      const q: V3 = [(o[0] - c[0]) / e[0], (o[1] - c[1]) / e[1], (o[2] - c[2]) / e[2]];
      const w: V3 = [d[0] / e[0], d[1] / e[1], d[2] / e[2]];
      const A = dot(w, w); const B = dot(q, w); const D = B * B - A * (dot(q, q) - 1);
      if (D < 0) return null;
      const t = (-B - Math.sqrt(D)) / A;
      if (t <= 1e-4) return null;
      return { t, n: [(q[0] + w[0] * t) / e[0], (q[1] + w[1] * t) / e[1], (q[2] + w[2] * t) / e[2]] };
    }, mat, [c[0] - e[0], c[1] - e[1], z - rz], [c[0] + e[0], c[1] + e[1], z + rz]);
    return this;
  }
  smokeAt(x: number, y: number, z: number): this { this.smoke.push(this.v([x, y, z])); return this; }
}

export interface Sprite {
  w: number; h: number;
  /** Pixel position of the footprint's top corner (x = 0, y = 0, z = 0). */
  ax: number; ay: number;
  rgba: Uint8ClampedArray;
  /** Night lights on the same canvas, when there are any. */
  lights?: Uint8ClampedArray;
  smoke: [number, number][];
}

const AO_DIRS: V3[] = Array.from({ length: 10 }, (_, i) => {
  const a = i * 2.39996; const z = 0.25 + 0.7 * ((i + 0.5) / 10); const r = Math.sqrt(1 - z * z);
  return [Math.cos(a) * r, Math.sin(a) * r, z] as V3;
});

export function render(m: Model): Sprite {
  const W = (m.flip ? m.h : m.w) * TILE; const H = (m.flip ? m.w : m.h) * TILE;
  let top = 0;
  for (const s of m.solids) top = Math.max(top, s.hi[2] - (s.lo[0] + s.lo[1]) / 2);
  const ax = H; const ay = Math.ceil(top) + 2;
  const w = W + H; const h = ay + (W + H) / 2 + m.drop;
  const rgb = new Int32Array(w * h).fill(-1);
  const depth = new Float32Array(w * h).fill(-1e9);
  const owner = new Int32Array(w * h).fill(-1);
  const face = new Uint8Array(w * h);
  const glow = new Int32Array(w * h).fill(-1);
  const shadow = new Uint8Array(w * h);

  const boxes = m.solids.map((s) => ({
    x0: s.lo[0] - s.hi[1], x1: s.hi[0] - s.lo[1],
    y0: (s.lo[0] + s.lo[1]) / 2 - s.hi[2], y1: (s.hi[0] + s.hi[1]) / 2 - s.lo[2],
  }));
  const VIEW: V3 = [-1, -1, -1];
  const blocked = (o: V3, d: V3, max: number, skipGround: boolean): boolean => {
    for (const s of m.solids) {
      if (skipGround && s.ground) continue;
      const hit = s.hit(o, d);
      if (hit && hit.t < max) return true;
    }
    return false;
  };

  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const sx = px - ax + 0.5; const sy = py - ay + 0.5;
    const o: V3 = [sy + 600 + sx / 2, sy + 600 - sx / 2, 600];
    let best: Hit | null = null; let who = -1;
    for (let i = 0; i < m.solids.length; i++) {
      const b = boxes[i] as (typeof boxes)[number];
      if (sx < b.x0 - 1 || sx > b.x1 + 1 || sy < b.y0 - 1 || sy > b.y1 + 1) continue;
      const hit = (m.solids[i] as Solid).hit(o, VIEW);
      if (hit && (!best || hit.t < best.t - 1e-6)) { best = hit; who = i; }
    }
    if (!best) continue;
    const s = m.solids[who] as Solid;
    const p: V3 = [o[0] - best.t, o[1] - best.t, o[2] - best.t];
    const n = norm([best.n[0] / SX, best.n[1] / SX, best.n[2] / SZ]);
    const f: Face = n[2] > 0.62 ? 'top' : Math.abs(n[1]) >= Math.abs(n[0]) ? 'left' : 'right';
    const ctx: Ctx = f === 'top'
      ? { face: f, u: Math.floor(p[0] + 1e-6), v: Math.floor(p[1] + 1e-6), u0: s.lo[0], u1: s.hi[0], v0: s.lo[1], v1: s.hi[1], p, id: who }
      : f === 'left'
        ? { face: f, u: Math.floor(p[0] + 1e-6), v: Math.floor(p[2] + 1e-6), u0: s.lo[0], u1: s.hi[0], v0: s.lo[2], v1: s.hi[2], p, id: who }
        : { face: f, u: Math.floor(p[1] + 1e-6), v: Math.floor(p[2] + 1e-6), u0: s.lo[1], u1: s.hi[1], v0: s.lo[2], v1: s.hi[2], p, id: who };
    const surf = s.mat.tex?.(ctx) ?? {};
    const q: V3 = [p[0] + best.n[0] * 0.02 / (Math.hypot(...best.n) || 1), p[1] + best.n[1] * 0.02 / (Math.hypot(...best.n) || 1), p[2] + 0.02 * (n[2] >= 0 ? 1 : -1)];
    const lambert = Math.max(0, dot(n, SUN));
    const lit = lambert > 0.02 && !blocked(q, SUN_DIR, 400, true);
    let open = 0;
    for (const d of AO_DIRS) {
      const k = dot(d, n);
      const dir: V3 = k < 0 ? [d[0] - 2 * k * n[0], d[1] - 2 * k * n[1], d[2] - 2 * k * n[2]] : d;
      if (!blocked(q, dir, 9, true) && !(n[2] < 0.5 && p[2] < 2.2)) open++;
    }
    const ao = open / AO_DIRS.length;
    const light = (lit ? lambert * 0.82 : 0) + 0.28 + 0.14 * Math.max(0, n[2]) - (1 - ao) * 0.2;
    const ramp = surf.ramp ?? s.mat.ramp;
    const tone = surf.flat ?? Math.round(light * 4.35 + (surf.tone ?? 0));
    const i = py * w + px;
    if (s.ground && m.shadowOnly) { if (!lit) shadow[i] = 1; continue; }
    rgb[i] = ramp[Math.max(0, Math.min(ramp.length - 1, tone))] as number;
    depth[i] = p[0] + p[1] + p[2];
    owner[i] = who;
    face[i] = f === 'top' ? 1 : f === 'left' ? 2 : 3;
    if (surf.glow !== undefined) glow[i] = surf.glow;
  }

  // Line work: dark contour around solids, soft lines at depth steps, light edges on roofs.
  const out = new Uint8ClampedArray(w * h * 4);
  const lights = new Uint8ClampedArray(w * h * 4);
  let anyLight = false;
  const solid = (i: number): Solid | undefined => m.solids[owner[i] as number];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let c = rgb[i] as number;
    if (c < 0) { if (shadow[i]) out.set([22, 26, 58, 88], i * 4); continue; }
    const me = solid(i) as Solid;
    const draws = me.mat.outline !== false && !me.ground;
    const near = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    if (draws) {
      const edge = near.some((j) => j < 0 || (rgb[j] as number) < 0);
      if (edge) c = mix(c, OUTLINE, 0.5);
      else {
        // In front of something much further away.
        const step = near.some((j) => (depth[i] as number) - (depth[j] as number) > 14 && owner[j] !== owner[i]);
        const down = near[3] as number;
        if (step) c = mix(c, OUTLINE, 0.28);
        else if (face[i] === 1 && face[down] !== 1 && owner[down] === owner[i] && me.hi[2] - me.lo[2] > 1.5) c = mix(c, 0xffffff, 0.22);
      }
    }
    out.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], i * 4);
    const g = glow[i] as number;
    if (g >= 0) { lights.set([(g >> 16) & 255, (g >> 8) & 255, g & 255, 255], i * 4); anyLight = true; }
  }
  return {
    w, h, ax, ay, rgba: out, ...(anyLight ? { lights } : {}),
    smoke: m.smoke.map(([x, y, z]) => [Math.round(x - y), Math.round((x + y) / 2 - z)]),
  };
}
