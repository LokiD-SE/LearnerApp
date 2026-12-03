// Reference solution - mask the heading, the whole block that contains the id, not the id's <span>. A mask
// covers the bounding box of what it is given; the box of an inline <span> is as wide as its text, and
// the width of "ord_iiiiiiii" is not the width of "ord_wwwwwwww", so the pink box itself would differ. The
// heading's box is the same on every order. The total and the status stay visible: they are asserted
// as text elsewhere, and a payment screenshot that hides the amount proves nothing about it.
import type { Locator, Page } from '@playwright/test';

export function orderPageMasks(page: Page): Locator[] {
  return [page.getByRole('heading', { level: 1 })];
}
