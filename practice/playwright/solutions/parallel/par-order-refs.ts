// Reference solution - a worker-scoped namespace plus a per-test sequence number.
//
// The namespace is set up once per worker process: the worker's index (unique within a run, and a
// restarted worker gets a new one) plus a short random run tag, so the same index in a later run still
// differs. The reference adds a counter that lives in this module - one copy per worker process - and
// grows with every test the worker starts, so retries and repeats get new references too.
import { randomBytes } from 'node:crypto';
import { test as base } from '@playwright/test';

export interface RefundFixtures {
  /** A reference no other test, worker, retry or run uses: ORD-<namespace>-<n>. */
  orderRef: string;
}

export interface RefundWorkerFixtures {
  /** Unique to this worker process. */
  namespace: string;
}

let sequence = 0;

export const test = base.extend<RefundFixtures, RefundWorkerFixtures>({
  namespace: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, workerInfo) => {
      await use(`w${workerInfo.workerIndex}-${randomBytes(3).toString('hex')}`);
    },
    { scope: 'worker' },
  ],
  orderRef: async ({ namespace }, use) => {
    sequence += 1;
    await use(`ORD-${namespace}-${sequence}`);
  },
});

export { expect } from '@playwright/test';
