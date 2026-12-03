import { expect, test } from './auth-demo-per-worker';

// two merchants, two workers: each test refunds 1.00 of ITS OWN shop's first order and sees exactly
// that change - nobody else touches that shop's orders
test.describe.configure({ mode: 'parallel' });

for (const label of ['first', 'second']) {
  test(`${label} test: a partial refund changes only this worker's shop`, async ({ page, account }) => {
    await page.goto('/account.html');
    await expect(page.getByTestId('who')).toHaveText(`${account} (merchant-admin)`);
    const orders = await page.request.get('/api/orders');
    const before = (await orders.json()) as { id: string; refundedMinor: number }[];
    const target = before[0]!;
    const refund = await page.request.post(`/api/orders/${target.id}/refund`, { data: { amountMinor: 100 } });
    expect(refund.status()).toBe(200);
    expect(((await refund.json()) as { refundedMinor: number }).refundedMinor).toBe(
      target.refundedMinor + 100,
    );
  });
}
