/** Checks dist/ against the YouTube Playables bundle rules that can be tested statically. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = process.argv[2] ?? 'dist';
const KIB = 1024;
const MIB = 1024 * KIB;
const SDK = 'https://www.youtube.com/game_api/v1';

const problems: string[] = [];
const advice: string[] = [];
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(ROOT).map((path) => ({ path, name: relative(ROOT, path).replaceAll('\\', '/'), size: statSync(path).size }));
const total = files.reduce((n, f) => n + f.size, 0);

if (!files.some((f) => f.name === 'index.html')) problems.push('index.html must be at the top level.');
if (files.length > 8000) problems.push(`Too many files: ${files.length} (limit 8000).`);
if (total > 30 * MIB) problems.push(`Initial bundle is ${(total / MIB).toFixed(1)} MiB (limit 30).`);
else if (total > 15 * MIB) advice.push('Initial bundle is over the recommended 15 MiB.');
for (const f of files) {
  if (!/^[A-Za-z0-9_.\-/]+$/.test(f.name)) problems.push(`File name has unsupported characters: ${f.name}`);
  if (f.size > 30 * MIB) problems.push(`${f.name} is over 30 MiB.`);
  else if (f.size > 512 * KIB) advice.push(`${f.name} is ${(f.size / KIB).toFixed(0)} KiB (512 KiB recommended per file).`);
  if (f.name.endsWith('.map')) problems.push(`Source map in the bundle: ${f.name}`);
}

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const sdkAt = html.indexOf(`src="${SDK}"`);
const gameAt = html.search(/<script[^>]+type="module"/);
if (sdkAt < 0) problems.push('The YouTube SDK script tag is missing.');
else if (gameAt >= 0 && sdkAt > gameAt) problems.push('The YouTube SDK must load before the game code.');
if (/(?:src|href)="\/(?!\/)/.test(html)) problems.push('index.html uses an absolute path.');

/** Never allowed in the bundle: [pattern, reason]. */
const BANNED: readonly [RegExp, string][] = [
  [/(?:window\.|globalThis\.|(?<![.\w]))(?:localStorage|sessionStorage|indexedDB)\s*[.[]|document\.cookie/, 'browser storage (only SDK cloud saves are allowed)'],
  [/visibilitychange|document\.hidden|visibilityState/, 'the Page Visibility API (the SDK pauses the game)'],
  [/navigator\.languages?\b/, 'navigator.language (use the SDK language)'],
  [/navigator\.clipboard/, 'clipboard access'],
  [/navigator\.sendBeacon/, 'sendBeacon'],
  [/googletag|adsbygoogle|doubleclick|unityads|applovin|ironsource/i, 'a third-party advertising SDK'],
  [/window\.open\(/, 'window.open (external navigation)'],
];
/** Phaser ships these strings in code paths that the game never runs. They are not requests. */
const HARMLESS_URLS = [/^http:\/\/www\.w3\.org\//, /^https:\/\/phaser\.io/, /^https?:\/\/(?:www\.)?photonstorm/, /^https?:\/\/github\.com\/photonstorm/];
for (const f of files.filter((x) => /\.(js|css|html)$/.test(x.name))) {
  const text = readFileSync(f.path, 'utf8');
  for (const [pattern, reason] of BANNED) if (pattern.test(text)) problems.push(`${f.name} uses ${reason}: ${text.match(pattern)?.[0]}`);
  for (const [url] of text.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) {
    if (url !== SDK && !HARMLESS_URLS.some((r) => r.test(url))) problems.push(`${f.name} mentions an external address: ${url}`);
  }
  if (f.name.endsWith('.css') && /url\(["']?\//.test(text)) problems.push(`${f.name} uses an absolute path.`);
}

const packed = files.reduce((n, f) => n + gzipSync(readFileSync(f.path)).length, 0);
console.log(`${ROOT}: ${files.length} files, ${(total / KIB).toFixed(0)} KiB (${(packed / KIB).toFixed(0)} KiB compressed)`);
for (const f of [...files].sort((a, b) => b.size - a.size).slice(0, 6)) console.log(`  ${(f.size / KIB).toFixed(0).padStart(6)} KiB  ${f.name}`);
for (const a of advice) console.log(`  note: ${a}`);
if (problems.length) {
  for (const p of problems) console.error(`  PROBLEM: ${p}`);
  process.exitCode = 1;
} else console.log('  All bundle checks passed.');
