import { expect, test } from '../../exercises/auth/role-test';

// serial: the three tests run in order, in ONE worker, so the last one can count that worker's logins
test.describe('one signed-in page per role', { tag: '@exercise' }, () => {
  test.describe.configure({ mode: 'serial' });

  test('customer and merchant are different people in the same test', async ({
    customerPage,
    merchantPage,
  }) => {
    await customerPage.goto('/account.html');
    await merchantPage.goto('/account.html');
    await expect(customerPage.getByTestId('who')).toHaveText('mira (customer)');
    await expect(merchantPage.getByTestId('who')).toHaveText('lena (merchant-admin)');
  });

  test('a merchant refund shows in the customer order list', async ({ customerPage, merchantPage }) => {
    await merchantPage.goto('/account.html');
    await merchantPage.getByTestId('refund-H-1002').click();
    await expect(merchantPage.getByTestId('message')).toHaveText('Refunded H-1002');

    await customerPage.goto('/account.html');
    await expect(customerPage.getByTestId('order-H-1002')).toContainText('REFUNDED');
    await expect(customerPage.getByTestId('order-H-1001')).toContainText('PAID');
  });

  test('a customer has no refund button, and the server refuses the call too', async ({ customerPage }) => {
    await customerPage.goto('/account.html');
    await expect(customerPage.getByTestId('order-H-1001')).toBeVisible();
    await expect(customerPage.getByRole('button', { name: 'Refund' })).toHaveCount(0);
    const response = await customerPage.request.post('/api/orders/H-1001/refund', {
      data: { amountMinor: 100 },
    });
    expect(response.status()).toBe(403);
  });

  test('each role was logged in once for the whole worker, not once per test', async ({ roleServer }) => {
    expect(roleServer.stats().logins).toBe(2);
  });
});
