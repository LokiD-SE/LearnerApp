// A CI-ready configuration for the capstone suite, next to (not instead of) the practice project's own
// playwright.config.ts. Run it from practice/playwright:
//   npx playwright test -c support/cap.config.ts --project=smoke
//   npx playwright test -c support/cap.config.ts --project=regression
// Environment: SHOP_PORT (default 4310), PW_CHANNEL ("chrome" for the installed Chrome), CI (set by CI
// systems), CAP_REPORT (where the JSON report goes; default test-results/cap-report.json in the folder you run from).
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.SHOP_PORT ?? 4310);
const channel = process.env.PW_CHANNEL;
const ci = Boolean(process.env.CI);
const browser = { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) };

export default defineConfig({
  testDir: '../tests/capstone',
  fullyParallel: true,
  forbidOnly: ci, // a committed test.only would silently shrink the run
  retries: ci ? 1 : 0, // one retry on CI: it separates "flaky" from "failed" and the report counts both
  failOnFlakyTests: ci, // ...but a flaky test still fails the build, so it gets fixed (config option since 1.52)
  workers: ci ? 2 : undefined,
  globalTimeout: 10 * 60 * 1000, // a hung run must still produce its reports
  expect: { timeout: 10_000 }, // the shop's slowest test card takes about 4 seconds
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.CAP_REPORT ?? resolve('test-results/cap-report.json') }],
    ['html', { open: 'never', outputFolder: resolve('playwright-report') }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // the fast, high-risk gate on every pull request
    { name: 'smoke', grep: /@smoke/, use: browser },
    // everything automated, nightly and before a release
    { name: 'regression', grep: /@regression/, use: browser },
  ],
  webServer: {
    command: `node scripts/serve-shop.mjs ${port}`,
    cwd: '..',
    url: `http://127.0.0.1:${port}/index.html`,
    reuseExistingServer: !ci,
  },
});
