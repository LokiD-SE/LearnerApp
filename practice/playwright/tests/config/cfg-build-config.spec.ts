import { expect, test } from '@playwright/test';
import { buildConfig } from '../../exercises/config/cfg-build-config';
import { listTests } from '../../support/cfg-list';

const SAMPLE_CONFIG = 'support/cfg-sample-config.ts';
const SMOKE_TITLES = ['pays with the success card', 'shows the reason when a card is declined'];
const SHARED_TITLES = [
  'lists six products',
  'sorts by price, low to high',
  'pays with the success card',
  'shows the reason when a card is declined',
  'a PENDING order settles later',
];

const names = (tests: { project: string; title: string }[], project: string) =>
  tests
    .filter((t) => t.project === project)
    .map((t) => t.title)
    .sort();

test.describe('buildConfig', { tag: '@exercise' }, () => {
  test('on a laptop: no retries, the list reporter, workers left to Playwright', () => {
    const config = buildConfig({});
    expect(config.forbidOnly).toBe(false);
    expect(config.retries).toBe(0);
    expect(config.workers).toBeUndefined();
    expect(config.reporter).toEqual([['list']]);
    expect(config.timeout).toBe(30_000);
    expect(config.expect?.timeout).toBe(10_000);
    expect(config.use?.trace).toBe('retain-on-failure');
  });

  test('on CI: forbidOnly, two retries, one worker and the dot and HTML reporters', () => {
    const config = buildConfig({ CI: 'true' });
    expect(config.forbidOnly).toBe(true);
    expect(config.retries).toBe(2);
    expect(config.workers).toBe(1);
    expect(config.reporter).toEqual([['dot'], ['html', { open: 'never' }]]);
  });

  test('CI=false, CI=0 and an empty CI are not CI', () => {
    for (const CI of ['false', 'FALSE', '0', '']) {
      const config = buildConfig({ CI });
      expect(config.retries, `CI=${JSON.stringify(CI)}`).toBe(0);
      expect(config.forbidOnly, `CI=${JSON.stringify(CI)}`).toBe(false);
    }
    expect(buildConfig({ CI: '1' }).retries).toBe(2);
  });

  test('the shop URL: SHOP_PORT builds a local URL and web server, SHOP_URL replaces both', () => {
    const local = buildConfig({ SHOP_PORT: '4312' });
    expect(local.use?.baseURL).toBe('http://127.0.0.1:4312/');
    expect(local.webServer).toEqual({
      command: 'node scripts/serve-shop.mjs 4312',
      url: 'http://127.0.0.1:4312/index.html',
      reuseExistingServer: true,
    });
    expect(buildConfig({}).use?.baseURL).toBe('http://127.0.0.1:4310/');
    expect(buildConfig({ CI: 'true', SHOP_PORT: '4312' }).webServer).toMatchObject({
      reuseExistingServer: false,
    });

    const remote = buildConfig({ SHOP_URL: 'https://shop.example/', SHOP_PORT: '4312' });
    expect(remote.use?.baseURL).toBe('https://shop.example/');
    expect(remote.webServer).toBeUndefined();
  });

  test('an unknown SUITE stops the run with a message that names SUITE', () => {
    expect(() => buildConfig({ SUITE: 'nightly' })).toThrow(/SUITE.*nightly/);
    expect(() => buildConfig({ SUITE: 'smoke' })).not.toThrow();
    expect(() => buildConfig({ SUITE: '' })).not.toThrow();
  });

  test('regression: setup first, then the desktop and mobile projects get the right files', () => {
    const config = buildConfig({ SUITE: 'regression' });
    expect(config.projects?.map((p) => p.name)).toEqual(['setup', 'chromium', 'mobile']);
    expect(config.projects?.find((p) => p.name === 'chromium')?.dependencies).toEqual(['setup']);
    expect(config.projects?.find((p) => p.name === 'mobile')?.dependencies).toEqual(['setup']);
    expect(config.projects?.find((p) => p.name === 'mobile')?.use?.isMobile).toBe(true);
    expect(config.projects?.find((p) => p.name === 'chromium')?.use?.isMobile).toBeFalsy();

    // what Playwright itself selects with this configuration
    const tests = listTests(SAMPLE_CONFIG, { SUITE: 'regression' });
    expect(names(tests, 'setup')).toEqual(['seed the shop data']);
    expect(names(tests, 'chromium')).toEqual([...SHARED_TITLES, 'Tab moves through the header links'].sort());
    expect(names(tests, 'mobile')).toEqual(
      [...SHARED_TITLES, 'the cart link is reachable at phone width'].sort(),
    );
  });

  test('an unset SUITE is the regression suite', () => {
    const tests = listTests(SAMPLE_CONFIG, {});
    expect(new Set(tests.map((t) => t.project))).toEqual(new Set(['setup', 'chromium', 'mobile']));
  });

  test('smoke: only @smoke tests, only on chromium, and the setup project still runs', () => {
    const config = buildConfig({ SUITE: 'smoke' });
    expect(config.projects?.map((p) => p.name)).toEqual(['setup', 'chromium']);
    expect(config.grep, 'a top-level grep would drop the setup tests').toBeUndefined();

    const tests = listTests(SAMPLE_CONFIG, { SUITE: 'smoke' });
    expect(names(tests, 'chromium')).toEqual([...SMOKE_TITLES].sort());
    expect(names(tests, 'setup')).toEqual(['seed the shop data']);
    expect(tests.filter((t) => t.project === 'mobile')).toEqual([]);
  });

  test('on CI the same sample run is still selected by the same projects', () => {
    const tests = listTests(SAMPLE_CONFIG, { CI: 'true', SUITE: 'smoke' });
    expect(tests.map((t) => `${t.project}: ${t.title}`).sort()).toEqual(
      ['setup: seed the shop data', ...SMOKE_TITLES.map((title) => `chromium: ${title}`)].sort(),
    );
  });
});
