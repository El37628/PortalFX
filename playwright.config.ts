import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  workers: 1, // Native Chrome UI and an extension-wide capture budget are shared.
  reporter: process.env.PLAYWRIGHT_JSON_OUTPUT_NAME ? [['list'], ['json']] : 'list',
  use: {
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    channel: 'chromium',
    launchOptions: {
      headless: process.env.PORTALFX_NATIVE_UI !== '1',
      ...(process.env.PORTALFX_CHROME_PATH
        ? { executablePath: process.env.PORTALFX_CHROME_PATH }
        : {}),
      args: process.env.PORTALFX_NATIVE_UI === '1' ? ['--ozone-platform=x11'] : [],
    },
  },
  webServer: [
    {
      command: 'node tests/fixtures/server.mjs',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter @portalfx/playground preview',
      url: 'http://127.0.0.1:4175',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
