// Exercise - tags and annotations on a growing suite.
//
// Lesson: "Projects, configuration and test organisation". Tests: tests/config/cfg-tagging.spec.ts
// Run: npx playwright test tests/config/cfg-tagging.spec.ts
//
// This file is a Playwright test file, but the main configuration never runs it: the spec only LISTS it
// (`playwright test --list --reporter=json`). Edit the declarations below, not the test bodies:
//
//  1. `--grep @smoke` must select exactly two tests: the checkout-critical ones - paying with the success
//     card and a declined card. Tag them with { tag: '@smoke' }. Nothing else is smoke.
//  2. Every test in the `checkout` group is a payments test. Tag the GROUP with '@payments' once (do not
//     repeat the tag on each test), and keep the other groups free of it.
//  3. The PENDING test takes about five seconds on the real shop. Tag it '@slow' so a fast run can skip it
//     with `--grep-invert @slow`, and keep it OUT of @smoke.
//  4. "A double click on Pay creates one order" does not work as written: the shop disables Pay after the
//     first click, so the second click waits for a button that never comes back and the test times out
//     (the shop is right, the test is wrong). It needs a rewrite that counts orders - ticket PAY-412. Do
//     not delete the test (the double-charge risk is real) and do not leave it failing: declare it with
//     test.fixme and record the ticket as an annotation { type: 'issue', description: 'PAY-412' }.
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

test.describe('checkout', () => {
  test('pays with the success card', async ({ page }) => {
    const checkout = await checkoutWithEspresso(page);
    await checkout.enterEmail('learner@example.com');
    await checkout.enterCard('sandpay-success', 'Asha Rao');
    await checkout.payAndExpectOrder();
  });

  test('shows the reason when a card is declined', async ({ page }) => {
    const checkout = await checkoutWithEspresso(page);
    await checkout.enterEmail('learner@example.com');
    await checkout.enterCard('sandpay-insufficient-funds', 'Asha Rao');
    await checkout.payAndExpectDecline();
  });

  test('a PENDING order settles later', async ({ page }) => {
    const checkout = await checkoutWithEspresso(page);
    await checkout.enterEmail('learner@example.com');
    await checkout.enterCard('sandpay-unknown', 'Asha Rao');
    await checkout.payAndExpectOrder();
  });

  test('a double click on Pay creates one order', async ({ page }) => {
    const checkout = await checkoutWithEspresso(page);
    await checkout.enterEmail('learner@example.com');
    await checkout.enterCard('sandpay-success', 'Asha Rao');
    await page.getByTestId('pay-button').dblclick();
    await checkout.payAndExpectOrder();
  });
});
