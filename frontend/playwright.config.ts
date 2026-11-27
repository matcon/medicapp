import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

const systemChrome = ['/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find((bin) =>
  fs.existsSync(bin)
);
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH || systemChrome;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  retries: 1,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3001',
    trace: 'on-first-retry',
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-viewport',
      use: { ...devices['Pixel 7'] },
    },
  ],
});
