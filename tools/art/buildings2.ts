import type { Model } from './engine.ts';
import { R } from './palette.ts';
import type { Draw } from './buildings1.ts';
import {
  acUnit, barrelTank, bench, bush, car, curtain, dirt, door, fence, flowers, glow, hedge, lamp, lawn,
  paving, pine, plain, pond, ribbed, roof, sign, soft, stack, tarmac, tree, wall,
} from './parts.ts';

const logs = (m: Model, x: number, y: number, n: number): void => {
  for (let r = 0; r < n; r++) for (let i = 0; i < n - r; i++) {
    m.box(x, y + i * 3 + r * 1.5, r * 2.6, x + 14, y + i * 3 + r * 1.5 + 2.6, r * 2.6 + 2.5, { ramp: R.wood, tex: (c) => (c.face === 'right' ? { ramp: R.sand, tone: 0.6 } : {}) });
  }
};
const medicalCross = (m: Model, side: 'x' | 'y', at: number, p: number, z: number, s = 2): void => {
  // Green on purpose: the red cross is a protected emblem.
  const g = glow('green', 0x9df0b4, 0.6);
  if (side === 'y') m.box(p - s * 1.5, at, z - s * 0.5, p + s * 1.5, at + 0.8, z + s * 0.5, g).box(p - s * 0.5, at, z - s * 1.5, p + s * 0.5, at + 0.8, z + s * 1.5, g);
  else m.box(at, p - s * 1.5, z - s * 0.5, at + 0.8, p + s * 1.5, z + s * 0.5, g).box(at, p - s * 0.5, z - s * 1.5, at + 0.8, p + s * 0.5, z + s * 1.5, g);
};
const bus = (m: Model, x: number, y: number, c: 'orange' | 'teal' = 'orange'): void => {
  m.box(x + 2, y - 0.2, 0, x + 5, y + 6.2, 2, soft('slate', -2)).box(x + 13, y - 0.2, 0, x + 16, y + 6.2, 2, soft('slate', -2));
  m.box(x, y, 1.2, x + 18, y + 6, 8.6, { ramp: R[c], tex: (k) => (k.face === 'top' ? { tone: 0.6 } : k.v >= 4 && k.v < 7 && (k.u - Math.floor(k.u0)) % 4 !== 0 ? { ramp: R.glass, flat: k.face === 'left' ? 4 : 3 } : { tone: 0.3 }) });
};
const sawtooth = (m: Model, x0: number, y0: number, x1: number, y1: number, z: number, n: number): void => {
  const s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    m.shed(x0 + i * s, y0, z, x0 + (i + 1) * s, y1, 7, 'x', { ramp: R.slate, tex: (c) => (c.face === 'left' ? { tone: -0.5 } : { tone: Math.floor(c.p[m.flip ? 0 : 1]) % 5 === 0 ? -0.8 : 0.3 }) });
  }
};

export const industryAndServices: Record<string, Draw> = {
  sawmill(m, lv) {
    m.ground(dirt()).patch(0, 44, 64, 64, dirt('sand'));
    m.box(6, 6, 0, 40, 30, 15, wall('wood', { style: 'plank', win: { w: 4, h: 4, gx: 5, bottom: 7, frame: 'cream' } }));
    m.gable(4, 4, 15, 42, 32, 10, 'x', ribbed('green'), wall('wood', { style: 'plank' }));
    m.box(16, 30, 0, 28, 30.6, 11, plain('slate', -1));
    m.box(42, 8, 0, 56, 22, 9, wall('cream', { style: 'plank', win: { w: 3, h: 4, gx: 3, bottom: 3 } })).shed(41, 7, 9, 58, 23, 5, 'x', ribbed('green'));
    m.box(16, 36, 0, 34, 42, 4, plain('metal')).tube(25, 39, 4, 4.6, 3.4, 3.4, plain('white')).box(12, 37.5, 4, 22, 40.5, 5.6, plain('wood', 0.9));
    logs(m, 42, 30, 2 + lv);
    logs(m, 6, 48, 1 + lv);
    for (let i = 0; i < 2 + lv; i++) m.box(30, 50, i * 2, 44, 58, i * 2 + 1.6, plain('sand', i % 2 ? 0 : 0.5));
    stack(m, 12, 10, 18, 16, 2.2, 'metal', 'slate');
    if (lv > 1) m.box(48, 48, 0, 60, 58, 3, plain('slate')).hip(48, 48, 3, 60, 58, 7, 5, plain('gold'));
    if (lv > 2) barrelTank(m, 58, 30, 3.5, 20);
    pine(m, 60, 6, 0.8);
  },

  brick_factory(m, lv) {
    m.ground(dirt('brick')).patch(0, 46, 64, 64, dirt());
    m.box(6, 8, 0, 44, 36, 18, wall('brick', { style: 'brick', cornice: 'concrete', base: 'slate', win: { w: 4, h: 6, gx: 4, bottom: 6, frame: 'cream', lit: 0.8 } }));
    sawtooth(m, 5, 7, 45, 37, 18, 4);
    stack(m, 52, 13, 0, 46 + lv * 4, 4.4, 'brick', 'cream');
    if (lv > 1) stack(m, 52, 27, 0, 40, 4, 'brick', 'cream');
    m.box(14, 36, 0, 24, 36.6, 11, plain('slate', -0.6));
    sign(m, 'y', 36, 27, 41, 11, 5, 'slate', 'orange');
    for (let k = 0; k < 2 + lv; k++) m.box(6 + k * 11, 50, 0, 14 + k * 11, 57, 5 + (k % 2) * 3, wall('brick', { style: 'brick', roof: 'brick' }));
    if (lv > 2) m.tube(56, 40, 0, 10, 5, 5, plain('brick')).tube(56, 40, 10, 14, 5, 2, plain('brick', 0.5));
    lamp(m, 3, 46, 11);
  },

  textile_factory(m, lv) {
    m.ground(paving('concrete', 8)).patch(0, 50, 64, 64, tarmac());
    const z = [22, 30, 30][lv - 1]!;
    m.box(6, 6, 0, 46, 42, z, wall('cream', { cornice: 'purple', base: 'slate', roof: 'concrete', win: { w: 5, h: 6, gx: 3, gz: 4, bottom: 4, top: 3, lit: 0.8, frame: 'white' } }));
    sawtooth(m, 6, 6, 46, 42, z, 5);
    m.box(46, 12, 0, 58, 36, 14, wall('purple', { style: 'panel', roof: 'concrete', win: { w: 4, h: 4, gx: 3, bottom: 5 } }));
    acUnit(m, 49, 15, 14);
    acUnit(m, 49, 24, 14);
    m.box(12, 42, 0, 20, 42.6, 9, plain('slate')).box(24, 42, 0, 32, 42.6, 9, plain('slate'));
    sign(m, 'y', 42, 14, 40, z - 8, 5, 'purple');
    for (const [x, c] of [[8, 'red'], [14, 'blue'], [20, 'gold'], [26, 'teal'], [32, 'pink']] as const) m.tube(x, 47, 0, 6, 2.4, 2.4, plain(c, 0.5));
    m.box(40, 52, 1.5, 54, 59, 10, plain('white', 0.2)).box(54, 52.4, 1.5, 59, 58.6, 7.5, plain('blue', 0.4));
    m.box(42, 58.8, 0, 46, 59.6, 3, soft('slate', -2)).box(54, 58.4, 0, 57, 59.4, 3, soft('slate', -2));
    if (lv > 2) { stack(m, 55, 8, 0, 34, 2.6, 'metal', 'purple'); m.box(8, 52, 1.5, 22, 59, 10, plain('gold', 0.2)); }
  },

  steel_plant(m, lv) {
    m.ground(paving('slate', 8, 0)).patch(0, 78, 96, 96, dirt());
    m.box(6, 8, 0, 56, 44, 30, wall('metal', { style: 'panel', base: 'slate', cornice: 'orange', win: { w: 6, h: 5, gx: 4, gz: 8, bottom: 14, lit: 0.9 } }));
    m.gable(4, 6, 30, 58, 46, 9, 'x', ribbed('slate'), wall('metal', { style: 'panel' }));
    m.box(18, 44, 0, 34, 44.8, 14, glow('orange', 0xff9a4a, 0.6));
    for (const [x, y] of ([[70, 20], [70, 42], [86, 31]] as const).slice(0, lv === 1 ? 2 : 3)) {
      m.tube(x, y, 0, 18, 8, 6.4, plain('brick', -0.4)).tube(x, y, 18, 34, 6.4, 4, plain('metal')).tube(x, y, 34, 40, 4.6, 3, plain('slate')).tube(x, y, 3, 6, 8.3, 8, glow('orange', 0xff8a3a, 1.2));
    }
    stack(m, 60, 8, 0, 66, 4.4, 'concrete');
    stack(m, 73, 6, 0, 58, 4, 'concrete');
    if (lv > 2) stack(m, 86, 8, 0, 62, 4, 'concrete');
    m.box(56, 18, 22, 64, 22, 25, plain('slate')).box(56, 38, 22, 64, 42, 25, plain('slate'));
    m.box(8, 54, 0, 44, 70, 13, wall('slate', { style: 'panel', roof: 'slate', win: { w: 5, h: 4, gx: 4, bottom: 6 } }));
    m.gable(7, 53, 13, 45, 71, 5, 'x', ribbed('orange'));
    for (let i = 0; i < 3 + lv; i++) m.box(52, 58 + i * 5, 0, 80, 61 + i * 5, 3, plain('metal', 0.6));
    m.blob(16, 86, 0, 9, 9, plain('slate', -1)).blob(35, 87, 0, 8, 8, plain('brick'));
    m.box(86, 54, 0, 88, 56, 24, plain('gold')).box(86, 84, 0, 88, 86, 24, plain('gold')).box(85.6, 52, 24, 88.4, 88, 27, plain('gold', 0.3));
    lamp(m, 48, 74, 16);
  },

  electronics_plant(m, lv) {
    m.ground(paving('concrete', 8, 0.3)).patch(0, 48, 64, 64, lawn());
    const z = [20, 26, 32][lv - 1]!;
    m.box(6, 6, 0, 50, 40, z, wall('white', { style: 'panel', cornice: 'teal', base: 'teal', roof: 'white', win: { w: 9, h: 3, gx: 2, gz: 5, bottom: 7, lit: 0.9, glass: 'teal' } }));
    m.box(50, 14, 0, 58, 36, z - 8, curtain('teal', { floor: 4, bay: 4, lit: 0.8, roof: 'white' }));
    for (let i = 0; i < 2 + lv; i++) {
      m.box(10 + i * 8, 10, z, 15 + i * 8, 30, z + 4, plain('metal', 0.4));
      m.tube(12.5 + i * 8, 16, z + 4, z + 5, 1.8, 1.8, plain('slate')).tube(12.5 + i * 8, 24, z + 4, z + 5, 1.8, 1.8, plain('slate'));
    }
    m.box(20, 40, 0, 36, 46, 10, curtain('glass', { floor: 10, bay: 4, lit: 1, roof: 'teal' }));
    sign(m, 'y', 40, 38, 49, z - 8, 4, 'teal');
    barrelTank(m, 57, 8, 3.4, 16, 'white');
    if (lv > 1) m.tube(48, 12, z, z + 3, 1, 1, soft('metal')).blob(48, 12, z + 6, 3.4, 4, plain('white', 0.4));
    tree(m, 8, 56, 0.6);
    tree(m, 56, 56, 0.6);
    hedge(m, 14, 52, 24, 54, 3);
    hedge(m, 34, 52, 48, 54, 3);
    lamp(m, 29, 56);
  },

  robotics_campus(m, lv) {
    m.ground(lawn()).patch(0, 66, 96, 78, paving('white', 6, -0.6)).patch(42, 66, 54, 96, paving('white', 6, -0.6));
    m.box(8, 8, 0, 56, 46, 22, curtain('slate', { floor: 7, bay: 6, mullion: 'white', lit: 0.8, roof: 'white' }));
    m.box(7, 7, 22, 57, 47, 24, plain('white', 0.4));
    // Research dome
    m.tube(74, 28, 0, 8, 17, 17, curtain('teal', { floor: 8, bay: 3, lit: 1 }));
    const dx = m.flip ? 28 : 74;
    const dy = m.flip ? 74 : 28;
    m.blob(74, 28, 8, 16.4, 20, {
      ramp: R.glass,
      tex: (c) => {
        const a = Math.floor((Math.atan2(c.p[1] - dy, c.p[0] - dx) * 10) / Math.PI);
        const b = Math.floor(c.p[2] / 5);
        if (Math.floor(c.p[2]) % 5 === 0) return { ramp: R.white, tone: -0.4 };
        return { tone: ((a + b) & 1) * 0.6, ...((a * 5 + b * 3) % 4 === 0 ? { glow: 0xa8f0e0 } : {}) };
      },
    });
    const t = 40 + lv * 14;
    m.box(14, 14, 24, 32, 34, t, curtain('teal', { floor: 5, bay: 4, mullion: 'white', lit: 0.6, roof: 'white' }));
    m.box(38, 14, 24, 52, 28, 30, wall('metal', { roof: 'concrete' }));
    acUnit(m, 38, 34, 24, 7);
    acUnit(m, 47, 34, 24, 7);
    m.tube(23, 24, t, t + 5, 1, 1, soft('metal')).tube(23, 24, t + 5, t + 8, 1, 5, plain('white', 0.5));
    m.box(20, 46, 0, 40, 54, 12, curtain('glass', { floor: 12, bay: 5, lit: 1, roof: 'teal' }));
    sign(m, 'y', 46, 42, 55, 14, 5, 'teal');
    // Robot statue
    m.box(45, 70, 0, 51, 76, 2, plain('concrete')).box(46, 71.6, 2, 47.4, 74.4, 5, plain('metal')).box(48.6, 71.6, 2, 50, 74.4, 5, plain('metal'));
    m.box(45.6, 71, 5, 50.4, 75, 10, plain('orange', 0.5)).box(46.2, 71.4, 10.6, 49.8, 74.6, 14, plain('white', 0.4)).box(46.8, 74.6, 11.6, 49.2, 74.9, 13, glow('teal', 0xa8f0e0, 2));
    if (lv > 1) m.box(72, 50, 0, 90, 64, 10, wall('white', { style: 'panel', roof: 'teal', win: { w: 5, h: 4, gx: 2, bottom: 3, lit: 0.9 } }));
    if (lv > 2) m.patch(62, 84, 86, 94, pond());
    for (const [x, y] of [[8, 60], [20, 62], [8, 86], [24, 88], [36, 84], [60, 82], [90, 82]] as const) tree(m, x, y, 0.75);
    lamp(m, 40, 80);
    lamp(m, 56, 80);
  },

  water_well(m, lv) {
    m.ground(lawn()).patch(8, 8, 25, 32, paving('sand', 5, 0));
    if (lv < 3) {
      m.tube(16, 15, 0, 6, 6, 6, wall('rock', { style: 'brick' })).tube(16, 15, 6, 6.1, 4.6, 4.6, pond());
      m.box(10, 14.2, 0, 11.4, 15.6, 17, plain('wood')).box(20.6, 14.2, 0, 22, 15.6, 17, plain('wood'));
      m.gable(8, 9, 16, 24, 21, 7, 'x', roof(lv === 1 ? 'wood' : 'blue'), plain('wood'));
      m.box(11, 14.5, 13, 21, 15.3, 14, soft('wood')).box(15.6, 14.6, 8, 16.2, 15.2, 13, soft('sand')).tube(16, 15, 7, 9.6, 1.5, 1.8, plain('metal'));
      m.tube(25, 24, 0, 3, 1.6, 1.8, plain('wood', 0.5)).tube(6, 25, 0, 3, 1.6, 1.8, plain('wood', 0.5));
      if (lv > 1) m.box(25, 8, 0, 29, 12, 9, wall('blue', { roof: 'slate' }));
    } else {
      for (const [x, y] of [[9, 8], [23, 8], [9, 22], [23, 22]] as const) m.box(x - 1, y - 1, 0, x + 1, y + 1, 24, plain('metal', -0.3));
      m.box(8, 14.5, 11, 24, 15.5, 12, soft('metal')).box(15.5, 7, 11, 16.5, 23, 12, soft('metal'));
      m.tube(16, 15, 0, 24, 1.4, 1.4, plain('blue'));
      m.tube(16, 15, 24, 40, 10, 10, { ramp: R.blue, tex: (c) => (Math.floor(c.p[2]) % 8 === 0 ? { tone: -0.7 } : {}) });
      m.tube(16, 15, 40, 47, 10.6, 1, plain('white', 0.2));
    }
    bush(m, 4, 29, 2.2);
    bush(m, 28, 29, 2.4, lv > 1 ? 'blossom' : 'leaf');
    tree(m, 28, 4, 0.5);
  },

  water_plant(m, lv) {
    m.ground(paving('concrete', 8, 0.2)).patch(0, 0, 64, 5, lawn());
    for (const [x, y] of ([[16, 46], [44, 48], [49, 22]] as const).slice(0, lv === 1 ? 2 : 3)) {
      m.tube(x, y, 0, 5, 12, 12, plain('concrete', 0.2)).tube(x, y, 5, 5.1, 10.4, 10.4, pond()).tube(x, y, 5, 8, 1.4, 1.4, plain('metal'));
      m.box(x - 11, y - 0.7, 7, x + 11, y + 0.7, 8, soft('slate')).box(x - 1, y - 1, 8, x + 1, y + 1, 10, soft('gold'));
    }
    m.box(6, 7, 0, 32, 26, 14, wall('blue', { cornice: 'white', base: 'concrete', roof: 'concrete', win: { w: 4, h: 5, gx: 3, bottom: 5, frame: 'white' } }));
    acUnit(m, 10, 11, 14);
    acUnit(m, 20, 11, 14);
    door(m, 'y', 26, 17, 4, 8, 'white', true);
    if (lv > 1) m.tube(40, 10, 0, 22, 1.2, 1.2, plain('metal')).blob(40, 10, 26, 6, 8, plain('white', 0.2));
    if (lv > 2) barrelTank(m, 60, 40, 3.6, 18, 'blue');
    m.box(28, 44, 1, 32, 47, 3.5, plain('blue')).box(26, 32, 1, 29, 44, 3.5, plain('blue'));
    lamp(m, 30, 60, 11);
  },

  power_station(m, lv) {
    m.ground(paving('slate', 8, 0.4));
    m.box(6, 24, 0, 40, 46, 20, wall('concrete', { style: 'panel', cornice: 'gold', base: 'slate', roof: 'slate', win: { w: 4, h: 6, gx: 4, gz: 5, bottom: 5, lit: 0.9 } }));
    m.box(10, 28, 20, 34, 40, 26, wall('metal', { roof: 'slate', style: 'panel' }));
    const tower = (x: number, y: number, h: number): void => {
      m.tube(x, y, 0, h * 0.62, 9.4, 6.2, plain('concrete', 0.2)).tube(x, y, h * 0.62, h, 6.2, 7.2, plain('concrete', 0.4)).tube(x, y, h, h + 0.1, 6, 6, soft('slate', -2));
      m.smokeAt(x, y, h + 1);
    };
    tower(14, 12, 40);
    tower(37, 12, 40);
    const sy = lv > 2 ? 40 : 30;
    if (lv > 2) tower(54, 22, 34);
    stack(m, 50, sy, 0, 50, 3.4);
    if (lv > 1) stack(m, 58, sy, 0, 44, 3);
    for (const x of [44, 53]) {
      m.box(x, 48, 0, x + 6, 54, 6, plain('green'));
      for (const d of [1, 3, 5]) m.box(x + d - 0.4, 50.6, 6, x + d + 0.4, 51.4, 10, soft('white'));
    }
    fence(m, 41, 58, 62, 58.5, 'metal', 5);
    m.blob(12, 55, 0, 6.5, 7, plain('slate', -1.2)).blob(20, 57, 0, 5, 5, plain('slate', -1.2));
    m.box(28, 46, 0, 36, 46.6, 10, plain('gold', -0.3));
    sign(m, 'y', 46, 9, 23, 13, 5, 'gold', 'slate');
    lamp(m, 33, 58, 12);
  },

  solar_farm(m, lv) {
    m.ground(lawn('meadow'));
    const k = m.flip ? 1 : 0;
    for (let r = 0; r < 4; r++) for (let i = 0; i < 2; i++) {
      if (r === 0 && i === 0 && lv < 3) continue;
      const x = 4 + i * 29;
      const y = 4 + r * 14.5;
      m.shed(x, y, 3, x + 26, y + 9, 7, 'y', {
        ramp: R.blue,
        tex: (c) => (Math.floor(c.p[k] - x) % 5 === 0 || Math.floor(c.p[1 - k]! - y) % 4 === 0 ? { ramp: R.metal, tone: -0.4 } : { tone: Math.floor((c.p[0] + c.p[1]) / 9) % 3 === 0 ? 0.9 : -0.2 }),
      });
      for (const d of [3, 22]) m.box(x + d, y + 3, 0, x + d + 1, y + 4, 4, soft('metal'));
    }
    if (lv < 3) { m.box(5, 4, 0, 22, 14, 10, wall('white', { cornice: 'teal', roof: 'teal', win: { w: 3, h: 4, gx: 3, bottom: 3 } })); door(m, 'y', 14, 15, 4, 7, 'teal', true); }
    if (lv > 1) for (const [x, y] of [[61, 4], [30.5, 62]] as const) {
      m.tube(x, y, 0, 34, 0.9, 0.5, plain('white'));
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + 0.5;
        for (let s = 1; s < 8; s++) {
          const bx = x + Math.cos(a) * s * 1.1;
          const bz = 34 + Math.sin(a) * s * 1.6;
          m.box(bx - 0.5, y + 0.8, bz - 0.6, bx + 0.5, y + 1.4, bz + 0.6, soft('white', 0.4));
        }
      }
    }
  },

  school(m, lv) {
    m.ground(lawn()).patch(26, 44, 38, 64, paving('sand', 5, 0)).patch(2, 48, 24, 62, paving('orange', 30, 0.2));
    const z = [17, 26, 26][lv - 1]!;
    m.box(6, 10, 0, 58, 32, z, wall('orange', { style: 'brick', base: 'concrete', cornice: 'white', win: { w: 4, h: 5, gx: 3, gz: 4, bottom: 5, top: 3, frame: 'white' } }));
    m.hip(4.5, 8.5, z, 59.5, 33.5, 8, 10, roof('blue'));
    m.box(24, 32, 0, 40, 42, z + 3, wall('cream', { base: 'concrete', cornice: 'white', win: { w: 3, h: 5, gx: 2, gz: 4, bottom: 10, top: 2, lit: 0.9 } }));
    m.gable(23, 30, z + 3, 41, 43.5, 8, 'y', roof('blue'), plain('cream', 0.4));
    door(m, 'y', 42, 29, 6, 8, 'red', true);
    m.box(29, 18, z + 7, 35, 24, z + 14, plain('white', 0.2)).hip(28, 17, z + 14, 36, 25, 7, 3.8, roof('red'));
    m.box(44, 50, 0, 45, 51, 24, soft('metal')).box(45, 50.2, 18, 53, 50.8, 23, soft('red', 0.8));
    // Playground
    m.box(5, 50, 0, 6, 51, 8, soft('red')).box(14, 50, 0, 15, 51, 8, soft('red')).box(5, 50.2, 8, 15, 50.8, 9, soft('red')).box(8, 50.3, 2.5, 10, 51.6, 3.1, soft('gold'));
    m.shed(17, 56, 0, 23, 59, 6, 'y', plain('teal', 0.5));
    if (lv > 2) m.patch(44, 53, 62, 62, { ramp: R.brick, outline: false, tex: (c) => ({ tone: c.v % 9 === 0 || c.u % 9 === 0 ? 2.5 : 0 }) });
    tree(m, 58, 40, 0.8);
    tree(m, 5, 40, 0.8);
    bush(m, 22, 45, 2.2);
    bush(m, 42, 45, 2.2);
  },

  clinic(m, lv) {
    m.ground(paving('concrete', 6, 0.1)).patch(0, 27, 8, 32, lawn()).patch(24, 27, 32, 32, lawn());
    const z = [17, 27, 37][lv - 1]!;
    m.box(4, 4, 0, 28, 24, z, wall('white', { cornice: 'teal', base: 'teal', roof: 'concrete', win: { w: 4, h: 5, gx: 3, gz: 5, bottom: 11, top: 2, lit: 0.8, faces: 'left' } }));
    m.box(10, 24, 0, 22, 28, 8, curtain('glass', { floor: 8, bay: 4, lit: 1, roof: 'white' })).box(9, 24, 8, 23, 29.5, 9.4, plain('red', 0.5));
    medicalCross(m, 'x', 28, 14, z - 7, 2.4);
    m.box(12, 12, z, 22, 22, z + 6, wall('white', { roof: 'teal' }));
    medicalCross(m, 'y', 22, 17, z + 3, 1.6);
    acUnit(m, 6, 7, z);
    bush(m, 4, 29.5, 2);
    bush(m, 28, 29.5, 2);
  },

  sanitation_depot(m, lv) {
    m.ground(tarmac()).patch(0, 0, 32, 3, lawn());
    const z = [13, 15, 18][lv - 1]!;
    m.box(3, 4, 0, 29, 18, z, wall('green', { style: 'panel', cornice: 'gold', roof: 'concrete' }));
    m.box(6, 18, 0, 14, 18.6, 9, plain('metal', 0.6)).box(17, 18, 0, 25, 18.6, 9, plain('metal', 0.6));
    acUnit(m, 7, 7, z);
    if (lv > 2) acUnit(m, 18, 7, z);
    m.box(5, 22, 1.4, 14, 27, 7.6, plain('green', 0.6));
    m.box(14, 22.3, 1.4, 18, 26.7, 6, { ramp: R.white, tex: (c) => (c.v >= 3 && c.face !== 'top' ? { ramp: R.glass, flat: 3 } : {}) });
    m.box(6, 26.8, 0, 8.6, 27.4, 2.4, soft('slate', -2)).box(14, 26.6, 0, 16.6, 27.2, 2.4, soft('slate', -2));
    for (const [x, c] of ([[21, 'blue'], [24.5, 'gold'], [28, 'red']] as const).slice(0, 1 + lv)) m.box(x, 27, 0, x + 2.8, 30, 4.2, plain(c, 0.3)).box(x - 0.2, 26.8, 4.2, x + 3, 30.2, 5, plain(c, 0.8));
    sign(m, 'x', 29, 6, 16, z - 6, 4, 'gold', 'slate');
  },

  university(m, lv) {
    m.ground(lawn()).patch(42, 52, 54, 96, paving('sand', 6, 0)).patch(0, 70, 96, 78, paving('sand', 6, 0));
    const stone = wall('cream', { style: 'block', base: 'concrete', cornice: 'white', roof: 'concrete', win: { w: 3, h: 7, gx: 4, gz: 4, bottom: 5, top: 4, lit: 0.7, frame: 'white' } });
    const z = [24, 30, 36][lv - 1]!;
    m.box(8, 10, 0, 88, 40, z, stone);
    m.gable(6.5, 8.5, z, 36, 41.5, 10, 'x', roof('red')).gable(60, 8.5, z, 89.5, 41.5, 10, 'x', roof('red'));
    m.box(8, 40, 0, 26, 64, z - 6, stone).gable(6.5, 38, z - 6, 27.5, 65.5, 9, 'y', roof('red'), plain('cream'));
    m.box(70, 40, 0, 88, 64, z - 6, stone).gable(68.5, 38, z - 6, 89.5, 65.5, 9, 'y', roof('red'), plain('cream'));
    // Domed hall
    m.box(36, 8, 0, 60, 44, z + 6, stone);
    for (const x of [37, 42, 47, 52, 57]) m.box(x, 50, 2, x + 2, 52, z - 4, plain('white', 0.4));
    m.box(35, 44, 0, 61, 54, 2, plain('concrete', 0.5)).box(35, 44, z - 4, 61, 53, z - 1, plain('white', 0.2)).gable(34, 43, z - 1, 62, 53.6, 8, 'y', roof('red'), plain('cream', 0.5));
    door(m, 'y', 44, 45, 6, 11, 'wood', true);
    const cx = m.flip ? 26 : 48;
    const cy = m.flip ? 48 : 26;
    m.tube(48, 26, z + 6, z + 14, 10, 10, { ramp: R.cream, tex: (c) => (Math.floor(Math.atan2(c.p[1] - cy, c.p[0] - cx) * 5) % 2 === 0 && c.p[2] > z + 8 && c.p[2] < z + 13 ? { ramp: R.glass, flat: 2, glow: 0xffe49a } : {}) });
    m.blob(48, 26, z + 14, 9.6, 13, plain('teal', 0.2)).tube(48, 26, z + 26, z + 31, 1.8, 1.8, plain('cream')).tube(48, 26, z + 31, z + 35, 2, 0.2, plain('gold'));
    if (lv > 1) m.tube(48, 74, 0, 3, 5, 5, plain('concrete')).tube(48, 74, 3, 3.1, 4, 4, pond()).tube(48, 74, 3, 9, 1, 1, plain('white'));
    else m.box(46, 72, 0, 50, 76, 4, plain('concrete')).box(47, 73, 4, 49, 75, 11, plain('teal', 0.4));
    for (const [x, y] of [[33, 62], [63, 62], [8, 86], [24, 88], [36, 84], [62, 86], [76, 88], [90, 84]] as const) tree(m, x, y, 0.8, (x + y) % 3 === 0 ? 'autumn' : 'leaf');
    lamp(m, 39, 80);
    lamp(m, 57, 80);
    bench(m, 28, 80);
    bench(m, 64, 80);
  },

  hospital(m, lv) {
    m.ground(paving('concrete', 8, 0.2)).patch(0, 52, 20, 64, lawn()).patch(46, 52, 64, 64, lawn());
    const z = [40, 52, 66][lv - 1]!;
    const w = wall('white', { cornice: 'teal', base: 'slate', roof: 'concrete', win: { w: 4, h: 5, gx: 3, gz: 5, bottom: 8, top: 14, lit: 0.75 } });
    m.box(8, 8, 0, 36, 42, z, w).box(36, 8, 0, 58, 34, z - 16, w);
    medicalCross(m, 'y', 42, 22, z - 8, 3);
    medicalCross(m, 'x', 58, 21, z - 24, 2.6);
    const hx = m.flip ? 21 : 47;
    const hy = m.flip ? 47 : 21;
    m.tube(47, 21, z - 16, z - 15, 8.6, 8.6, {
      ramp: R.slate,
      tex: (c) => {
        const dx = c.p[0] - hx;
        const dy = c.p[1] - hy;
        const d = Math.hypot(dx, dy);
        if (d > 6.8 && d < 8) return { ramp: R.gold, tone: 0.6 };
        return (Math.abs(Math.abs(dx) - 2.4) < 0.8 && Math.abs(dy) < 3.6) || (Math.abs(dy) < 0.8 && Math.abs(dx) < 2.4) ? { ramp: R.white, tone: 0.4 } : {};
      },
    });
    m.box(13, 13, z, 24, 26, z + 8, wall('white', { roof: 'teal' }));
    acUnit(m, 27, 12, z);
    acUnit(m, 27, 21, z);
    m.box(16, 42, 0, 32, 50, 10, curtain('glass', { floor: 10, bay: 4, lit: 1, roof: 'white' })).box(14, 42, 10, 34, 52, 11.6, plain('red', 0.5));
    // Ambulance
    m.box(38, 40, 1.4, 50, 46, 8, { ramp: R.white, tex: (c) => (c.face !== 'top' && c.v === 4 ? { ramp: R.red, tone: 1 } : { tone: 0.2 }) });
    m.box(50, 40.4, 1.4, 54, 45.6, 6, { ramp: R.white, tex: (c) => (c.face !== 'top' && c.v >= 3 ? { ramp: R.glass, flat: 3 } : {}) });
    m.box(48, 42, 8, 50, 44, 9.4, glow('red', 0xff6a5a, 2)).box(39, 45.8, 0, 42, 46.6, 2.6, soft('slate', -2)).box(49, 45.8, 0, 52, 46.6, 2.6, soft('slate', -2));
    tree(m, 6, 58, 0.7);
    tree(m, 14, 60, 0.5);
    tree(m, 58, 58, 0.7);
    lamp(m, 24, 58);
    lamp(m, 40, 58);
  },

  bus_depot(m, lv) {
    m.ground(tarmac()).patch(0, 0, 64, 4, lawn());
    m.box(5, 5, 0, 59, 22, 14, wall('teal', { cornice: 'gold', base: 'slate', roof: 'concrete', win: { w: 6, h: 6, gx: 3, bottom: 4, lit: 0.9 } }));
    acUnit(m, 10, 9, 14);
    acUnit(m, 20, 9, 14);
    if (lv > 1) m.box(36, 7, 14, 56, 20, 23, wall('teal', { cornice: 'gold', roof: 'concrete', win: { w: 4, h: 4, gx: 3, bottom: 3, lit: 0.9 } }));
    for (const x of [6, 30, 54]) m.box(x, 34, 0, x + 1.4, 35.4, 13, plain('metal'));
    const k = m.flip ? 1 : 0;
    m.box(3, 28, 13, 60, 41, 14.4, { ramp: R.teal, tex: (c) => ({ tone: Math.floor(c.p[k]) % 8 === 0 ? -0.6 : 0.4 }) });
    bus(m, 6, 48);
    if (lv > 1) bus(m, 34, 48, 'teal');
    if (lv > 2) bus(m, 20, 56);
    for (let x = 4; x < 62; x += 10) m.patch(x, 44, x + 5, 45, soft('gold', 0.4));
    lamp(m, 61, 46, 14);
    lamp(m, 2.5, 46, 14);
  },

  airport(m, lv) {
    m.ground(lawn('meadow')).patch(0, 66, 128, 128, tarmac()).patch(0, 58, 128, 66, paving('concrete', 8));
    m.patch(2, 94, 126, 122, { ramp: R.slate, outline: false, tex: () => ({ tone: -1.2 }) });
    for (let x = 12; x < 116; x += 14) m.patch(x, 107, x + 8, 109, soft('white', 0.6));
    m.patch(2, 95, 126, 96, soft('white', 0.4)).patch(2, 120, 126, 121, soft('white', 0.4));
    for (let y = 98; y < 120; y += 4) m.patch(4, y, 11, y + 2, soft('white', 0.6));
    for (let x = 8; x < 126; x += 16) for (const y of [93, 123]) m.box(x, y, 0, x + 1, y + 1, 1.4, glow('gold', 0xfff0bd));
    // Terminal
    const k = m.flip ? 1 : 0;
    m.box(10, 20, 0, 92, 50, 18, curtain('glass', { floor: 9, bay: 6, mullion: 'white', lit: 0.9 }));
    m.gable(8, 16, 18, 94, 54, 9, 'x', { ramp: R.white, tex: (c) => ({ tone: Math.floor(c.p[k]) % 10 === 0 ? -0.8 : 0 }) });
    sign(m, 'y', 50, 36, 66, 11, 6, 'blue');
    m.box(30, 50, 6, 35, 70, 10, plain('white')).box(66, 50, 6, 71, 70, 10, plain('white'));
    // Control tower
    const t = 46 + lv * 8;
    m.tube(108, 30, 0, t, 5, 4, plain('concrete', 0.4)).tube(108, 30, t, t + 3, 5, 9, plain('white'));
    m.tube(108, 30, t + 3, t + 10, 9, 9.6, { ramp: R.glass, tex: () => ({ tone: 0.6, glow: 0xffe49a }) }).tube(108, 30, t + 10, t + 13, 10, 5, plain('white', 0.4));
    m.box(107.5, 29.5, t + 13, 108.5, 30.5, t + 22, soft('metal')).box(107, 29, t + 22, 109, 31, t + 24, glow('red', 0xff6a5a, 2));
    const plane = (x: number, y: number, c: 'red' | 'blue' | 'teal'): void => {
      m.box(x + 1, y + 10, 3.4, x + 30, y + 15, 9, { ramp: R.white, tex: (q) => (q.face !== 'top' && q.v === 7 ? { ramp: R.glass, flat: 2 } : q.face !== 'top' && q.v === 5 ? { ramp: R[c], tone: 0.4 } : { tone: 0.2 }) });
      m.blob(x + 30, y + 12.5, 6.2, 4, 2.9, plain('white', 0.2), 2.5);
      m.box(x + 11, y, 4, x + 18, y + 25, 5, plain('white', 0.3)).box(x + 1, y + 6.5, 8, x + 5, y + 18.5, 8.8, plain('white')).shed(x, y + 12, 9, x + 7, y + 13, 9, 'x', plain(c, 0.5));
      for (const d of [4, 18]) m.box(x + 13, y + d, 2, x + 19, y + d + 3, 4, plain('slate'));
      for (const [a, d] of [[26, 12], [12, 9], [12, 15]] as const) m.box(x + a, y + d, 0, x + a + 1.5, y + d + 1.5, 3.4, soft('slate', -1.5));
    };
    plane(22, 66, 'red');
    if (lv > 1) plane(60, 66, 'blue');
    if (lv > 2) plane(64, 95, 'teal');
    m.box(98, 68, 0, 124, 90, 16, wall('metal', { style: 'panel', cornice: 'blue' })).gable(97, 67, 16, 125, 91, 8, 'y', ribbed('blue'), plain('metal')).box(102, 90, 0, 120, 90.7, 13, plain('slate', -0.4));
    for (const [x, y] of [[6, 8], [70, 7], [86, 8], [100, 10], [120, 8], [122, 46]] as const) tree(m, x, y, 0.9);
    for (const [x, c] of [[14, 'red'], [28, 'blue'], [42, 'gold'], [56, 'white']] as const) car(m, x, 6, 'x', c);
  },

  small_park(m, lv) {
    m.ground(lawn()).patch(13, 0, 19, 32, paving('sand', 4, 0.2)).patch(0, 13, 32, 19, paving('sand', 4, 0.2));
    tree(m, 6, 6, 0.85);
    tree(m, 26, 7, 0.75, 'leaf', 9);
    tree(m, 6, 26, 0.7, 'blossom', 2);
    if (lv === 1) bench(m, 21, 22);
    else {
      m.tube(16, 16, 0, 2.6, 5, 5, plain('concrete')).tube(16, 16, 2.6, 2.7, 4, 4, pond()).tube(16, 16, 2.6, 7, 0.8, 0.8, plain('white')).tube(16, 16, 7, 8, 2, 2.4, plain('white'));
      bench(m, 21, 21);
    }
    m.patch(22, 25, 30, 30, flowers('red'));
    if (lv > 2) { m.patch(1, 20, 4, 24, flowers('gold')); lamp(m, 21, 12, 10); lamp(m, 11, 21, 10); } else bush(m, 26, 28, 1.8, 'blossom');
  },

  city_park(m, lv) {
    m.ground(lawn()).patch(28, 0, 35, 64, paving('sand', 5, 0.2)).patch(0, 28, 64, 35, paving('sand', 5, 0.2));
    m.tube(47, 17, 0, 0.4, 12, 12, dirt('sand')).tube(47, 17, 0.4, 0.5, 10.6, 10.6, pond()).blob(44, 15, 1.4, 1.4, 1.4, plain('white')).blob(50, 20, 1.4, 1.4, 1.4, plain('white'));
    m.tube(31.5, 31.5, 0, 3, 8, 8, plain('concrete', 0.2)).tube(31.5, 31.5, 3, 3.1, 6.8, 6.8, pond()).tube(31.5, 31.5, 3, 8, 1.4, 1, plain('white')).tube(31.5, 31.5, 8, 9.4, 3, 3.8, plain('white')).tube(31.5, 31.5, 9.4, 13, 0.8, 0.6, plain('white'));
    if (lv > 1) {
      for (const [x, y] of [[9, 43], [21, 43], [9, 55], [21, 55]] as const) m.box(x, y, 0, x + 1.4, y + 1.4, 13, plain('white'));
      m.box(8, 42, 0, 23.4, 57.4, 1.4, plain('concrete')).hip(7, 41, 13, 24.4, 58.4, 9, 8, roof('teal'));
    } else { tree(m, 14, 48, 1.1); tree(m, 22, 58, 0.8, 'autumn'); }
    if (lv > 2) m.patch(40, 40, 62, 62, flowers('pink')).box(50, 50, 0, 53, 53, 3, plain('concrete')).tube(51.5, 51.5, 3, 12, 1.4, 1, plain('gold', 0.4));
    else m.patch(44, 46, 58, 54, flowers('red'));
    pine(m, 60, 5, 0.9);
    for (const [x, y, kind] of [[7, 7, 'leaf'], [20, 8, 'blossom'], [10, 21, 'leaf'], [59, 25, 'leaf'], [4, 60, 'leaf'], [60, 40, 'autumn'], [40, 60, 'leaf'], [24, 20, 'leaf']] as const) tree(m, x, y, 0.95, kind);
    bench(m, 38, 24);
    bench(m, 24, 37);
    lamp(m, 26, 26, 11);
    lamp(m, 38, 38, 11);
  },

  stadium(m, lv) {
    m.ground(paving('concrete', 8, 0.2));
    const h = [20, 27, 34][lv - 1]!;
    m.patch(24, 24, 72, 72, {
      ramp: R.grass, outline: false,
      tex: (c) => {
        const u = c.u - 48;
        const v = c.v - 48;
        const line = Math.abs(Math.hypot(u, v) - 7) < 0.7 || Math.abs(m.flip ? v : u) < 0.6 || Math.abs(Math.max(Math.abs(u), Math.abs(v)) - 21) < 0.6;
        return line ? { ramp: R.white, tone: 0.2 } : { tone: Math.floor((m.flip ? c.v : c.u) / 6) % 2 ? 0.7 : 0 };
      },
    });
    const crowd = [R.gold, R.red, R.blue, R.white, R.blue];
    const seats = { ramp: R.blue, tex: (c: { face: string; u: number; v: number }) => (c.face === 'top' ? { ramp: crowd[(Math.floor(c.u / 2) * 7 + Math.floor(c.v / 2) * 3) % 5]!, tone: 0 } : {}) };
    const facade = wall('white', { base: 'blue', cornice: 'blue', win: { w: 5, h: 5, gx: 4, bottom: 4, lit: 0.9 } });
    for (let i = 0; i < 5; i++) {
      const o = 6 + i * 3.4;
      const back = h * (1 - i / 5);
      const front = 14 * (1 - i / 5);
      m.box(o, o, 0, o + 3.4, 96 - o, back, seats).box(o, o, 0, 96 - o, o + 3.4, back, seats);
      m.box(96 - o - 3.4, o, 0, 96 - o, 96 - o, front, i ? seats : facade).box(o, 96 - o - 3.4, 0, 96 - o, 96 - o, front, i ? seats : facade);
    }
    for (const [x, y] of [[7, 7], [86, 7], [7, 86], [86, 86]] as const) m.box(x, y, 0, x + 2, y + 2, h + 20, plain('metal')).box(x - 2, y - 1, h + 20, x + 4, y + 3, h + 26, glow('white', 0xffffff, 1.6));
    if (lv > 1) m.box(4, 4, h + 3, 18, 92, h + 4.6, plain('white', 0.3)).box(18, 4, h + 3, 92, 18, h + 4.6, plain('white', 0.3));
    if (lv > 2) sign(m, 'y', 20, 38, 58, h + 5, 10, 'slate', 'gold');
    m.box(40, 90, 0, 56, 94, 17, wall('blue', { roof: 'blue' }));
    sign(m, 'y', 94, 42, 54, 10, 5, 'gold', 'slate');
  },
};
