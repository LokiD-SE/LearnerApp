// Exercise - one signed-in page per role, logged in once per worker.
//
// Lesson: "Authentication, storage state and test isolation". Tests: tests/auth/auth-roles.spec.ts
// Run: npx playwright test tests/auth/auth-roles.spec.ts
//
// Tests that import `test` from this file can ask for `customerPage` (signed in as the customer mira) and
// `merchantPage` (signed in as the merchant-admin lena) - even both in one test. `roleServer` (a fixture
// server per worker) is given. You write:
//   - roleStates (worker scope): log in once per role for this worker and return the state file paths.
//     Save the files under `workerInfo.project.outputDir`, in `.auth/`, named with `workerInfo.workerIndex`
//     and the role, so workers never share a file and nothing lands in a tracked folder.
//   - customerPage and merchantPage (test scope): a NEW browser context whose storageState is the role's
//     file and whose baseURL is the worker's server, one page in it, handed to the test and closed after.
import { test as base, request, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { startAuthServer, type AuthServer } from '../../support/auth-server.mjs';
import { ACCOUNTS } from '../../support/auth-server.mjs';

export type Role = 'customer' | 'merchant-admin';

/** The demo account that plays each role. */
export const ROLE_ACCOUNTS: Record<Role, string> = { customer: 'mira', 'merchant-admin': 'lena' };

/** Given: logs `role` in through the API and saves its cookies to `file`. */
export async function saveRoleState(baseURL: string, role: Role, file: string): Promise<void> {
  const account = ACCOUNTS[ROLE_ACCOUNTS[role]]!;
  const context = await request.newContext({ baseURL });
  const response = await context.post('/api/login', {
    data: { username: account.name, password: account.password },
  });
  if (!response.ok()) throw new Error(`login failed for ${account.name}: HTTP ${response.status()}`);
  mkdirSync(dirname(file), { recursive: true });
  await context.storageState({ path: file });
  await context.dispose();
}

export interface RoleFixtures {
  customerPage: Page;
  merchantPage: Page;
}

export interface RoleWorkerFixtures {
  /** Given: this worker's own fixture server, used by the role fixtures only. */
  roleServer: AuthServer;
  /** State file per role, created once per worker. */
  roleStates: Record<Role, string>;
}

export const test = base.extend<RoleFixtures, RoleWorkerFixtures>({
  // given
  roleServer: [
    // Playwright needs a destructuring pattern here, even an empty one
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const server = await startAuthServer();
      await use(server);
      await server.close();
    },
    { scope: 'worker' },
  ],
  roleStates: [
    async ({ roleServer }, use, workerInfo) => {
      throw new Error(
        `TODO: save one state file per role under ${join(workerInfo.project.outputDir, '.auth')}`,
      );
    },
    { scope: 'worker' },
  ],
  customerPage: async ({ browser, roleServer, roleStates }, use) => {
    throw new Error(
      'TODO: a new context with the customer state, one page, await use(page), close the context',
    );
  },
  merchantPage: async ({ browser, roleServer, roleStates }, use) => {
    throw new Error('TODO: a new context with the merchant-admin state, one page, await use(page), close it');
  },
});

export { expect } from '@playwright/test';
