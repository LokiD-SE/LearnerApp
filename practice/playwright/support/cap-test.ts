// The capstone's fixtures, built on the framework's page objects: a loaded catalog, the catalog API's prices
// read through the `request` fixture, and a checkout page with a prepared cart.
import { test as base } from '@playwright/test';
import { CatalogPage } from '../framework/pages/catalog-page';
import { CheckoutPage } from '../framework/pages/checkout-page';
import type { Product } from '../framework/product';

export interface CartLine {
  sku: string;
  quantity: number;
}

export interface CapFixtures {
  /** The product catalog, opened and fully loaded. */
  catalog: CatalogPage;
  /** Price in minor units by sku, as the catalog API serves it: the expected values for money checks. */
  prices: Map<string, number>;
  /**
   * Opens the checkout with these lines already in the cart. The shop has no cart API - its cart lives in
   * sessionStorage - so the setup writes that state directly, which is this shop's version of API setup.
   * The UI path to the same state has its own test (CART-01).
   */
  checkoutWith: (lines: CartLine[]) => Promise<CheckoutPage>;
}

export const test = base.extend<CapFixtures>({
  catalog: async ({ page }, use) => {
    await use(await CatalogPage.open(page));
  },

  prices: async ({ request }, use) => {
    const response = await request.get('products.json');
    if (!response.ok()) throw new Error(`products.json answered HTTP ${response.status()}`);
    const products = (await response.json()) as Product[];
    await use(new Map(products.map((product) => [product.sku, product.price])));
  },

  checkoutWith: async ({ page }, use) => {
    await use(async (lines) => {
      await page.goto('cart.html'); // any shop page: it gives sessionStorage an origin to write to
      await page.evaluate((cart) => sessionStorage.setItem('sandpay-shop-cart', JSON.stringify(cart)), lines);
      return CheckoutPage.open(page);
    });
  },
});

export { expect } from '@playwright/test';
