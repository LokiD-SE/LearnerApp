// Exercise - a typed configuration that depends on the environment.
//
// Lesson: "Projects, configuration and test organisation". Tests: tests/config/cfg-build-config.spec.ts
// Run: npx playwright test tests/config/cfg-build-config.spec.ts
//
// `buildConfig(env)` returns the Playwright configuration for one run. It reads only the `env` it is
// given (a config file passes `process.env`), so tests can call it with any combination of variables.
// The contract:
//
//  CI (on when set to anything except "", "0" and "false", in any letter case; "false" must NOT count)
//    on:  forbidOnly true, retries 2, workers 1, reporter [['dot'], ['html', { open: 'never' }]]
//    off: forbidOnly false, retries 0, workers left undefined (Playwright's default), reporter [['list']]
//
//  Shop under test
//    use.baseURL: SHOP_URL when set, else http://127.0.0.1:<SHOP_PORT, default 4310>/
//    webServer:   undefined when SHOP_URL is set; otherwise
//                 { command: `node scripts/serve-shop.mjs <port>`, url: `http://127.0.0.1:<port>/index.html`,
//                   reuseExistingServer: true locally and false on CI }
//
//  Timeouts and artifacts: timeout 30_000, expect.timeout 10_000, use.trace 'retain-on-failure'
//
//  SUITE ("regression" when unset or empty; any other value except "smoke" throws an Error that names SUITE)
//    regression: projects  setup   - runs files named *.setup.ts
//                          chromium - Desktop Chrome, depends on setup, ignores files under a mobile/ folder
//                          mobile   - Pixel 7, depends on setup, ignores files under a desktop/ folder
//    smoke:      projects  setup, and chromium with the same settings plus grep /@smoke/ on the PROJECT
//                (not on the top level: a top-level grep would also filter the setup project's tests away)
import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

export type Env = Record<string, string | undefined>;

export function buildConfig(env: Env): PlaywrightTestConfig {
  throw new Error('TODO: build the configuration described at the top of this file');
}
