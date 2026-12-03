import { expect, test } from '@playwright/test';

// no login in the test: the project's storageState already holds the customer's cookie and localStorage
test('the customer starts signed in and sees only their own orders', async ({ page }) => {
  await page.goto('/account.html');
  await expect(page.getByTestId('who')).toHaveText('mira (customer)');
  await expect(page.getByTestId('prefs')).toHaveText('compact'); // localStorage came with the state
  await expect(page.getByTestId('tab-token')).toHaveText('missing'); // sessionStorage did not
  await expect(page.getByTestId('order-H-1001')).toBeVisible();
  await expect(page.getByTestId('order-D-2001')).toHaveCount(0);
});

test.describe('the logged-out path', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('without a session the protected page redirects to sign-in', async ({ page }) => {
    await page.goto('/account.html');
    await expect(page).toHaveURL(/\/login\.html$/);
  });
});
