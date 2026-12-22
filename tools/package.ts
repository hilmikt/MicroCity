/**
 * Packs a build into a ZIP. No dependencies.
 * `node tools/package.ts`: dist/ for the Playables developer portal.
 * `node tools/package.ts itch`: dist-standalone/ for itch.io and other web game sites.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const itch = process.argv[2] === 'itch';
const SOURCE = itch ? 'dist-standalone' : 'dist';
const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

// A fixed timestamp makes the archive identical for identical content.
const TIME = 0;
const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const parts: Buffer[] = [];
const directory: Buffer[] = [];
let offset = 0;
for (const path of walk(SOURCE)) {
  const name = Buffer.from(relative(SOURCE, path).replaceAll('\\', '/'));
  const raw = readFileSync(path);
  const deflated = deflateRawSync(raw, { level: 9 });
  const stored = deflated.length >= raw.length;
  const data = stored ? raw : deflated;
  const common = Buffer.alloc(26);
  common.writeUInt16LE(20, 0);
  common.writeUInt16LE(0, 2);
  common.writeUInt16LE(stored ? 0 : 8, 4);
  common.writeUInt16LE(TIME, 6);
  common.writeUInt16LE(DATE, 8);
  common.writeUInt32LE(crc32(raw), 10);
  common.writeUInt32LE(data.length, 14);
  common.writeUInt32LE(raw.length, 18);
  common.writeUInt16LE(name.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), common, name, data]);
  const tail = Buffer.alloc(14);
  tail.writeUInt32LE(offset, 10);
  directory.push(Buffer.concat([Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), common, tail, name]));
  parts.push(local);
  offset += local.length;
}
const index = Buffer.concat(directory);
const end = Buffer.alloc(22);
end.write('PK\x05\x06', 0, 'latin1');
end.writeUInt16LE(parts.length, 8);
end.writeUInt16LE(parts.length, 10);
end.writeUInt32LE(index.length, 12);
end.writeUInt32LE(offset, 16);
mkdirSync('release', { recursive: true });
const out = `release/microcity-${itch ? 'web-' : ''}${version}.zip`;
writeFileSync(out, Buffer.concat([...parts, index, end]));
console.log(`${out}: ${parts.length} files, ${((offset + index.length + 22) / 1024).toFixed(0)} KiB`);
