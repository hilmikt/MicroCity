import * as Phaser from 'phaser';
import art from '../generated/art.json';
import { PAGES, pageKey } from './atlas.ts';

/** `base` is the artwork as drawn: spring and summer. */
export type Skin = 'base' | 'autumn' | 'snow';

const SWAPS = art.skins as Record<string, number[]>;
/** Rows repainted per step. Small enough that no frame is missed. */
const ROWS = 160;

interface Job {
  skin: Skin;
  table: Map<number, number>;
  todo: string[];
  done: { key: string; canvas: HTMLCanvasElement }[];
  canvas: HTMLCanvasElement | null;
  row: number;
}

/**
 * Repaints the sprite pages and the terrain for a season. Every pixel of the artwork
 * comes from a fixed palette, so exact colour swaps are enough and no extra images
 * have to be shipped. Work is spread over many frames and shown all at once.
 */
export class SkinPainter {
  current: Skin = 'base';
  private wanted: Skin = 'base';
  private job: Job | null = null;
  private readonly textures: Phaser.Textures.TextureManager;
  private readonly renderer: Phaser.Renderer.WebGL.WebGLRenderer | null;

  constructor(scene: Phaser.Scene) {
    this.textures = scene.textures;
    const r = scene.sys.renderer;
    this.renderer = r.type === Phaser.WEBGL ? (r as Phaser.Renderer.WebGL.WebGLRenderer) : null;
  }

  want(skin: Skin): void {
    if (skin === this.wanted || !this.renderer) return;
    this.wanted = skin;
    this.job = null;
    if (skin === this.current) return;
    if (skin === 'base') {
      for (const key of this.sheets()) this.upload(key, this.picture(key));
      this.current = 'base';
      return;
    }
    const swap = SWAPS[skin] ?? [];
    const table = new Map<number, number>();
    for (let i = 0; i < swap.length; i += 2) table.set(abgr(swap[i] as number), abgr(swap[i + 1] as number));
    this.job = { skin, table, todo: this.sheets(), done: [], canvas: null, row: 0 };
  }

  /** Does a little work. Call once per frame. */
  step(): void {
    const job = this.job;
    if (!job) return;
    const key = job.todo[0];
    if (key === undefined) {
      for (const d of job.done) this.upload(d.key, d.canvas);
      this.current = job.skin;
      this.job = null;
      return;
    }
    const image = this.picture(key);
    if (!job.canvas) {
      job.canvas = document.createElement('canvas');
      job.canvas.width = image.width;
      job.canvas.height = image.height;
      job.canvas.getContext('2d', { willReadFrequently: true })?.drawImage(image, 0, 0);
      job.row = 0;
      return;
    }
    const g = job.canvas.getContext('2d', { willReadFrequently: true });
    const rows = Math.min(ROWS, image.height - job.row);
    if (g && rows > 0) {
      const data = g.getImageData(0, job.row, image.width, rows);
      repaint(new Uint32Array(data.data.buffer), job.table);
      g.putImageData(data, 0, job.row);
    }
    job.row += ROWS;
    if (job.row < image.height) return;
    job.done.push({ key, canvas: job.canvas });
    job.canvas = null;
    job.todo.shift();
  }
  get busy(): boolean { return this.job !== null; }

  private sheets(): string[] { return ['terrain', ...PAGES.map((_, i) => pageKey(i))]; }
  private picture(key: string): HTMLImageElement { return this.textures.get(key).getSourceImage() as HTMLImageElement; }
  /** Replaces the pixels on the graphics card. The loaded image stays as it is. */
  private upload(key: string, from: HTMLCanvasElement | HTMLImageElement): void {
    const gl = this.textures.get(key).source[0]?.glTexture;
    if (gl) this.renderer?.canvasToTexture(from as HTMLCanvasElement, gl, true, false);
  }
}

/** 0xRRGGBB to the byte order of canvas pixels. */
const abgr = (c: number): number => (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)) >>> 0;

export function repaint(px: Uint32Array, table: ReadonlyMap<number, number>): void {
  let last = 0;
  let to = 0;
  for (let i = 0; i < px.length; i++) {
    const c = px[i] as number;
    if (c === 0) continue;
    if (c !== last) { last = c; to = table.get(c) ?? c; }
    px[i] = to;
  }
}
