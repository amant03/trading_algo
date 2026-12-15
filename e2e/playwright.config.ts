import { defineConfig, devices } from '@playwright/test';

const SITE_URL =
  process.env.SITE_URL ?? 'https://frontend-amantiwari201608gmailcoms-projects.vercel.app';

/**
 * Daily-agent browser suite. Targets the deployed site by default so a run
 * tests exactly what users see; point SITE_URL at a local preview
 * (http://127.0.0.1:5173) to test a build before deploy.
 * See docs/devops/DAILY-AGENT.md.
 */
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  outputDir: '../test-results',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  workers: 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: '../playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: SITE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 25_000,
    navigationTimeout: 45_000,
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 5'] },
    },
  ],
});
