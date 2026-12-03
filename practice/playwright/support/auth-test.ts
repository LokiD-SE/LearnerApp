// Shared by the authentication exercises' specs: `test` with a worker-scoped `authServer` fixture that
// starts the fixture server (support/auth-server.mjs) on a free local port, once per worker, so
// parallel workers never share server state.
import { test as base } from '@playwright/test';
import { startAuthServer, type AuthServer } from './auth-server.mjs';

export const test = base.extend<object, { authServer: AuthServer }>({
  // page, request and context fixtures aim at this worker's fixture server
  baseURL: async ({ authServer }, use) => use(authServer.url),
  authServer: [
    // Playwright needs a destructuring pattern here, even an empty one
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const server = await startAuthServer();
      await use(server);
      await server.close();
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
export { ACCOUNTS } from './auth-server.mjs';
