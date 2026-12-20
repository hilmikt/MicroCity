import type * as Phaser from 'phaser';
import { MAPS, type MapId } from '../data/maps.ts';
import art from '../generated/art.json';

type FrameData = [page: number, x: number, y: number, w: number, h: number, ax: number, ay: number];
const frames = art.frames as unknown as Record<string, FrameData>;
const smoke = art.smoke as unknown as Record<string, [number, number][]>;

export const PAGES = art.pages;
export const TERRAIN = art.terrain;
export const ICONS = art.icons;
export const WHEEL_FRAMES = art.wheelFrames;

export interface FrameInfo { page: number; x: number; y: number; w: number; h: number; ax: number; ay: number }
export const hasFrame = (name: string): boolean => name in frames;
export function frameInfo(name: string): FrameInfo {
  const f = frames[name];
  if (!f) throw new Error(`Unknown frame ${name}`);
  return { page: f[0], x: f[1], y: f[2], w: f[3], h: f[4], ax: f[5], ay: f[6] };
}
/** Chimney positions relative to the footprint's top corner. */
export const smokePoints = (name: string): readonly [number, number][] => smoke[name] ?? [];

export const asset = (file: string): string => `./assets/${file}`;
export const terrainKey = (map: MapId): string => `terrain-${map}`;
export const pageKey = (page: number): string => `page${page}`;

export function queueAssets(load: Phaser.Loader.LoaderPlugin): void {
  PAGES.forEach((p, i) => load.image(pageKey(i), asset(p.image)));
  for (const m of MAPS) load.image(terrainKey(m.id), asset(`${terrainKey(m.id)}.png`));
  load.spritesheet('icons', asset('icons.png'), { frameWidth: ICONS.size, frameHeight: ICONS.size });
}
export function registerFrames(textures: Phaser.Textures.TextureManager): void {
  for (const [name, f] of Object.entries(frames)) textures.get(pageKey(f[0])).add(name, 0, f[1], f[2], f[3], f[4]);
}

/** Points an image at a frame and lines its pivot up with the footprint's top corner. */
export function applyFrame(img: Phaser.GameObjects.Image, name: string): void {
  const f = frameInfo(name);
  img.setTexture(pageKey(f.page), name).setDisplayOrigin(f.ax, f.ay);
}
