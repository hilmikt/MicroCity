import { defineConfig, devices } from '@playwright/test';

/** Windows headless Chromium falls back to slow software rendering unless it is told to use the GPU. */
const args = process.platform === 'win32' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--ignore-gpu-blocklist'];
const chrome = { ...devices['Desktop Chrome'], launchOptions: { args } };
const phone = { ...chrome, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  // One at a time: the tests watch a real-time game, and parallel runs would starve it.
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: { screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', testMatch: /(playthrough|city|layout)\.spec\.ts/, use: { ...chrome, viewport: { width: 1280, height: 800 }, baseURL: 'http://localhost:4173' } },
    { name: 'mobile', testMatch: /(playthrough|city)\.spec\.ts/, use: { ...phone, baseURL: 'http://localhost:4173' } },
    { name: 'playables', testMatch: /playables\.spec\.ts/, use: { ...phone, baseURL: 'http://localhost:4174' } },
  ],
  webServer: [
    { command: 'npm run build:standalone && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', timeout: 120_000, reuseExistingServer: false },
    { command: 'npm run build && node tools/serve-playables.ts 4174', url: 'http://localhost:4174', timeout: 120_000, reuseExistingServer: false },
  ],
});
