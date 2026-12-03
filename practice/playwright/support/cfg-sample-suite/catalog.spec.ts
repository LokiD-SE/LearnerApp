import { expect, test } from '@playwright/test';

test('lists six products', async ({ page }) => {
  await page.goto('index.html');
  await expect(page.getByTestId('product-card')).toHaveCount(6);
});

test('sorts by price, low to high', async ({ page }) => {
  await page.goto('index.html');
  await page.getByLabel('Sort by').selectOption({ label: 'Price: low to high' });
});
