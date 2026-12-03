// A forgotten test.only: locally it silently skips every other test; with forbidOnly (CI) the run fails.
import { expect, test } from '@playwright/test';

test('card form validates the expiry month', async () => {
  expect(12).toBeLessThanOrEqual(12);
});

test.only('checkout total includes the delivery fee', async () => {
  expect(1899 + 300).toBe(2199);
});
