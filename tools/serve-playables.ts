/**
 * Serves dist/ with the restrictions of the YouTube Playables test environment:
 * the same kind of Content Security Policy and a sandbox without extra rights.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const SDK = 'https://www.youtube.com/game_api/v0 https://www.youtube.com/game_api/v1';
const CSP = [
  "default-src 'none'", `script-src 'report-sample' 'self' 'unsafe-eval' 'unsafe-inline' blob: ${SDK}`, "object-src 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "img-src 'self' blob: data:", "media-src 'self' blob:",
  "font-src 'self' data: https://fonts.googleapis.com https://fonts.gstatic.com", "connect-src 'self' blob: data:",
  'sandbox allow-pointer-lock allow-same-origin allow-scripts', "base-uri 'self'", "manifest-src 'self'", "worker-src 'self' blob:",
].join('; ');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };

const port = Number(process.argv[2] ?? 4174);
createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
  const file = join('dist', path);
  if (path.startsWith('..') || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-security-policy': CSP, 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Playables bundle on http://localhost:${port}`));
