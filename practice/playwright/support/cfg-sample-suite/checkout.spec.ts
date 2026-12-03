import { test } from '@playwright/test';

test.describe('checkout', { tag: '@checkout' }, () => {
  test('pays with the success card', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('checkout.html');
  });

  test('shows the reason when a card is declined', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('checkout.html');
  });

  test('a PENDING order settles later', { tag: '@slow' }, async ({ page }) => {
    await page.goto('checkout.html');
  });
});
