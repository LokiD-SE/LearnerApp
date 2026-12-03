import { expect, test as setup } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { AUTH_DIR, CUSTOMER_STATE, MERCHANT_STATE } from './auth-demo-paths';
import { ACCOUNTS } from './auth-server.mjs';

setup.beforeAll(() => mkdirSync(AUTH_DIR, { recursive: true }));

// one login through the real form: this is the one place the form itself is exercised
setup('sign in as the customer through the form', async ({ page }) => {
  await page.goto('/login.html');
  await page.getByLabel('Username').fill('mira');
  await page.getByLabel('Password').fill(ACCOUNTS.mira!.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('who')).toHaveText('mira (customer)');
  await page.context().storageState({ path: CUSTOMER_STATE });
});

// one login through the API: no browser needed, so it is faster
setup('sign in as the merchant through the API', async ({ request }) => {
  const response = await request.post('/api/login', {
    data: { username: 'lena', password: ACCOUNTS.lena!.password },
  });
  expect(response.ok()).toBe(true);
  await request.storageState({ path: MERCHANT_STATE });
});
