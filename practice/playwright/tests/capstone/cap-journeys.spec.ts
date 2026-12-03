import type { Page } from '@playwright/test';
import { CatalogPage } from '../../framework/pages/catalog-page';
import type { CheckoutPage } from '../../framework/pages/checkout-page';
import { expect, test } from '@playwright/test';
import {
  payAndAwaitSettlement,
  payWithDeclinedCard,
  retryWithCard,
} from '../../exercises/capstone/cap-journeys';

const email = 'learner@example.com';
const name = 'Asha Rao';

async function checkoutWithOatMilk(page: Page): Promise<CheckoutPage> {
  const catalog = await CatalogPage.open(page);
  await catalog.addToCart('oat-milk');
  return catalog.header.goToCheckout();
}

/** How many orders this browser tab has created: the shop keeps them in sessionStorage. */
const ordersCreated = (page: Page) =>
  page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('sandpay-shop-orders') ?? '{}')).length);

test.describe('capstone journeys (PAY-02 and PAY-03)', { tag: '@exercise' }, () => {
  test(
    'PAY-02 a declined card shows the reason, creates no order, and a retry pays once',
    {
      tag: ['@smoke', '@regression', '@payments'],
    },
    async ({ page }) => {
      const checkout = await checkoutWithOatMilk(page);

      const declined = await payWithDeclinedCard(checkout, 'sandpay-insufficient-funds', email, name);
      expect(declined.message).toContain('insufficient funds');
      expect(declined.canRetry).toBe(true);
      expect(await ordersCreated(page), 'a declined payment must not create an order').toBe(0);

      const order = await retryWithCard(checkout, 'sandpay-success', name);
      expect(await order.status()).toBe('SUCCEEDED');
      expect(await order.totalMinor()).toBe(249);
      expect(await ordersCreated(page), 'the retry creates exactly one order').toBe(1);
    },
  );

  test(
    'PAY-03 a PENDING order settles as SUCCEEDED',
    {
      tag: ['@regression', '@payments', '@slow'],
    },
    async ({ page }) => {
      const checkout = await checkoutWithOatMilk(page);
      const settlement = await payAndAwaitSettlement(checkout, 'sandpay-unknown', email, name, 'SUCCEEDED');
      expect(settlement.arrivedAs).toBe('PENDING');
      expect(settlement.settledAs).toBe('SUCCEEDED');
      expect(settlement.orderId).toMatch(/^ord_/);
    },
  );

  test('the settlement helper reports FAILED too, and one order exists either way', async ({ page }) => {
    const checkout = await checkoutWithOatMilk(page);
    const settlement = await payAndAwaitSettlement(
      checkout,
      'sandpay-pending-then-failed',
      email,
      name,
      'FAILED',
    );
    expect(settlement).toMatchObject({ arrivedAs: 'PENDING', settledAs: 'FAILED' });
    expect(await ordersCreated(page)).toBe(1);
  });

  test('the settlement helper gives up when the status never arrives, and says what it saw', async ({
    page,
  }) => {
    const checkout = await checkoutWithOatMilk(page);
    // sandpay-success is SUCCEEDED at once and never becomes FAILED
    await expect(
      payAndAwaitSettlement(checkout, 'sandpay-success', email, name, 'FAILED', 1_500),
    ).rejects.toThrow(/FAILED/);
  });
});
