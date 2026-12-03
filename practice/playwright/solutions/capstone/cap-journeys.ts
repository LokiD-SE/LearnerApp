// Reference solution - the journeys use only the page objects' methods. Declines are read after the overlay is
// gone (payAndExpectDecline waits for that); settlement is followed with expect.poll, which retries the read
// until the status is the expected one or the timeout ends - no fixed sleep.
import { expect } from '@playwright/test';
import type { CheckoutPage } from '../../framework/pages/checkout-page';
import type { OrderPage } from '../../framework/pages/order-page';

export interface DeclineResult {
  message: string;
  canRetry: boolean;
}

export async function payWithDeclinedCard(
  checkout: CheckoutPage,
  card: string,
  email: string,
  nameOnCard: string,
): Promise<DeclineResult> {
  await checkout.enterEmail(email);
  await checkout.enterCard(card, nameOnCard);
  const message = await checkout.payAndExpectDecline();
  return { message, canRetry: await checkout.canPay() };
}

export async function retryWithCard(
  checkout: CheckoutPage,
  card: string,
  nameOnCard: string,
): Promise<OrderPage> {
  await checkout.enterCard(card, nameOnCard);
  return checkout.payAndExpectOrder();
}

export interface Settlement {
  arrivedAs: string;
  settledAs: string;
  orderId: string;
}

export async function payAndAwaitSettlement(
  checkout: CheckoutPage,
  card: string,
  email: string,
  nameOnCard: string,
  expected: 'SUCCEEDED' | 'FAILED',
  timeoutMs = 10_000,
): Promise<Settlement> {
  await checkout.enterEmail(email);
  await checkout.enterCard(card, nameOnCard);
  const order = await checkout.payAndExpectOrder();
  const arrivedAs = await order.status();
  await expect
    .poll(() => order.status(), { timeout: timeoutMs, message: `order status never became ${expected}` })
    .toBe(expected);
  return { arrivedAs, settledAs: await order.status(), orderId: await order.orderId() };
}
