// Exercise - make racy reads deterministic by waiting for the signal, not for time.
//
// Lesson: "Parallel runs, sharding and flaky tests". Tests: tests/parallel/par-settled-reads.spec.ts
// Run: npx playwright test tests/parallel/par-settled-reads.spec.ts --repeat-each=3
//
// Each helper below reads the page right after something happened. The shop does its work later - the
// catalog shows its products after a minimum loading time, sorting re-renders after a delay, "Add to
// cart" updates the badge after a (fake) server call - so every read sees the old page, every time.
// Rewrite the helpers so they wait for the page to be ready (a web-first assertion on a signal the
// page gives), then read. No waitForTimeout and no timers: a fixed pause is a guess, and a guess is a flake.
import type { Page } from '@playwright/test';

/** The product names, once the catalog has finished loading (the test has already opened it). */
export async function catalogNames(page: Page): Promise<string[]> {
  return page.getByTestId('product-name').allTextContents();
}

/** Sorts by the option's visible text and returns the names in the new order. */
export async function namesSortedBy(page: Page, option: string): Promise<string[]> {
  await page.getByLabel('Sort by').selectOption({ label: option });
  return page.getByTestId('product-name').allTextContents();
}

/** Clicks "Add to cart" for the sku and returns the number the cart badge shows once it has updated. */
export async function addAndCount(page: Page, sku: string): Promise<number> {
  await page.getByTestId(`add-to-cart-${sku}`).click();
  return Number(await page.getByTestId('cart-count').textContent());
}

/** After a failed load: clicks "Try again" and returns the product names once the catalog has loaded. */
export async function namesAfterRetry(page: Page): Promise<string[]> {
  await page.getByTestId('retry').click();
  return page.getByTestId('product-name').allTextContents();
}
