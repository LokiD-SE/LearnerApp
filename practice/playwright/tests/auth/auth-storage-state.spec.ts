// Not an exercise: facts about storage state and isolation that the lesson relies on, each checked
// against the fixture server in support/auth-server.mjs. These pass with or without your exercise code.
import { readFileSync } from 'node:fs';
import { request } from '@playwright/test';
import { ACCOUNTS, expect, test } from '../../support/auth-test';

const login = (name: string) => ({ username: name, password: ACCOUNTS[name]!.password });

test.describe('storage state and isolation', () => {
  test.beforeEach(({ authServer }) => authServer.reset());

  test('the logged-out path: an empty storage state gets the sign-in page', async ({
    browser,
    authServer,
  }) => {
    const context = await browser.newContext({
      baseURL: authServer.url,
      storageState: { cookies: [], origins: [] },
    });
    const page = await context.newPage();
    await page.goto('/account.html');
    await expect(page).toHaveURL(/\/login\.html$/);
    await expect(page.getByRole('heading', { name: 'Sign in to the SandPay portal' })).toBeVisible();
    await context.close();
  });

  test.describe('test.use() on a group', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('a group reset with test.use() has no cookie, so it gets the sign-in page', async ({ page }) => {
      await page.goto('/account.html');
      await expect(page).toHaveURL(/\/login\.html$/);
    });
  });

  test('two contexts from one state file share the SERVER session, not the browser state', async ({
    browser,
    authServer,
  }, testInfo) => {
    const file = testInfo.outputPath('lena.json');
    const api = await request.newContext({ baseURL: authServer.url });
    await api.post('/api/login', { data: login('lena') });
    await api.storageState({ path: file });
    await api.dispose();

    const a = await browser.newContext({ baseURL: authServer.url, storageState: file });
    const b = await browser.newContext({ baseURL: authServer.url, storageState: file });
    const pageA = await a.newPage();
    const pageB = await b.newPage();
    await pageA.goto('/account.html');
    await pageB.goto('/account.html');

    // browser side: separate. A's local data is invisible to B...
    await pageA.evaluate(() => localStorage.setItem('draft', 'only in A'));
    expect(await pageB.evaluate(() => localStorage.getItem('draft'))).toBeNull();
    // ...but both hold the SAME session id, and the server has one session for it
    const idA = (await a.cookies()).find((c) => c.name === 'sp_session')?.value;
    const idB = (await b.cookies()).find((c) => c.name === 'sp_session')?.value;
    expect(idA).toBe(idB);
    expect(authServer.stats()).toMatchObject({ logins: 1, activeSessions: 1 });

    // so when A signs out, the server forgets the session and B is signed out as well
    await pageA.getByTestId('logout').click();
    await expect(pageA).toHaveURL(/\/login\.html$/);
    await pageB.goto('/account.html');
    await expect(pageB).toHaveURL(/\/login\.html$/);
    await a.close();
    await b.close();
  });

  test('two tests sharing one merchant account and one order: exactly one refund wins', async ({
    authServer,
    browser,
  }, testInfo) => {
    const file = testInfo.outputPath('lena.json');
    const api = await request.newContext({ baseURL: authServer.url });
    await api.post('/api/login', { data: login('lena') });
    await api.storageState({ path: file });
    await api.dispose();

    const refundInNewContext = async () => {
      const context = await browser.newContext({ baseURL: authServer.url, storageState: file });
      const response = await context.request.post('/api/orders/H-1001/refund', {
        data: { amountMinor: 4500 },
      });
      await context.close();
      return response.status();
    };
    const statuses = await Promise.all([refundInNewContext(), refundInNewContext()]);
    expect(statuses.sort()).toEqual([200, 409]); // which one wins is a race; that exactly one does is not
    expect(authServer.stats().refunds).toBe(1);
  });

  test('one account per worker: each refunds its own order, both succeed', async ({
    browser,
    authServer,
  }, testInfo) => {
    const statuses = await Promise.all(
      [
        ['lena', 'H-1001', 4500],
        ['ravi', 'D-2001', 2000],
      ].map(async ([name, order, amountMinor]) => {
        const file = testInfo.outputPath(`${name}.json`);
        const api = await request.newContext({ baseURL: authServer.url });
        await api.post('/api/login', { data: login(String(name)) });
        await api.storageState({ path: file });
        await api.dispose();
        const context = await browser.newContext({ baseURL: authServer.url, storageState: file });
        const response = await context.request.post(`/api/orders/${order}/refund`, { data: { amountMinor } });
        await context.close();
        return response.status();
      }),
    );
    expect(statuses).toEqual([200, 200]);
  });

  test('sessionStorage is not in the saved state; an init script puts it back', async ({
    browser,
    authServer,
  }, testInfo) => {
    const file = testInfo.outputPath('mira.json');
    const first = await browser.newContext({ baseURL: authServer.url });
    const page = await first.newPage();
    await page.goto('/login.html');
    await page.getByLabel('Username').fill('mira');
    await page.getByLabel('Password').fill(ACCOUNTS.mira!.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByTestId('tab-token')).toHaveText(/^tab-/);
    const sessionStorageJson = await page.evaluate(() => JSON.stringify(sessionStorage));
    await first.storageState({ path: file });
    await first.close();
    expect(readFileSync(file, 'utf8')).not.toContain('sandpay.tab');

    // a new context from the file: signed in, but the tab token is gone
    const second = await browser.newContext({ baseURL: authServer.url, storageState: file });
    const plain = await second.newPage();
    await plain.goto('/account.html');
    await expect(plain.getByTestId('tab-token')).toHaveText('missing');
    await second.close();

    // the workaround from the docs: replay sessionStorage with an init script, for this origin only
    const third = await browser.newContext({ baseURL: authServer.url, storageState: file });
    await third.addInitScript(
      ([origin, entries]) => {
        if (window.location.origin === origin) {
          for (const [key, value] of Object.entries(JSON.parse(entries) as Record<string, string>)) {
            window.sessionStorage.setItem(key, value);
          }
        }
      },
      [authServer.url, sessionStorageJson] as const,
    );
    const restored = await third.newPage();
    await restored.goto('/account.html');
    await expect(restored.getByTestId('tab-token')).toHaveText(/^tab-/);
    await third.close();
  });

  test('IndexedDB is in the saved state only when asked for', async ({ browser, authServer }, testInfo) => {
    const context = await browser.newContext({ baseURL: authServer.url });
    const page = await context.newPage();
    await page.goto('/login.html');
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('sandpay-session', 1);
          open.onupgradeneeded = () => open.result.createObjectStore('tokens');
          open.onsuccess = () => {
            const tx = open.result.transaction('tokens', 'readwrite');
            tx.objectStore('tokens').put('demo-token-value', 'refresh');
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    const plain = testInfo.outputPath('plain.json');
    const withIdb = testInfo.outputPath('with-indexeddb.json');
    await context.storageState({ path: plain });
    await context.storageState({ path: withIdb, indexedDB: true });
    await context.close();
    expect(readFileSync(plain, 'utf8')).not.toContain('sandpay-session');
    expect(readFileSync(withIdb, 'utf8')).toContain('sandpay-session');
  });
});

// behaviour observed on Playwright 1.64.0 (not something the auth guide spells out): the `request`
// fixture starts from the same storageState option as `page` does
test.describe('a project-level storageState', () => {
  const signedIn = test.extend({
    storageState: async ({ authServer }, use, testInfo) => {
      const file = testInfo.outputPath('lena.json');
      const api = await request.newContext({ baseURL: authServer.url });
      await api.post('/api/login', { data: login('lena') });
      await api.storageState({ path: file });
      await api.dispose();
      await use(file);
    },
  });

  signedIn('reaches the page and the request fixture alike', async ({ page, request: api }) => {
    await page.goto('/account.html');
    await expect(page.getByTestId('who')).toHaveText('lena (merchant-admin)');
    expect((await api.get('/api/me')).status()).toBe(200);
  });
});
