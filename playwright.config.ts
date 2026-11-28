import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 20_000,
  use: { baseURL: 'http://localhost:4322', viewport: { width: 1440, height: 900 } },
  webServer: {
    command: 'npx astro preview --port 4322',
    url: 'http://localhost:4322/portfolio/',
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
});
