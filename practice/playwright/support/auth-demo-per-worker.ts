// The docs' "one account per parallel worker" pattern, with the fixture server's three merchants.
import { test as base } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ACCOUNTS } from './auth-server.mjs';

const MERCHANTS = ['lena', 'ravi', 'sofia'];
export * from '@playwright/test';

export const test = base.extend<{ account: string }, { workerStorageState: string }>({
  // every test in this worker uses this worker's file
  storageState: ({ workerStorageState }, use) => use(workerStorageState),
  // eslint-disable-next-line no-empty-pattern
  account: ({}, use) => use(MERCHANTS[test.info().parallelIndex % MERCHANTS.length]!),
  workerStorageState: [
    async ({ playwright }, use, workerInfo) => {
      // parallelIndex is unique among the workers running at the same time
      const id = workerInfo.parallelIndex;
      const file = resolve(workerInfo.project.outputDir, `.auth/${id}.json`);
      if (!existsSync(file)) {
        const name = MERCHANTS[id % MERCHANTS.length]!;
        mkdirSync(dirname(file), { recursive: true });
        const baseURL = workerInfo.project.use.baseURL;
        const context = await playwright.request.newContext({ baseURL, storageState: undefined });
        await context.post('/api/login', { data: { username: name, password: ACCOUNTS[name]!.password } });
        await context.storageState({ path: file });
        await context.dispose();
      }
      await use(file);
    },
    { scope: 'worker' },
  ],
});
