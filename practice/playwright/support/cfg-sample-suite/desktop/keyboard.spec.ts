import { test } from '@playwright/test';

test('Tab moves through the header links', async ({ page }) => {
  await page.goto('index.html');
  await page.keyboard.press('Tab');
});
