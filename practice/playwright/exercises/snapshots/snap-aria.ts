// Exercise - write ARIA snapshot templates for the shop.
//
// Lesson: "Visual comparisons and ARIA snapshots". Tests: tests/snapshots/snap-aria.spec.ts
// Run: npx playwright test tests/snapshots/snap-aria.spec.ts
//
// A template is the YAML-like text that `expect(locator).toMatchAriaSnapshot(template)` compares with the
// accessibility tree. To see the tree of a region, print `await locator.ariaSnapshot()` in a scratch test.
// Templates are constraints, not full copies: leave out what the test should not care about.

export interface CartLine {
  /** the product name, for example "Espresso beans 1 kg" */
  name: string;
  quantity: number;
  /** the line total as the page shows it, for example "€18.99" */
  total: string;
}

/**
 * The template for the cart page's <main>: the "Your cart" heading, the "Cart lines" table with one row per
 * line (the product name, the quantity and the line total) and the grand total.
 * It must fail when a quantity or a total on the page is different from the one given.
 */
export function cartAriaTemplate(lines: CartLine[], grandTotal: string): string {
  throw new Error('TODO: build the template - rows for each line, then the grand total');
}

/**
 * The template for the checkout page's "Payment" region: the email field and the Pay button, which is
 * disabled until the email and the card are filled in. The button's accessible name carries the amount.
 */
export function payRegionAriaTemplate(grandTotal: string): string {
  throw new Error('TODO: build the template - region, email textbox, disabled Pay button');
}
