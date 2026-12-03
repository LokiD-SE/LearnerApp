// The small suite the "Playwright in CI" lesson runs: six browserless tests with a known mix of outcomes
// (3 pass, 1 flaky on its first attempt, 1 fails, 1 skipped). Run it with
//   npx playwright test -c support/ci-demo.config.ts --retries=1
import { defineConfig } from '@playwright/test';

const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: '.',
  testMatch: 'ci-demo.spec.ts',
  projects: [{ name: 'demo' }],
  fullyParallel: true,
  forbidOnly: ci,
  // the lesson's CI policy: retry once on CI, never locally, and keep a trace of the first retry
  retries: ci ? 1 : 0,
  workers: ci ? 1 : 2,
  use: { trace: 'on-first-retry' },
});
