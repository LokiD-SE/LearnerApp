// Points Playwright at the tagging exercise's test file. tests/config/cfg-tagging.spec.ts lists it with
// `playwright test -c support/cfg-checkout-suite.config.ts --list --reporter=json`.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '../exercises/config',
  testMatch: /cfg-checkout-suite\.ts$/,
  use: { baseURL: 'http://127.0.0.1:9/' },
});
