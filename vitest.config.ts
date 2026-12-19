import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __STANDALONE__: 'true', __APP_VERSION__: '"test"' },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 60_000 },
});
