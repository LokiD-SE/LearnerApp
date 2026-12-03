import { OrderPage } from '../../framework/pages/order-page';
import { expect, test } from '../../support/cap-test';

// The capstone suite, checkout and the API: PAY-01, PAY-04 to PAY-06, API-01 and API-02. PAY-02 and PAY-03
// are the journeys of exercise 1 (cap-journeys.spec.ts).

const email = 'learner@example.com';
const name = 'Asha Rao';

test(
  'PAY-01 a successful payment creates a paid order',
  {
    tag: ['@smoke', '@regression', '@payments'],
  },
  async ({ catalog, prices }) => {
    await catalog.addToCart('espresso-beans');
    const checkout = await catalog.header.goToCheckout();
    await checkout.enterEmail(email);
    await checkout.enterCard('sandpay-success', name);
    const order = await checkout.payAndExpectOrder();
    expect(await order.status()).toBe('SUCCEEDED');
    expect(await order.orderId()).toMatch(/^ord_/);
    expect(await order.totalMinor()).toBe(prices.get('espresso-beans'));
  },
);

test(
  'PAY-04 a PENDING order that settles as FAILED says so',
  {
    tag: ['@regression', '@payments', '@slow'],
  },
  async ({ checkoutWith, page }) => {
    const checkout = await checkoutWith([{ sku: 'oat-milk', quantity: 1 }]);
    await checkout.enterEmail(email);
    await checkout.enterCard('sandpay-pending-then-failed', name);
    const order = await checkout.payAndExpectOrder();
    expect(await order.status()).toBe('PENDING');
    await expect.poll(() => order.status(), { timeout: 10_000 }).toBe('FAILED');
    await expect(page.getByTestId('order-message')).toContainText('You have not been charged');
  },
);

test(
  'PAY-05 a double click on Pay creates one order',
  {
    tag: ['@regression', '@payments'],
  },
  async ({ checkoutWith, page }) => {
    const checkout = await checkoutWith([{ sku: 'filter-papers', quantity: 1 }]);
    await checkout.enterEmail(email);
    await checkout.enterCard('sandpay-success', name);
    await page.getByTestId('pay-button').dblclick();
    await OrderPage.loaded(page);
    const orders = await page.evaluate(
      () => Object.keys(JSON.parse(sessionStorage.getItem('sandpay-shop-orders') ?? '{}')).length,
    );
    expect(orders).toBe(1);
  },
);

test(
  'PAY-06 an unknown test card is rejected inside the frame',
  {
    tag: ['@regression', '@payments'],
  },
  async ({ checkoutWith }) => {
    const checkout = await checkoutWith([{ sku: 'oat-milk', quantity: 1 }]);
    await checkout.enterEmail(email);
    await checkout.enterCard('sandpay-nope', name);
    await expect.poll(() => checkout.card.error()).toMatch(/^Unknown test card/);
    expect(await checkout.canPay()).toBe(false);
  },
);

test(
  'API-01 products.json keeps its contract',
  {
    tag: ['@regression', '@api'],
  },
  async ({ request }) => {
    const response = await request.get('products.json');
    await expect(response).toBeOK();
    expect(response.headers()['content-type']).toContain('application/json');
    const products = await response.json();
    expect(products).toHaveLength(6);
    for (const product of products) {
      expect(product).toEqual({
        sku: expect.any(String),
        name: expect.any(String),
        price: expect.any(Number),
        featured: expect.any(Number),
      });
      expect(
        Number.isInteger(product.price) && product.price > 0,
        `${product.sku} price in minor units`,
      ).toBe(true);
    }
  },
);

test(
  'API-02 the checkout total equals the API prices times the quantities',
  {
    tag: ['@smoke', '@regression', '@api'],
  },
  async ({ checkoutWith, prices }) => {
    const checkout = await checkoutWith([
      { sku: 'espresso-beans', quantity: 2 },
      { sku: 'ceramic-mug', quantity: 1 },
    ]);
    expect(await checkout.totalMinor()).toBe(2 * prices.get('espresso-beans')! + prices.get('ceramic-mug')!);
  },
);
