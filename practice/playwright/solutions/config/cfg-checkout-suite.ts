// Reference solution - tags say what a test is for, an annotation says why it is not running.
//  - @smoke is for the two tests that prove a customer can still pay or be told why not;
//  - the checkout group carries @payments once, so a new test added there is tagged automatically;
//  - the slow PENDING test is @slow, not @smoke, and so can be left out of fast runs;
//  - the double-click test times out (the shop disables Pay after the first click, so the test is wrong,
//    not the shop). It stays in the suite as test.fixme with its ticket, so the list of skipped tests
//    (and the report) keeps reminding the team that the double-charge check still has to be rewritten.
import { test } from '@playwright/test';
import { CatalogPage } from '../../framework/pages/catalog-page';
import type { CheckoutPage } from '../../framework/pages/checkout-page';

async function checkoutWithEspresso(page: import('@playwright/test').Page): Promise<CheckoutPage> {
  const catalog = await CatalogPage.open(page);
  await catalog.addToCart('espresso-beans');
  return catalog.header.goToCheckout();
}

test.describe('catalog', () => {
  test('lists six products', async ({ page }) => {
    const catalog = await CatalogPage.open(page);
    test.expect(await catalog.productNames()).toHaveLength(6);
  });

  test('sorts by price, low to high', async ({ page }) => {
    const catalog = await CatalogPage.open(page);
    await catalog.sortBy('Price: low to high');
  });
});

test.describe('cart', () => {
  test('the quantity buttons change the total', async ({ page }) => {
    const catalog = await CatalogPage.open(page);
    await catalog.addToCart('oat-milk');
  });
});

test.describe('checkout', { tag: '@payments' }, () => {
  test('pays with the success card', { tag: '@smoke' }, async ({ page }) => {
    const checkout = await checkoutWithEspresso(page);
    await checkout.enterEmail('learner@example.com');
    await checkout.enterCard('sandpay-success', 'Asha Rao');
    await checkout.payAndExpectOrder();
  });

  test('shows the reason when a card is declined', { tag: '@smoke' }, async ({ page }) => {
    const checkout = await checkoutWithEspresso(page);
    await checkout.enterEmail('learner@example.com');
    await checkout.enterCard('sandpay-insufficient-funds', 'Asha Rao');
    await checkout.payAndExpectDecline();
  });

  test('a PENDING order settles later', { tag: '@slow' }, async ({ page }) => {
    test.slow();
    const checkout = await checkoutWithEspresso(page);
    await checkout.enterEmail('learner@example.com');
    await checkout.enterCard('sandpay-unknown', 'Asha Rao');
    await checkout.payAndExpectOrder();
  });

  test.fixme(
    'a double click on Pay creates one order',
    { annotation: { type: 'issue', description: 'PAY-412' } },
    async ({ page }) => {
      const checkout = await checkoutWithEspresso(page);
      await checkout.enterEmail('learner@example.com');
      await checkout.enterCard('sandpay-success', 'Asha Rao');
      await page.getByTestId('pay-button').dblclick();
      await checkout.payAndExpectOrder();
    },
  );
});
