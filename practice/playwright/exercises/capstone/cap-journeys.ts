// Exercise - two checkout journeys for the capstone suite: a declined card, and a PENDING order that settles.
//
// Lesson: "Capstone suite and Playwright mock interview". Tests: tests/capstone/cap-journeys.spec.ts
// Run: npx playwright test tests/capstone/cap-journeys.spec.ts
//
// Write both journeys with the given page objects (framework/pages): no raw selectors, no sleeps. Test cards:
//   sandpay-insufficient-funds, sandpay-card-declined  declined after about a second; no order is created
//   sandpay-success                                    an order that is SUCCEEDED at once
//   sandpay-unknown                                    PENDING at first, SUCCEEDED about 3 seconds later
//   sandpay-pending-then-failed                        PENDING at first, FAILED about 3 seconds later
import type { CheckoutPage } from '../../framework/pages/checkout-page';
import type { OrderPage } from '../../framework/pages/order-page';

export interface DeclineResult {
  /** The decline message the shopper sees. */
  message: string;
  /** Whether the Pay button is usable again, so the shopper can try another card. */
  canRetry: boolean;
}

/**
 * Enters the email and a card that will be declined, pays, and returns what the shopper sees once the
 * processing overlay is gone.
 */
export async function payWithDeclinedCard(
  checkout: CheckoutPage,
  card: string,
  email: string,
  nameOnCard: string,
): Promise<DeclineResult> {
  throw new Error('TODO: enter the email and the card, pay, and read the decline message');
}

/**
 * After a decline: enters another card on the same checkout page (the email stays), pays, and returns the
 * order page. The caller checks the order.
 */
export async function retryWithCard(
  checkout: CheckoutPage,
  card: string,
  nameOnCard: string,
): Promise<OrderPage> {
  throw new Error('TODO: enter the new card, pay, and wait for the order page');
}

export interface Settlement {
  /** The status the order page showed when it opened. */
  arrivedAs: string;
  /** The status once it was final. */
  settledAs: string;
  orderId: string;
}

/**
 * Pays with a card whose payment ends PENDING, and follows the order until it is `expected` (SUCCEEDED or
 * FAILED). Gives up, with an error naming the last status seen, after `timeoutMs`.
 */
export async function payAndAwaitSettlement(
  checkout: CheckoutPage,
  card: string,
  email: string,
  nameOnCard: string,
  expected: 'SUCCEEDED' | 'FAILED',
  timeoutMs = 10_000,
): Promise<Settlement> {
  throw new Error('TODO: pay, record the first status, then poll the order until it is final');
}
