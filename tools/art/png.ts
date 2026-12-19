import { deflateSync } from 'node:zlib';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Uint8Array): number => {
  let c = 0xffffffff;
  for (const v of b) c = (CRC[(c ^ v) & 255] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  out.set(data, 8);
  out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** Writes an indexed PNG when the image has few enough colours, RGBA otherwise. */
export function encodePng(w: number, h: number, rgba: Uint8ClampedArray): Buffer {
  const px = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
  const palette = new Map<number, number>();
  for (const p of px) {
    const c = p >>> 24 === 0 ? 0 : p;
    if (!palette.has(c)) { palette.set(c, palette.size); if (palette.size > 256) break; }
  }
  const indexed = palette.size <= 256;
  const bpp = indexed ? 1 : 4;
  const stride = w * bpp;
  const raw = Buffer.alloc((stride + 1) * h);
  const src = indexed ? Uint8Array.from(px, (p) => palette.get(p >>> 24 === 0 ? 0 : p) as number) : new Uint8Array(rgba.buffer, rgba.byteOffset, w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = y * (stride + 1);
    if (indexed) { raw.set(src.subarray(y * stride, (y + 1) * stride), row + 1); continue; }
    // "Up" filtering suits flat pixel art.
    raw[row] = y === 0 ? 0 : 2;
    for (let i = 0; i < stride; i++) raw[row + 1 + i] = y === 0 ? (src[i] as number) : ((src[y * stride + i] as number) - (src[(y - 1) * stride + i] as number)) & 255;
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, indexed ? 3 : 6, 0, 0, 0], 8);
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head)];
  if (indexed) {
    const colours = [...palette.keys()];
    parts.push(chunk('PLTE', Uint8Array.from(colours.flatMap((c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255]))));
    parts.push(chunk('tRNS', Uint8Array.from(colours.map((c) => c >>> 24))));
  }
  parts.push(chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array()));
  return Buffer.concat(parts);
}
