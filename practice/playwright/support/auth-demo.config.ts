// The lesson's "log in once" setup, as a real runnable configuration (the main playwright.config.ts
// is for the shop). Run it from practice/playwright:
//   PW_CHANNEL=chrome npx playwright test -c support/auth-demo.config.ts
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { CUSTOMER_STATE, MERCHANT_STATE } from './auth-demo-paths';

const port = Number(process.env.AUTH_PORT ?? 4321);
const channel = process.env.PW_CHANNEL;
const device = { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) };

export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}` },
  projects: [
    // runs first, once: the logins
    { name: 'setup', testMatch: /auth-demo\.setup\.ts/ },
    {
      name: 'customer',
      testMatch: /auth-demo-customer\.spec\.ts/,
      use: { ...device, storageState: CUSTOMER_STATE },
      dependencies: ['setup'],
    },
    {
      name: 'merchant',
      testMatch: /auth-demo-merchant\.spec\.ts/,
      use: { ...device, storageState: MERCHANT_STATE },
      dependencies: ['setup'],
    },
    // no shared state file: every worker logs in as its own merchant
    { name: 'per-worker', testMatch: /auth-demo-per-worker\.spec\.ts/, use: device },
  ],
  webServer: {
    command: `node auth-server.mjs ${port}`,
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    url: `http://127.0.0.1:${port}/healthz`,
    reuseExistingServer: !process.env.CI,
  },
});
