// Exercise - test data that cannot collide when tests run in parallel, repeated or retried.
//
// Lesson: "Parallel runs, sharding and flaky tests". Tests: tests/parallel/par-order-refs.spec.ts
// Run: npx playwright test tests/parallel/par-order-refs.spec.ts --repeat-each=3 --workers=3
//
// Refund tests create an order with a reference and refund it. The backend (support/par-ledger.ts, a
// stand-in for a database with a unique index on `reference`) rejects a reference it has seen before,
// so two tests sharing "ORD-1001" fight over one order. Implement two fixtures:
//   - `namespace` (worker scope): unique to this worker process, set up once per worker. Another worker
//     must never get the same value - and neither may the same worker number in a later run.
//   - `orderRef` (test scope): a fresh reference for every test: ORD-<namespace>-<something that changes
//     for each test run in this worker>. It must stay unique across retries and --repeat-each.
// Hints: `testInfo.workerIndex` is unique per worker process within a run; module-level variables are
// per worker process, because every worker loads its own copy of this file.
import { test as base } from '@playwright/test';

export interface RefundFixtures {
  /** A reference no other test, worker, retry or run uses: ORD-<namespace>-<n>. */
  orderRef: string;
}

export interface RefundWorkerFixtures {
  /** Unique to this worker process. */
  namespace: string;
}

export const test = base.extend<RefundFixtures, RefundWorkerFixtures>({
  namespace: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use('w0');
    },
    { scope: 'worker' },
  ],
  orderRef: async ({ namespace }, use) => {
    await use('ORD-1001');
  },
});

export { expect } from '@playwright/test';
