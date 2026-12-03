// Reference solution - one function turns environment variables into a typed configuration. Everything
// that differs between a laptop and CI, or between the smoke and the regression run, is decided here.
import {
  defineConfig,
  devices,
  type PlaywrightTestConfig,
  type PlaywrightTestProject,
} from '@playwright/test';

export type Env = Record<string, string | undefined>;

/** "CI=false" is a non-empty string, so Boolean(env.CI) would treat it as CI - compare the value instead. */
function isOn(value: string | undefined): boolean {
  return value !== undefined && !['', '0', 'false'].includes(value.toLowerCase());
}

export function buildConfig(env: Env): PlaywrightTestConfig {
  const ci = isOn(env.CI);
  const suite = env.SUITE || 'regression';
  if (suite !== 'smoke' && suite !== 'regression') {
    throw new Error(`Unknown SUITE "${suite}": use "smoke" or "regression"`);
  }
  const port = Number(env.SHOP_PORT ?? 4310);

  const setup: PlaywrightTestProject = { name: 'setup', testMatch: /.*\.setup\.ts/ };
  const chromium: PlaywrightTestProject = {
    name: 'chromium',
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['setup'],
    testIgnore: '**/mobile/**',
    ...(suite === 'smoke' ? { grep: /@smoke/ } : {}),
  };
  const mobile: PlaywrightTestProject = {
    name: 'mobile',
    use: { ...devices['Pixel 7'] },
    dependencies: ['setup'],
    testIgnore: '**/desktop/**',
  };

  return defineConfig({
    forbidOnly: ci,
    retries: ci ? 2 : 0,
    workers: ci ? 1 : undefined,
    reporter: ci ? [['dot'], ['html', { open: 'never' }]] : [['list']],
    timeout: 30_000,
    expect: { timeout: 10_000 },
    use: { baseURL: env.SHOP_URL ?? `http://127.0.0.1:${port}/`, trace: 'retain-on-failure' },
    webServer: env.SHOP_URL
      ? undefined
      : {
          command: `node scripts/serve-shop.mjs ${port}`,
          url: `http://127.0.0.1:${port}/index.html`,
          reuseExistingServer: !ci,
        },
    projects: suite === 'smoke' ? [setup, chromium] : [setup, chromium, mobile],
  });
}
