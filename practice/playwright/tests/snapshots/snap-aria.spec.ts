import { expect, test } from '@playwright/test';
import { cartAriaTemplate, payRegionAriaTemplate, type CartLine } from '../../exercises/snapshots/snap-aria';
import { openCartWith } from '../../support/snap-helpers';

const espresso: CartLine = { name: 'Espresso beans 1 kg', quantity: 1, total: '€18.99' };
const oatMilk: CartLine = { name: 'Oat milk 1 L', quantity: 2, total: '€4.98' };
// a mismatch is the result we want in the negative tests; do not wait the full expect timeout for it
const quickly = { timeout: 1500 };

test.describe('aria snapshot templates', { tag: '@exercise' }, () => {
  test('the cart template matches a cart with one line', async ({ page }) => {
    await openCartWith(page, [{ sku: 'espresso-beans', quantity: 1 }]);
    await expect(page.getByRole('main')).toMatchAriaSnapshot(cartAriaTemplate([espresso], '€18.99'));
  });

  test('the cart template matches a cart with two lines, in order', async ({ page }) => {
    await openCartWith(page, [
      { sku: 'espresso-beans', quantity: 1 },
      { sku: 'oat-milk', quantity: 2 },
    ]);
    await expect(page.getByRole('main')).toMatchAriaSnapshot(cartAriaTemplate([espresso, oatMilk], '€23.97'));
  });

  test('the cart template notices a wrong quantity', async ({ page }) => {
    await openCartWith(page, [{ sku: 'espresso-beans', quantity: 2 }]);
    // the page has two espresso beans, the template says one
    await expect(page.getByRole('main')).not.toMatchAriaSnapshot(
      cartAriaTemplate([espresso], '€37.98'),
      quickly,
    );
  });

  test('the cart template notices a wrong line total or grand total', async ({ page }) => {
    await openCartWith(page, [{ sku: 'espresso-beans', quantity: 1 }]);
    const main = page.getByRole('main');
    await expect(main).not.toMatchAriaSnapshot(
      cartAriaTemplate([{ ...espresso, total: '€19.99' }], '€18.99'),
      quickly,
    );
    await expect(main).not.toMatchAriaSnapshot(cartAriaTemplate([espresso], '€19.99'), quickly);
  });

  test('the payment region template matches, and the button name carries the amount', async ({ page }) => {
    await openCartWith(page, [{ sku: 'espresso-beans', quantity: 1 }]);
    await page.goto('checkout.html');
    const payment = page.getByRole('region', { name: 'Payment' });
    await expect(payment).toMatchAriaSnapshot(payRegionAriaTemplate('€18.99'));
    await expect(payment).not.toMatchAriaSnapshot(payRegionAriaTemplate('€19.99'), quickly);
  });
});
