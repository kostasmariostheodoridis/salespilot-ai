import { defineConfig, devices } from '@playwright/test';

import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());

const origin = 'http://127.0.0.1:43180';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1 --port 43180',
    url: origin,
    timeout: 30_000,
  },
  use: {
    baseURL: origin,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  projects: [
    { name: 'desktop light', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } },
    { name: 'mobile dark', use: { ...devices['Pixel 7'], colorScheme: 'dark' } },
  ],
});
