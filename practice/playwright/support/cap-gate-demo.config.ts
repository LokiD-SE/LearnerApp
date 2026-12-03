// A tiny configuration for the lesson's release-gate demo: four controlled tests that need no browser and no
// shop, run with one retry so the report contains every status the gate counts. Run from practice/playwright:
//   CAP_REPORT=demo-report.json npx playwright test -c support/cap-gate-demo.config.ts
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './cap-gate-demo',
  retries: 1,
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.CAP_REPORT ?? resolve('test-results/cap-demo-report.json') }],
  ],
});
