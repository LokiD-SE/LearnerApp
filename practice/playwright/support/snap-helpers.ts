// Helpers for the snapshot exercises (lesson "Visual comparisons and ARIA snapshots").
//
// Screenshot baselines are machine-specific, so these exercises never commit a PNG. A test captures its own
// baseline first, in the same run, with the same browser and the same fonts, and compares a second render with it.
// The baseline file is written where Playwright looks for it (testInfo.snapshotPath) and removed after the test.
import { mkdir, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { test as base, type Locator, type Page } from '@playwright/test';

export interface SeedLine {
  sku: string;
  quantity: number;
}

/** Puts lines in the shop's cart (it lives in sessionStorage) and opens the cart page. */
export async function openCartWith(page: Page, lines: SeedLine[]): Promise<void> {
  await page.goto('cart.html');
  await page.evaluate((value) => sessionStorage.setItem('sandpay-shop-cart', JSON.stringify(value)), lines);
  await page.goto('cart.html');
}

export interface SeedOrder {
  id: string;
  /** minor units, for example 1899 for 18.99 */
  total: number;
  status: 'SUCCEEDED' | 'PENDING' | 'FAILED';
}

/** Stores an order the way the shop's checkout would, and opens its order page. Nothing is paid or waited for. */
export async function openOrder(page: Page, order: SeedOrder): Promise<void> {
  await page.goto('order.html?id=none');
  await page.evaluate((value) => {
    const stored = { ...value, email: 'buyer@example.test', lines: [], settlesAs: null, settlesAt: null };
    sessionStorage.setItem('sandpay-shop-orders', JSON.stringify({ [value.id]: stored }));
  }, order);
  await page.goto(`order.html?id=${order.id}`);
}

export interface Baselines {
  /**
   * Takes a screenshot of the page now and stores it as the baseline that
   * `expect(page).toHaveScreenshot(name)` compares with later in the same test. Returns that name.
   */
  capture(page: Page, options?: { mask?: Locator[] }): Promise<string>;
}

export const test = base.extend<{ baselines: Baselines }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright needs the destructuring pattern to see that no fixture is used
  baselines: async ({}, use, testInfo) => {
    const written: string[] = [];
    await use({
      async capture(page, options = {}) {
        // unique per test, so tests running in parallel never share a baseline file
        const name = `baseline-${testInfo.testId}-${written.length + 1}.png`;
        const file = testInfo.snapshotPath(name);
        await mkdir(dirname(file), { recursive: true });
        // the same settings toHaveScreenshot uses by default
        await writeFile(
          file,
          await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', ...options }),
        );
        written.push(file);
        return name;
      },
    });
    for (const file of written) await rm(file, { force: true });
    // the snapshot folder goes too, unless another test of the same file is still using it
    await rmdir(dirname(testInfo.snapshotPath('x.png'))).catch(() => undefined);
  },
});

export { expect } from '@playwright/test';
