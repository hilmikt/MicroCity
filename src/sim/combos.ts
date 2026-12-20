import { buildingDef } from '../data/buildings.ts';
import { COMBOS, COMBO_CAP, type ComboDef } from '../data/combos.ts';

/** The parts of a building that matter for distances. */
export interface Lot { id: number; def: string; x: number; y: number; rot: 0 | 1 }

/** Chebyshev distance between two footprints; touching buildings are 1 apart. */
export function gapBetween(a: Lot, b: Lot): number {
  const [aw, ah] = sizeOf(a);
  const [bw, bh] = sizeOf(b);
  const dx = Math.max(a.x - (b.x + bw - 1), b.x - (a.x + aw - 1), 0);
  const dy = Math.max(a.y - (b.y + bh - 1), b.y - (a.y + ah - 1), 0);
  return Math.max(dx, dy);
}
const sizeOf = (l: Lot): readonly [number, number] => {
  const [w, h] = buildingDef(l.def).size;
  return l.rot === 0 ? [w, h] : [h, w];
};

/** Every combo that the given buildings form, with the ids of all members. */
export function findCombos(lots: readonly Lot[]): Map<string, Set<number>> {
  const found = new Map<string, Set<number>>();
  const byDef = new Map<string, Lot[]>();
  for (const l of lots) { const list = byDef.get(l.def); if (list) list.push(l); else byDef.set(l.def, [l]); }
  for (const c of COMBOS) {
    if (!c.needs.every((n) => n.of.some((d) => byDef.has(d)))) continue;
    for (const kind of c.anchor) for (const anchor of byDef.get(kind) ?? []) {
      const members = partners(c, anchor, byDef);
      if (!members) continue;
      const all = found.get(c.id) ?? new Set<number>();
      all.add(anchor.id);
      for (const m of members) all.add(m.id);
      found.set(c.id, all);
    }
  }
  return found;
}

function partners(c: ComboDef, anchor: Lot, byDef: ReadonlyMap<string, Lot[]>): Lot[] | null {
  const out: Lot[] = [];
  for (const need of c.needs) {
    let n = 0;
    for (const d of need.of) for (const l of byDef.get(d) ?? []) {
      if (l.id !== anchor.id && gapBetween(anchor, l) <= c.reach) { out.push(l); n++; }
    }
    if (n < need.count) return null;
  }
  return out;
}

/** Output multiplier per building id. Buildings without a combo are left out. */
export function comboBonuses(found: ReadonlyMap<string, ReadonlySet<number>>): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of COMBOS) for (const id of found.get(c.id) ?? []) out.set(id, Math.min(1 + COMBO_CAP, (out.get(id) ?? 1) + c.bonus));
  return out;
}
