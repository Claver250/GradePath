import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './test', fullyParallel: false, workers: 1,
  use: { baseURL: 'http://127.0.0.1:3100', headless: true, launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-extensions'] } },
  webServer: { command: 'npm run preview -- --port 3100', url: 'http://127.0.0.1:3100', reuseExistingServer: !process.env.CI, timeout: 120000 },
});
