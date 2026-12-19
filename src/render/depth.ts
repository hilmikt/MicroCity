/** A rectangle of ground tiles that is drawn as one unit. */
export interface Footprint { id: number; x: number; y: number; w: number; h: number }

/**
 * Back-to-front drawing order for non-overlapping footprints of any size.
 *
 * Sorting by a single number such as x + y fails for mixed footprint sizes, so
 * this compares pairs instead: A must be drawn first when it lies fully behind B
 * on either axis and the two overlap on screen. For rectangles that do not
 * overlap on the ground these constraints never form a cycle, so a topological
 * sort always succeeds. Returns the rank of every id.
 */
export function drawOrder(items: readonly Footprint[]): Map<number, number> {
  const n = items.length;
  const after: number[][] = Array.from({ length: n }, () => []);
  const waiting = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const a = items[i] as Footprint;
    for (let j = i + 1; j < n; j++) {
      const b = items[j] as Footprint;
      // Screen columns covered: x - y runs from (x - y - h) to (x + w - y).
      if (a.x + a.w - a.y <= b.x - b.y - b.h || b.x + b.w - b.y <= a.x - a.y - a.h) continue;
      const aFirst = a.x + a.w <= b.x || a.y + a.h <= b.y;
      if (aFirst) { (after[i] as number[]).push(j); waiting[j]!++; } else { (after[j] as number[]).push(i); waiting[i]!++; }
    }
  }
  // Ready items are taken by screen row to keep the result stable between layouts.
  const row = (k: number): number => { const f = items[k] as Footprint; return f.x + f.y + (f.w + f.h) / 2; };
  const ready = Array.from({ length: n }, (_, k) => k).filter((k) => waiting[k] === 0).sort((p, q) => row(p) - row(q));
  const rank = new Map<number, number>();
  for (let head = 0; head < ready.length; head++) {
    const k = ready[head] as number;
    rank.set((items[k] as Footprint).id, head);
    const freed = (after[k] as number[]).filter((j) => --waiting[j]! === 0).sort((p, q) => row(p) - row(q));
    ready.push(...freed);
  }
  return rank;
}
