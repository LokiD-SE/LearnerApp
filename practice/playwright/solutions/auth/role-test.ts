// Reference solution - roleStates logs each role in ONCE per worker (worker scope), and the page
// fixtures only read the saved files: a new browser context per test, so tests stay isolated, but no
// new login per test. Two role pages in one test are two contexts with two different cookies.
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
      const folder = join(workerInfo.project.outputDir, '.auth');
      const file = (role: Role) => join(folder, `${workerInfo.workerIndex}-${role}.json`);
      const states: Record<Role, string> = {
        customer: file('customer'),
        'merchant-admin': file('merchant-admin'),
      };
      await saveRoleState(roleServer.url, 'customer', states.customer);
      await saveRoleState(roleServer.url, 'merchant-admin', states['merchant-admin']);
      await use(states);
    },
    { scope: 'worker' },
  ],
  customerPage: async ({ browser, roleServer, roleStates }, use) => {
    const context = await browser.newContext({ baseURL: roleServer.url, storageState: roleStates.customer });
    await use(await context.newPage());
    await context.close();
  },
  merchantPage: async ({ browser, roleServer, roleStates }, use) => {
    const context = await browser.newContext({
      baseURL: roleServer.url,
      storageState: roleStates['merchant-admin'],
    });
    await use(await context.newPage());
    await context.close();
  },
});

export { expect } from '@playwright/test';
