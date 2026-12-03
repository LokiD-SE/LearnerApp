import { CatalogPage } from '../../framework/pages/catalog-page';
import { expect, test } from '../../support/cap-test';

// The capstone suite, catalog and cart: CAT-01 to CAT-04 and CART-01 from the risk-based test list.
// Titles start with the plan's id; tags come from the plan (see support/cap-test-plan.ts).

test(
  'CAT-01 the catalog lists the six products with their prices',
  {
    tag: ['@smoke', '@regression', '@catalog'],
  },
  async ({ catalog, prices, page }) => {
    expect(await catalog.productNames()).toHaveLength(6);
    const shown = await page
      .getByTestId('product-price')
      .evaluateAll((nodes) => nodes.map((node) => Number((node as HTMLElement).dataset.amountMinor)));
    expect(shown.sort((a, b) => a - b)).toEqual([...prices.values()].sort((a, b) => a - b));
  },
);

test(
  'CAT-02 a failing catalog API shows an error and Try again recovers',
  {
    tag: ['@regression', '@catalog'],
  },
  async ({ page }) => {
    await page.route('**/products.json', (route) =>
      route.fulfill({ status: 503, body: 'Service unavailable' }),
    );
    await CatalogPage.open(page);
    await expect(page.getByTestId('catalog-error')).toContainText('Products could not be loaded.');

    await page.unroute('**/products.json'); // the API recovers
    await page.getByTestId('retry').click();
    await expect(page.getByTestId('product-card')).toHaveCount(6);
  },
);

test(
  'CAT-03 a malformed catalog response shows the error state',
  {
    tag: ['@regression', '@catalog'],
  },
  async ({ page }) => {
    await page.route('**/products.json', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"not": "a list"' }),
    );
    await CatalogPage.open(page);
    await expect(page.getByTestId('catalog-error')).toBeVisible();
    await expect(page.getByTestId('product-card')).toHaveCount(0);
  },
);

test(
  'CAT-04 a slow catalog shows the loading state first',
  {
    tag: ['@regression', '@catalog'],
  },
  async ({ page }) => {
    // The test decides when the response may continue, so "slow" never depends on a clock.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/products.json', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('index.html');
    await expect(page.getByTestId('product-list')).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByTestId('product-card')).toHaveCount(0);

    release();
    await expect(page.getByTestId('product-list')).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByTestId('product-card')).toHaveCount(6);
  },
);

test(
  'CART-01 adding a product twice gives quantity 2 and the right total',
  {
    tag: ['@smoke', '@regression', '@cart'],
  },
  async ({ catalog, prices }) => {
    await catalog.addToCart('oat-milk');
    await catalog.addToCart('oat-milk');
    await catalog.header.expectCartCount(2);
    const checkout = await catalog.header.goToCheckout();
    expect(await checkout.totalMinor()).toBe(2 * prices.get('oat-milk')!);
  },
);
