// Reference solution - wait for the signal the page gives, then read.
//
// The catalog list marks itself aria-busy while it loads or re-sorts; the cart badge shows the new count
// when the (fake) server call has finished. Web-first assertions retry until those signals appear, so the
// helpers take exactly as long as the page does - on a fast machine and on a slow one.
import { expect, type Page } from '@playwright/test';

/** The list is ready when it stops being busy. */
async function listIdle(page: Page): Promise<void> {
  await expect(page.getByTestId('product-list')).toHaveAttribute('aria-busy', 'false');
}

export async function catalogNames(page: Page): Promise<string[]> {
  await listIdle(page);
  return page.getByTestId('product-name').allTextContents();
}

export async function namesSortedBy(page: Page, option: string): Promise<string[]> {
  await page.getByLabel('Sort by').selectOption({ label: option });
  await listIdle(page);
  return page.getByTestId('product-name').allTextContents();
}

export async function addAndCount(page: Page, sku: string): Promise<number> {
  const badge = page.getByTestId('cart-count');
  const before = Number(await badge.textContent());
  await page.getByTestId(`add-to-cart-${sku}`).click();
  await expect(badge).toHaveText(String(before + 1));
  return before + 1;
}

export async function namesAfterRetry(page: Page): Promise<string[]> {
  await page.getByTestId('retry').click();
  await listIdle(page);
  return page.getByTestId('product-name').allTextContents();
}
