/** Isometric projection. Map coordinates are in tiles; world coordinates are art pixels. */
export const TILE_W = 64;
export const TILE_H = 32;

export const toWorld = (x: number, y: number): { x: number; y: number } => ({ x: (x - y) * (TILE_W / 2), y: (x + y) * (TILE_H / 2) });

export const toMap = (wx: number, wy: number): { x: number; y: number } => ({
  x: wy / TILE_H + wx / TILE_W,
  y: wy / TILE_H - wx / TILE_W,
});

export const toTile = (wx: number, wy: number): { x: number; y: number } => {
  const m = toMap(wx, wy);
  return { x: Math.floor(m.x), y: Math.floor(m.y) };
};
