export interface Light {
  /** Multiplied onto every sprite. */
  tint: number;
  /** Strength of windows, lamps and headlights, 0-1. */
  lamps: number;
  /** Sky behind the island. */
  sky: number;
}

type Key = [hour: number, tint: number, lamps: number, sky: number];
const KEYS: readonly Key[] = [
  [0, 0x6672b8, 1, 0x1d2244], [4.5, 0x6672b8, 1, 0x1d2244], [5.75, 0xb59cc2, 0.75, 0x6d6296], [6.75, 0xffd9c0, 0.15, 0xe0a995], [8, 0xffffff, 0, 0x8fc7dc],
  [16.5, 0xffffff, 0, 0x8fc7dc], [18, 0xffdcae, 0.2, 0xe8b58a], [19.25, 0xcf93a8, 0.8, 0x7d5b8c], [20.75, 0x6672b8, 1, 0x1d2244], [24, 0x6672b8, 1, 0x1d2244],
];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerpColour = (a: number, b: number, t: number): number =>
  (Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t)) << 16) | (Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t)) << 8) | Math.round(lerp(a & 255, b & 255, t));

export function lightAt(hour: number): Light {
  let i = 0;
  while (i < KEYS.length - 2 && hour >= (KEYS[i + 1] as Key)[0]) i++;
  const a = KEYS[i] as Key;
  const b = KEYS[i + 1] as Key;
  const t = Math.min(1, Math.max(0, (hour - a[0]) / (b[0] - a[0])));
  return { tint: lerpColour(a[1], b[1], t), lamps: lerp(a[2], b[2], t), sky: lerpColour(a[3], b[3], t) };
}
/** A mix of two lights. 0 = the first, 1 = the second. */
export const blend = (a: Light, b: Light, t: number): Light => ({ tint: lerpColour(a.tint, b.tint, t), lamps: lerp(a.lamps, b.lamps, t), sky: lerpColour(a.sky, b.sky, t) });
export const NOON = lightAt(12);
export const DUSK = lightAt(20);

export const multiply = (a: number, b: number): number =>
  (Math.round((((a >> 16) & 255) * ((b >> 16) & 255)) / 255) << 16) | (Math.round((((a >> 8) & 255) * ((b >> 8) & 255)) / 255) << 8) | Math.round(((a & 255) * (b & 255)) / 255);
