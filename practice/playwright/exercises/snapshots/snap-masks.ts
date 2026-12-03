// Exercise - mask what changes, never what matters.
//
// Lesson: "Visual comparisons and ARIA snapshots". Tests: tests/snapshots/snap-masks.spec.ts
// Run: npx playwright test tests/snapshots/snap-masks.spec.ts
//
// The order confirmation page (order.html) shows a random order id that differs on every order, the status
// and the amount paid. A screenshot of it can only be stable if the id is masked - and it must still show
// the amount and the status, because that is what the page is for.
import type { Locator, Page } from '@playwright/test';

/**
 * The regions of the order page to pass to `toHaveScreenshot({ mask })`: everything that changes from order
 * to order and nothing a reviewer needs to see. A mask covers the element's bounding box.
 */
export function orderPageMasks(page: Page): Locator[] {
  throw new Error('TODO: return the locators to mask on the order page');
}
