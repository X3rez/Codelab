import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  reporter: 'line',
  use: {
    baseURL: 'http://localhost:5180',
    channel: 'chrome',
    permissions: ['clipboard-read', 'clipboard-write'],
    trace: 'retain-on-failure',
  },
  webServer: { command: 'npm run dev', url: 'http://localhost:5180/preview.html', reuseExistingServer: true },
});
