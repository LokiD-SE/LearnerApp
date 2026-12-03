import { test } from '@playwright/test';

test('the cart link is reachable at phone width', async ({ page }) => {
  await page.goto('index.html');
  await page.getByTestId('cart-link').tap();
});
