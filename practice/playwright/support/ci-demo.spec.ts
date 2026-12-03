// Six deterministic tests for the "Playwright in CI" lesson. Nothing here uses a browser or the network:
// the flaky test is controlled by the retry counter, not by luck, and the waits are short and fixed.
import { expect, test } from '@playwright/test';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test.describe('checkout', () => {
  test('creates a PENDING order @smoke', async () => {
    await pause(20);
    expect('PENDING').toBe('PENDING');
  });

  test('refund of a settled order is accepted @smoke', async () => {
    await pause(120);
    expect(1899 - 1899).toBe(0);
  });

  // eslint-disable-next-line no-empty-pattern -- Playwright needs the destructuring pattern, even an empty one
  test('3-D Secure challenge completes @quarantine', async ({}, testInfo) => {
    // QUARANTINED: fails on the first attempt only; PAY-1234, review by 2026-12-16
    testInfo.annotations.push({ type: 'quarantine', description: 'PAY-1234 until 2026-12-16' });
    await pause(40);
    expect(testInfo.retry, 'the challenge frame was not ready on the first attempt').toBeGreaterThan(0);
  });
});

test.describe('settlement', () => {
  test('lists the settlement batches @smoke', async () => {
    expect([1, 2, 3, 4, 5, 6]).toHaveLength(6);
  });

  test('ledger total equals the settlement report', async () => {
    await pause(60);
    expect(1999, 'ledger total (minor units)').toBe(2000);
  });

  test('partial capture of a split order', async () => {
    test.skip(true, 'feature flag partial-capture is off in this environment');
    expect(true).toBe(true);
  });
});
