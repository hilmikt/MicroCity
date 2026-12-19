import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const SDK_TAG = '<script src="https://www.youtube.com/game_api/v1"></script>';

/** The official SDK must load before any game code, and only in the Playables bundle. */
const playablesSdk = (include: boolean): Plugin => ({
  name: 'playables-sdk',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace('<!-- playables-sdk -->', include ? SDK_TAG : ''),
  },
});

/**
 * Playables must not use the Page Visibility API or browser storage. Phaser
 * installs visibility listeners and probes localStorage with no option to turn
 * either off, so both are replaced at build time. Fails loudly if Phaser changes.
 */
const phaserForPlayables = (): Plugin => ({
  name: 'phaser-for-playables',
  transform(code, id) {
    if (!/phaser[\\/]dist[\\/]phaser\.esm\.js/.test(id)) return null;
    const marker = /var VisibilityHandler = function \(game\)\s*\{/;
    if (!marker.test(code)) throw new Error('Phaser VisibilityHandler not found; check the phaser-for-playables plugin.');
    const probe = /!!localStorage\.getItem/;
    if (!probe.test(code)) throw new Error('Phaser localStorage probe not found; check the phaser-for-playables plugin.');
    return { code: code.replace(marker, 'var VisibilityHandler = function (game)\n{\n    return;').replace(probe, 'false'), map: null };
  },
});

export default defineConfig(({ mode }) => {
  const standalone = mode !== 'playables';
  return {
    base: './',
    plugins: [playablesSdk(!standalone), phaserForPlayables()],
    define: { __STANDALONE__: JSON.stringify(standalone), __APP_VERSION__: JSON.stringify(pkg.version) },
    resolve: { alias: { phaser: 'phaser/dist/phaser.esm.js' } },
    optimizeDeps: { exclude: ['phaser', 'phaser/dist/phaser.esm.js'] },
    build: {
      outDir: standalone ? 'dist-standalone' : 'dist',
      target: 'es2022',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1600,
      modulePreload: false as const,
    },
  };
});
