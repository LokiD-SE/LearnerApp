import { expect, test } from '@playwright/test';

// Four controlled tests, one per status the release gate counts. Nothing here depends on luck: the "flaky"
// test fails on its first attempt because test.info().retry is 0 - a counter, not a race.

test('DEMO-1 passes on the first attempt', { tag: ['@smoke', '@regression'] }, async () => {
  expect(1 + 1).toBe(2);
});

test('DEMO-2 is flaky: it fails once, then passes on the retry', { tag: '@regression' }, async () => {
  expect(test.info().retry, 'the first attempt (retry 0) fails by design').toBeGreaterThan(0);
});

test('DEMO-3 fails every attempt', { tag: ['@smoke', '@regression'] }, async () => {
  expect('one order').toBe('two orders');
});

test.skip('DEMO-4 is skipped', { tag: '@regression' }, async () => {});
