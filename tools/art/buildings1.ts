import type { Model } from './engine.ts';
import {
  acUnit, awning, barrelTank, bench, bush, car, chimney, crate, crop, curtain, dirt, door, fence, flowers, foliage, glow, hedge,
  lamp, lawn, paving, plain, pond, roof, sign, soft, stripes, tarmac, tree, wall,
} from './parts.ts';

export type Draw = (m: Model, level: number) => void;

export const homesFarmsShops: Record<string, Draw> = {
  town_hall(m, lv) {
    m.ground(paving('sand', 8, 0));
    m.patch(0, 0, 64, 12, lawn()).patch(0, 12, 10, 64, lawn()).patch(54, 12, 64, 64, lawn());
    const z = lv === 1 ? 15 : lv === 2 ? 20 : 26;
    const stone = wall('cream', { win: { w: 3, h: 6, gx: 4, gz: 4, bottom: 4, lit: 0.8, frame: 'white' }, base: 'concrete', cornice: 'white', style: 'block', roof: 'concrete' });
    m.box(12, 10, 0, 52, 40, z, stone);
    m.hip(11, 9, z, 53, 41, 8, 12, roof('teal'));
    // Portico
    m.box(23, 40, 0, 41, 47, 1.6, plain('concrete', 0.4));
    for (const x of [24, 29, 34, 39]) m.box(x, 44.5, 1.6, x + 1.8, 46.4, 12, plain('white', 0.3));
    m.box(23, 39, 12, 41, 47, 14, plain('white', 0.2));
    m.gable(22, 39, 14, 42, 47.5, 6, 'y', roof('teal'), plain('cream', 0.6));
    door(m, 'y', 40, 30, 5, 9, 'wood', true);
    // Clock tower
    const t = z + (lv === 1 ? 16 : lv === 2 ? 22 : 30);
    m.box(26, 19, z, 38, 31, t, wall('cream', { cornice: 'white', style: 'block' }));
    m.box(29.5, 31, t - 9, 34.5, 31.6, t - 4, glow('white', 0xfff0bd, 2)).box(38, 22.5, t - 9, 38.6, 27.5, t - 4, glow('white', 0xfff0bd, 2));
    m.hip(25, 18, t, 39, 32, 13, 6.6, roof('teal'));
    m.box(31.6, 24.6, t + 12, 32.4, 25.4, t + 20, soft('gold')).box(32.4, 24.8, t + 16, 37, 25.2, t + 20, soft('red', 0.8));
    if (lv > 1) { m.patch(22, 50, 42, 60, flowers('red')); m.tube(32, 55, 0, 2.5, 5, 5, plain('concrete')); m.tube(32, 55, 2.5, 2.6, 4, 4, pond()); m.tube(32, 55, 2.5, 6, 1, 0.6, plain('white')); }
    if (lv > 2) { for (const [x, y] of [[16, 41], [44, 41]] as const) { m.box(x, y, 0, x + 1, y + 1, 18, soft('metal')); m.box(x + 1, y, 13, x + 6, y + 0.6, 18, soft('blue', 0.8)); } }
    tree(m, 5, 24, 0.9); tree(m, 58, 24, 0.9); tree(m, 6, 48, 0.8, 'leaf', 4); tree(m, 59, 48, 0.8, 'leaf', 5);
    lamp(m, 18, 52); lamp(m, 46, 52);
  },

  small_house(m, lv) {
    m.ground(lawn()).patch(13, 22, 18, 32, paving('sand', 4, 0.2));
    const r = (['red', 'blue', 'purple'] as const)[lv - 1]!;
    const z = [10, 11, 15][lv - 1]!;
    m.box(6, 5, 0, 25, 21, z, wall('cream', { win: { w: 3, h: 4, gx: 8, gz: 4, bottom: 4, margin: 3, frame: 'white' }, base: 'brick' }));
    m.gable(4.5, 3.5, z, 26.5, 22.5, 10, 'x', roof(r), plain('cream', -0.2));
    chimney(m, 9, 8, z + 4, z + 13);
    m.smokeAt(10.5, 9.5, z + 14);
    door(m, 'y', 21, 13.5, 4, 8, 'teal', true);
    if (lv > 1) { m.shed(12, 21.4, 9, 19, 25, 2, 'y', roof(r)); m.box(25, 8, 0, 29, 18, 7, wall('cream', { win: { w: 3, h: 3, gx: 3, bottom: 3, margin: 2 } })).shed(25, 7, 7, 30, 19, 3, 'x', roof(r)); }
    if (lv > 2) m.box(12, 17, z, 18, 22.6, z + 7, wall('white', { win: { w: 3, h: 3, bottom: 2, margin: 1 } })).gable(11, 16, z + 7, 19, 23.2, 4, 'y', roof(r), plain('white'));
    fence(m, 1, 29, 11, 29.5); fence(m, 20, 29, 30, 29.5);
    tree(m, 28, 26, 0.55); bush(m, 4, 25, 2.2); bush(m, 9, 26, 1.8, 'blossom');
  },

  family_house(m, lv) {
    m.ground(lawn()).patch(19, 20, 29, 32, paving('concrete', 5, 0));
    const r = (['teal', 'slate', 'red'] as const)[lv - 1]!;
    const body = (['orange', 'blue', 'cream'] as const)[lv - 1]!;
    const z = [18, 19, 25][lv - 1]!;
    m.box(4, 4, 0, 20, 22, z, wall(body, { style: 'plank', win: { w: 3, h: 4, gx: 4, gz: 5, bottom: 4, frame: 'white' }, base: 'concrete' }));
    m.gable(2.5, 2.5, z, 21.5, 23.5, 10, 'y', roof(r), wall(body, { style: 'plank' }));
    m.box(20, 6, 0, 29, 20, 10, wall('white', { style: 'plank' }));
    m.gable(20, 4.5, 10, 30.5, 21.5, 6, 'x', roof(r), plain('white'));
    m.box(21.5, 20, 0, 27.5, 20.6, 7, { ramp: plain('concrete').ramp, tex: (c) => ({ tone: c.v % 2 === 0 ? -0.6 : 0.5 }) });
    door(m, 'y', 22, 9, 4, 8, 'red', true);
    chimney(m, 7, 7, z + 2, z + 13);
    m.smokeAt(8.5, 8.5, z + 14);
    m.shed(7, 22, 9, 15, 26, 2.5, 'y', roof(r));
    if (lv > 1) car(m, 22, 22, 'y', 'red'); else bush(m, 25, 28, 1.8, 'blossom');
    if (lv > 2) { m.box(20, 7, 10, 28, 19, 18, wall(body, { style: 'plank', win: { w: 3, h: 4, gx: 3, bottom: 3 } })); m.gable(19, 5.5, 18, 29.5, 20.5, 6, 'x', roof(r), plain(body)); }
    tree(m, 4, 28, 0.6); bush(m, 10, 28, 2); bush(m, 15, 29, 1.8, 'blossom');
  },

  apartment(m, lv) {
    m.ground(paving('concrete', 6)).patch(0, 27, 10, 32, lawn()).patch(19, 27, 32, 32, lawn());
    const z = [32, 44, 58][lv - 1]!;
    const w = wall((['brick', 'orange', 'blue'] as const)[lv - 1]!, { style: lv === 1 ? 'brick' : 'plain', win: { w: 3, h: 5, gx: 3, gz: 4, bottom: 8, top: 4, frame: 'cream' }, base: 'concrete', cornice: 'cream', roof: 'concrete' });
    m.box(4, 4, 0, 28, 26, z, w);
    for (let k = 13; k < z - 8; k += 9) m.box(12, 26, k, 20, 28.5, k + 1, plain('metal', 0.4)).box(12, 28, k + 1, 20, 28.5, k + 3, soft('slate'));
    m.box(3.5, 3.5, z, 28.5, 5, z + 2, plain('cream')).box(3.5, 5, z, 5, 26.5, z + 2, plain('cream'));
    m.box(8, 8, z, 15, 15, z + 6, wall('cream', { roof: 'concrete' }));
    acUnit(m, 20, 9, z); if (lv > 1) acUnit(m, 20, 17, z);
    if (lv > 2) { m.tube(12, 20, z, z + 2, 0.6, 0.6, soft('wood')); m.tube(12, 20, z + 2, z + 8, 3.6, 3.6, plain('wood')); m.tube(12, 20, z + 8, z + 11, 4, 0.5, plain('slate')); }
    door(m, 'y', 26, 13.5, 5, 8, 'wood', true);
    awning(m, 'y', 26, 11, 21, 9, 'teal', 'teal', 3.5);
    tree(m, 4, 29.5, 0.45); bush(m, 24, 30, 1.8); bush(m, 28, 30, 2);
  },

  premium_apartment(m, lv) {
    m.ground(paving('sand', 8, 0)).patch(0, 50, 22, 64, lawn()).patch(42, 50, 64, 64, lawn());
    const z = [52, 68, 86][lv - 1]!;
    const body = wall('white', { win: { w: 5, h: 6, gx: 3, gz: 4, bottom: 10, top: 4, lit: 0.65 }, cornice: 'teal', base: 'teal', roof: 'concrete' });
    m.box(8, 8, 0, 34, 46, z, body);
    m.box(34, 8, 0, 56, 36, z - 16, body);
    for (let k = 15; k < z - 10; k += 10) m.box(14, 46, k, 28, 50, k + 1, plain('concrete', 0.6)).box(14, 49.4, k + 1, 28, 50, k + 4, soft('glass', 1));
    for (let k = 15; k < z - 26; k += 10) m.box(56, 14, k, 59, 30, k + 1, plain('concrete', 0.6)).box(58.4, 14, k + 1, 59, 30, k + 4, soft('glass', 1));
    // Roof garden and penthouse
    m.box(36, 10, z - 16, 54, 34, z - 15.4, lawn());
    tree(m, 41, 16, 0.5); for (const [x, y] of [[48, 16], [50, 26], [41, 28]] as const) m.blob(x, y, z - 13, 2.6, 3.4, foliage('leaf'));
    m.box(13, 13, z, 28, 32, z + 9, curtain('glass', { floor: 9, bay: 5, lit: 0.8 }));
    m.box(11, 11, z + 9, 30, 34, z + 10.4, plain('white', 0.4));
    acUnit(m, 14, 37, z);
    if (lv > 1) acUnit(m, 23, 37, z);
    m.box(34, 36, 0, 54, 44, 11, curtain('glass', { floor: 11, bay: 5, lit: 1 })).box(33, 36, 11, 56, 46, 12.6, plain('teal', 0.4));
    if (lv > 2) { m.patch(44, 52, 62, 62, pond()); m.box(43, 51, 0, 63, 52, 1, soft('white')).box(43, 52, 0, 44, 63, 1, soft('white')); } else { tree(m, 58, 58, 0.8); tree(m, 48, 60, 0.6); }
    tree(m, 6, 58, 0.8); tree(m, 16, 59, 0.6, 'blossom'); hedge(m, 0, 49, 21, 51); lamp(m, 24, 56); lamp(m, 40, 56);
  },

  skyscraper(m, lv) {
    m.ground(paving('concrete', 8, 0.2)).patch(2, 52, 16, 62, lawn()).patch(48, 52, 62, 62, lawn());
    const z = [112, 138, 168][lv - 1]!;
    const g = (['glass', 'teal', 'blue'] as const)[lv - 1]!;
    m.box(6, 6, 0, 58, 50, 16, curtain('slate', { floor: 8, bay: 5, lit: 0.9, roof: 'concrete' }));
    m.box(11, 10, 16, 52, 46, z * 0.62, curtain(g, { roof: 'concrete' }));
    m.box(15, 14, z * 0.62, 47, 41, z * 0.86, curtain(g, { roof: 'concrete' }));
    m.box(20, 18, z * 0.86, 42, 36, z, curtain(g, { roof: 'concrete', lit: 0.8 }));
    m.hip(20, 18, z, 42, 36, 12, 8, plain(g, 0.6));
    m.box(30.4, 26.4, z + 12, 31.6, 27.6, z + 30, soft('metal')).box(30, 26, z + 30, 32, 28, z + 32, glow('red', 0xff6a5a, 2));
    m.box(24, 50, 0, 40, 54, 9, curtain('glass', { floor: 9, bay: 4, lit: 1 })).box(22, 50, 9, 42, 56, 10.4, plain('gold', 0.5));
    if (lv > 1) m.box(44, 14, z * 0.62, 50, 22, z * 0.62 + 5, plain('metal'));
    tree(m, 8, 57, 0.7); tree(m, 55, 57, 0.7); lamp(m, 20, 60); lamp(m, 44, 60);
  },

  small_farm(m, lv) {
    m.ground(dirt());
    m.patch(2, 30, 62, 62, crop((['green', 'orange', 'gold'] as const)[lv - 1]!, 'x', [0.7, 0.85, 1][lv - 1]!));
    m.patch(32, 2, 62, 28, crop('leaf', 'x', 0.8));
    m.box(6, 6, 0, 26, 22, 11, wall('red', { style: 'plank', win: { w: 3, h: 3, gx: 9, bottom: 5, frame: 'white', lit: 0.4 } }));
    m.gable(4.5, 4.5, 11, 27.5, 23.5, 10, 'x', roof('slate'), wall('red', { style: 'plank' }));
    m.box(12, 22, 0, 20, 22.6, 8, { ramp: plain('white').ramp, tex: (c) => (Math.abs((c.u - c.u0 - 4) / 4) - Math.abs((c.v - 4) / 4) < 0.22 && Math.abs((c.u - c.u0 - 4) / 4) - Math.abs((c.v - 4) / 4) > -0.22 ? { tone: 0.6 } : { ramp: plain('red').ramp, tone: -0.6 }) });
    if (lv > 1) barrelTank(m, 4.5, 25, 3.6, 18); else crate(m, 4, 25, 0, 4, 'gold');
    if (lv > 2) { m.box(36, 8, 0, 58, 20, 7, curtain('teal', { floor: 4, bay: 4, lit: 0.7 })); m.gable(35, 7, 7, 59, 21, 5, 'x', curtain('teal', { floor: 4, bay: 4, lit: 0.7 })); }
    m.box(47, 45, 0, 47.8, 45.8, 10, soft('wood')).box(43.5, 45, 6.5, 51, 45.8, 8, soft('blue', 0.6)).blob(47.4, 45.4, 11.6, 1.6, 2, soft('gold', 0.5));
    crate(m, 28, 24, 0, 3); crate(m, 24, 26, 0, 3, 'orange'); fence(m, 0, 63, 60, 63.5, 'wood', 3);
  },

  fishing_dock(m, lv) {
    m.ground(dirt('sand')).patch(0, 22, 32, 32, { ramp: plain('wood').ramp, outline: false, tex: (c) => ({ tone: c.u % 4 === 0 ? -1 : -0.2 }) });
    m.box(4, 4, 0, 20, 17, 10, wall('teal', { style: 'plank', win: { w: 3, h: 3, gx: 4, bottom: 4, frame: 'white' } }));
    m.gable(2.5, 2.5, 10, 21.5, 18.5, 8, 'x', roof('wood'), wall('teal', { style: 'plank' }));
    door(m, 'y', 17, 12, 4, 7, 'white', true);
    for (const [x, y] of [[1, 30], [15, 30], [29, 30]] as const) m.box(x, y, 0, x + 1.6, y + 1.6, 5, soft('wood', -0.5));
    crate(m, 23, 8, 0, 4); crate(m, 24, 14, 0, 3, 'blue'); crate(m, 23.5, 8.5, 4.4, 3, 'orange');
    m.box(24, 24, 1, 30, 28, 2.6, plain('red')).box(25, 25, 2.6, 27, 27, 5, plain('white'));
    if (lv > 1) { m.box(26, 3, 0, 27, 4, 20, soft('wood')).box(22, 3.2, 17, 31, 3.8, 18, soft('wood')); m.box(29.5, 3.2, 8, 30, 3.6, 17, soft('slate')); }
    if (lv > 2) { m.tube(8, 25.5, 0, 22, 3, 2.2, stripes('red', 'white', 100)); m.tube(8, 25.5, 14, 18, 2.6, 2.5, plain('white')); m.tube(8, 25.5, 22, 25, 1.8, 1.8, glow('gold', 0xfff0bd)); m.tube(8, 25.5, 25, 28, 2.6, 0.2, plain('red')); }
    lamp(m, 20, 25, 9);
  },

  dairy_farm(m, lv) {
    m.ground(lawn('grass')).patch(4, 24, 30, 32, dirt());
    m.box(4, 4, 0, 32, 24, 14, wall('red2', { style: 'plank', win: { w: 4, h: 4, gx: 5, bottom: 6, frame: 'white', lit: 0.5 } }));
    m.hip(2.5, 2.5, 14, 33.5, 25.5, 8, 5, roof('slate')).gable(7.5, 7.5, 22, 28.5, 20.5, 5, 'x', roof('slate'));
    m.box(13, 24, 0, 23, 24.7, 10, plain('white', 0.2)).box(17.6, 24.7, 0, 18.4, 24.9, 10, soft('red2'));
    barrelTank(m, 39, 9, 5, 24, 'white'); if (lv > 1) barrelTank(m, 50, 9, 5, 24, 'white');
    if (lv > 2) barrelTank(m, 59, 12, 4, 18, 'blue');
    fence(m, 2, 34, 62, 34.5, 'wood', 4); fence(m, 2, 34, 2.5, 62, 'wood', 4); fence(m, 2, 61, 62, 61.5, 'wood', 4); fence(m, 61, 34, 61.5, 62, 'wood', 4);
    for (const [x, y] of ([[12, 44], [28, 50], [44, 42], [52, 54], [18, 55], [38, 56]] as const).slice(0, 2 + lv * 2 - 1)) {
      const hide = { ramp: plain('white').ramp, outline: true, tex: (c: { u: number; v: number }) => ((Math.floor(c.u / 2) * 7 + Math.floor(c.v / 2) * 5) % 4 === 0 ? { ramp: plain('slate').ramp, tone: -1 } : {}) };
      m.box(x, y, 2, x + 7, y + 3.4, 6, hide).box(x + 7, y + 0.5, 4, x + 9.4, y + 2.8, 7.4, hide);
      for (const [a, b] of [[0.2, 0.2], [0.2, 2.4], [5.6, 0.2], [5.6, 2.4]] as const) m.box(x + a, y + b, 0, x + a + 1, y + b + 1, 2, soft('slate', -1));
    }
    m.box(50, 26, 0, 58, 29, 2, plain('wood')).patch(50.6, 26.6, 57.4, 28.4, pond());
    tree(m, 58, 24, 0.7); crate(m, 35, 20, 0, 5, 'gold'); crate(m, 36, 26, 0, 5, 'gold');
  },

  large_farm(m, lv) {
    m.ground(dirt());
    m.patch(40, 3, 93, 44, crop('gold', 'x', 0.95)).patch(3, 50, 46, 93, crop('green', 'y', 0.85)).patch(50, 50, 93, 93, crop(lv > 1 ? 'orange' : 'leaf', 'x', 0.9));
    m.patch(3, 46, 96, 49, dirt('sand')).patch(46.5, 46, 49.5, 96, dirt('sand'));
    m.box(6, 6, 0, 32, 26, 15, wall('red', { style: 'plank', win: { w: 4, h: 4, gx: 6, bottom: 8, frame: 'white', lit: 0.4 } }));
    m.gable(4, 4, 15, 34, 28, 13, 'x', roof('slate'), wall('red', { style: 'plank', win: { w: 4, h: 4, bottom: 3, top: 3, frame: 'white' } }));
    m.box(14, 26, 0, 24, 26.7, 11, plain('white', 0.1)).box(18.6, 26.7, 0, 19.4, 26.9, 11, soft('red'));
    barrelTank(m, 8, 36, 5, 30); barrelTank(m, 20, 36, 5, lv > 1 ? 36 : 26);
    if (lv > 2) barrelTank(m, 31, 37, 5, 30, 'blue');
    // Farmhouse
    m.box(50, 10, 0, 64, 22, 10, wall('cream', { win: { w: 3, h: 4, gx: 3, bottom: 3, frame: 'white' } })).gable(48.5, 8.5, 10, 65.5, 23.5, 8, 'x', roof('blue'), plain('cream'));
    chimney(m, 53, 12, 13, 21); m.smokeAt(54.5, 13.5, 22);
    // Tractor
    m.box(60, 66, 2, 70, 71, 6, plain('red', 0.4)).box(60, 66.4, 6, 65, 70.6, 11, { ramp: plain('red').ramp, tex: (c) => (c.face === 'top' ? { tone: 0.5 } : { ramp: plain('glass').ramp, flat: 3 }) });
    m.box(60, 64.8, 0, 65, 66, 5.5, soft('slate', -2)).box(60, 71, 0, 65, 72.2, 5.5, soft('slate', -2)).box(68, 71, 0, 71, 72, 3, soft('slate', -2));
    if (lv > 1) { m.box(76, 60, 0, 77, 61, 22, soft('metal')); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; m.box(76.5 + Math.cos(a) * 4 - 0.7, 61.2, 22 + Math.sin(a) * 5 - 0.7, 76.5 + Math.cos(a) * 4 + 0.7, 61.8, 22 + Math.sin(a) * 5 + 0.7, soft('white')); } }
    tree(m, 38, 24, 0.8); tree(m, 69, 14, 0.8); crate(m, 34, 32, 0, 5, 'gold'); crate(m, 40, 30, 0, 5, 'gold');
  },

  grocery_store(m, lv) {
    m.ground(paving('concrete', 6));
    const z = [13, 15, 25][lv - 1]!;
    m.box(4, 4, 0, 28, 23, z, wall('green', { base: 'concrete', cornice: 'white', roof: 'concrete', win: { w: 3, h: 4, gx: 3, gz: 5, bottom: lv === 3 ? 15 : 99, top: 3 } }));
    m.box(6, 23, 1, 13, 23.5, 8, glow('glass', 0xffe49a, 1.4)).box(19, 23, 1, 26, 23.5, 8, glow('glass', 0xffe49a, 1.4)).box(28, 7, 1, 28.5, 19, 8, glow('glass', 0xffe49a, 1));
    door(m, 'y', 23, 14, 4, 8, 'white', true);
    awning(m, 'y', 23, 5, 27, 8.5, 'green', 'white');
    sign(m, 'y', 23, 8, 24, z - (lv === 3 ? 11.5 : 1), 5, 'orange');
    acUnit(m, 8, 8, z); if (lv > 1) acUnit(m, 18, 9, z);
    for (const [x, c] of [[4, 'orange'], [9, 'red'], [19, 'gold'], [24, 'green']] as const) { m.box(x, 27, 0, x + 4, 30, 2, plain('wood')); m.box(x + 0.4, 27.4, 2, x + 3.6, 29.6, 3.2, plain(c, 0.8)); }
    if (lv > 1) bush(m, 30, 29, 1.6);
  },

  general_store(m, lv) {
    m.ground(paving('concrete', 6));
    const z = [20, 22, 31][lv - 1]!;
    m.box(4, 4, 0, 28, 24, z, wall('brick', { style: 'brick', cornice: 'cream', base: 'slate', roof: 'concrete', win: { w: 4, h: 5, gx: 3, gz: 4, bottom: 13, top: 3, frame: 'cream' } }));
    m.box(6, 24, 1, 13, 24.5, 9, glow('glass', 0xffe49a, 1.2)).box(19, 24, 1, 26, 24.5, 9, glow('glass', 0xffe49a, 1.2)).box(28, 8, 1, 28.5, 20, 9, glow('glass', 0xffe49a, 1));
    door(m, 'y', 24, 14, 4, 9, 'blue', true);
    awning(m, 'y', 24, 5, 27, 9, 'blue', 'white');
    awning(m, 'x', 28, 6, 22, 9, 'blue', 'white', 3);
    m.box(3.5, 23, z, 28.5, 24.5, z + 3, plain('cream')).box(27, 3.5, z, 28.5, 24.5, z + 3, plain('cream'));
    if (lv > 1) sign(m, 'y', 24.5, 7, 25, z + 1, 6, 'blue', 'gold');
    acUnit(m, 8, 8, z); chimney(m, 19, 7, z, z + 7);
    crate(m, 4, 28, 0, 3); m.tube(26, 29, 0, 4, 1.6, 1.6, plain('wood'));
  },

  restaurant(m, lv) {
    m.ground(paving('sand', 5, 0.1));
    const z = [13, 14, 23][lv - 1]!;
    m.box(4, 3, 0, 27, 19, z, wall('red', { base: 'cream', cornice: 'gold', roof: 'concrete', win: { w: 4, h: 6, gx: 3, gz: 4, bottom: 4, top: 3, lit: 1, frame: 'gold' } }));
    m.hip(2.5, 1.5, z, 28.5, 20.5, 8, 8, roof('orange'));
    door(m, 'y', 19, 13.5, 4, 8, 'wood', true);
    awning(m, 'y', 19, 4, 27, 9, 'red', 'cream', 3.5);
    for (const [x, y, c] of ([[7, 26, 'red'], [17, 27, 'cream'], [27, 25, 'red']] as const).slice(0, lv === 1 ? 2 : 3)) {
      m.tube(x, y, 0, 3, 0.5, 0.5, soft('wood')); m.tube(x, y, 3, 3.8, 2.2, 2.2, plain('white')); m.tube(x, y, 3.8, 8, 0.4, 0.4, soft('wood')); m.tube(x, y, 7.4, 10.6, 4, 0.3, plain(c, 0.6));
    }
    m.box(21, 8, z + 4, 24, 11, z + 12, plain('metal')); m.smokeAt(22.5, 9.5, z + 12);
    sign(m, 'x', 28.2, 5, 18, z - 2, 6, 'slate', 'gold', 0xffb060);
    if (lv > 1) { bush(m, 2.5, 29.5, 1.8, 'blossom'); bush(m, 12.5, 30, 1.6); }
  },

  shopping_mall(m, lv) {
    m.ground(paving('concrete', 8)).patch(0, 70, 96, 96, tarmac());
    const z = [22, 24, 34][lv - 1]!;
    for (let x = 6; x < 94; x += 8) m.patch(x, 80, x + 0.9, 94, soft('white', 0.6));
    m.box(6, 6, 0, 90, 60, z, wall('cream', { base: 'slate', cornice: 'blue', roof: 'concrete', style: 'panel', win: { w: 8, h: 8, gx: 4, gz: 4, bottom: 4, lit: 0.9 } }));
    m.box(34, 8, z, 62, 58, z + 5, curtain('glass', { floor: 5, bay: 5, lit: 0.8 })).gable(33, 7, z + 5, 63, 59, 10, 'y', curtain('glass', { floor: 4, bay: 5, lit: 0.6 }), curtain('glass', { bay: 4 }));
    m.box(32, 60, 0, 64, 68, z + 8, curtain('glass', { floor: 8, bay: 5, lit: 1, roof: 'blue' }));
    sign(m, 'y', 68, 36, 60, z - 3, 8, 'blue', 'white');
    sign(m, 'y', 60, 10, 26, z - 9, 6, 'orange'); sign(m, 'y', 60, 70, 86, z - 9, 6, 'purple'); sign(m, 'x', 90, 14, 34, z - 9, 6, 'teal');
    for (const [x, y] of [[12, 12], [12, 28], [12, 44], [70, 12], [80, 12], [70, 30], [80, 44]] as const) acUnit(m, x, y, z, 7);
    if (lv > 1) for (const x of [10, 22, 70, 82]) m.box(x, 66, 0, x + 5, 68, 1, soft('concrete')).blob(x + 2.5, 67, 3, 2.4, 2.8, foliage('leaf'));
    for (const [x, c] of ([[8, 'red'], [24, 'blue'], [40, 'white'], [56, 'gold'], [72, 'teal'], [88, 'purple']] as const).slice(0, 3 + lv)) car(m, x, 82, 'y', c);
    lamp(m, 20, 76); lamp(m, 76, 76);
  },

  office_tower(m, lv) {
    m.ground(paving('concrete', 8, 0.2)).patch(44, 46, 62, 62, lawn());
    const z = [66, 84, 104][lv - 1]!;
    m.box(8, 8, 0, 42, 48, z, curtain('blue', { floor: 5, bay: 5, mullion: 'white', lit: 0.5 }));
    m.box(42, 12, 0, 56, 40, z - 22, curtain('slate', { floor: 5, bay: 7, mullion: 'metal', lit: 0.5 }));
    m.box(7, 7, z, 43, 49, z + 2, plain('white', 0.4));
    m.box(14, 14, z + 2, 34, 34, z + 9, wall('metal', { roof: 'concrete', style: 'panel' }));
    acUnit(m, 16, 37, z + 2); acUnit(m, 26, 37, z + 2); acUnit(m, 45, 18, z - 22, 7);
    m.box(18, 48, 0, 32, 53, 10, curtain('glass', { floor: 10, bay: 4, lit: 1 })).box(16, 48, 10, 34, 55, 11.4, plain('white', 0.4));
    sign(m, 'y', 48, 12, 38, z - 9, 7, 'slate', 'white');
    if (lv > 2) m.box(23, 23, z + 9, 24, 24, z + 24, soft('metal')).box(22.6, 22.6, z + 24, 24.4, 24.4, z + 25.6, glow('red', 0xff6a5a, 2));
    tree(m, 54, 54, 0.8); bench(m, 46, 58); tree(m, 48, 48, 0.5); lamp(m, 38, 58); lamp(m, 12, 58); if (lv > 1) hedge(m, 2, 60, 30, 62, 3);
  },
};
