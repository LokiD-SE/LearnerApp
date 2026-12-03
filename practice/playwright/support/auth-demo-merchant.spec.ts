import { expect, test } from '@playwright/test';

test('the merchant-admin starts signed in and can refund', async ({ page }) => {
  await page.goto('/account.html');
  await expect(page.getByTestId('who')).toHaveText('lena (merchant-admin)');
  await page.getByTestId('refund-H-1002').click();
  await expect(page.getByTestId('message')).toHaveText('Refunded H-1002');
  await expect(page.getByTestId('order-H-1002')).toContainText('REFUNDED');
});

test('a second test in the project starts signed in too, from the same file', async ({ page }) => {
  await page.goto('/account.html');
  await expect(page.getByTestId('who')).toHaveText('lena (merchant-admin)');
  await expect(page.getByTestId('message')).toHaveText('');
});
