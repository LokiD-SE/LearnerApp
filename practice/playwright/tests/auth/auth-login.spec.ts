import { existsSync, readFileSync } from 'node:fs';
import { ACCOUNTS, expect, test } from '../../support/auth-test';
import { loginViaApi, loginViaUi } from '../../exercises/auth/auth-login';

interface SavedState {
  cookies: { name: string; httpOnly: boolean }[];
  origins: { origin: string; localStorage: { name: string }[] }[];
}
const readState = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as SavedState;
const lena = { username: ACCOUNTS.lena!.name, password: ACCOUNTS.lena!.password };

test.describe('log in once and save the state', { tag: '@exercise' }, () => {
  // the server is shared by the tests of one worker: count from zero
  test.beforeEach(({ authServer }) => authServer.reset());

  test('an API login saves the session cookie, and a new context starts signed in', async ({
    authServer,
    browser,
  }, testInfo) => {
    const file = testInfo.outputPath('state', 'lena.json');
    await loginViaApi(authServer.url, lena, file);

    const saved = readState(file);
    expect(saved.cookies.map((c) => c.name)).toEqual(['sp_session']);
    expect(saved.cookies[0]?.httpOnly).toBe(true);

    const context = await browser.newContext({ baseURL: authServer.url, storageState: file });
    const page = await context.newPage();
    await page.goto('/account.html');
    await expect(page.getByTestId('who')).toHaveText('lena (merchant-admin)');
    await context.close();
  });

  test('a wrong password fails with the status, and no state file is trusted', async ({
    authServer,
  }, testInfo) => {
    const file = testInfo.outputPath('state', 'nobody.json');
    await expect(loginViaApi(authServer.url, { username: 'lena', password: 'nope' }, file)).rejects.toThrow(
      'login failed for lena: HTTP 401',
    );
    expect(authServer.stats().logins).toBe(0);
    expect(existsSync(file)).toBe(false);
  });

  test('a UI login saves the cookie and localStorage, but not sessionStorage', async ({
    authServer,
    browser,
  }, testInfo) => {
    const file = testInfo.outputPath('state', 'mira.json');
    const context = await browser.newContext({ baseURL: authServer.url });
    const page = await context.newPage();
    await loginViaUi(page, { username: 'mira', password: ACCOUNTS.mira!.password }, file);
    // the page itself used sessionStorage: it is there in this tab...
    await expect(page.getByTestId('tab-token')).toHaveText(/^tab-/);
    await context.close();

    const saved = readState(file);
    expect(saved.cookies.map((c) => c.name)).toEqual(['sp_session']);
    expect(saved.origins).toHaveLength(1);
    expect(saved.origins[0]?.localStorage.map((item) => item.name)).toEqual(['sandpay.prefs']);
    expect(JSON.stringify(saved)).not.toContain('sandpay.tab');
  });

  test('the saved UI state signs a new context in, with a fresh tab', async ({
    authServer,
    browser,
  }, testInfo) => {
    const file = testInfo.outputPath('state', 'mira-ui.json');
    const first = await browser.newContext({ baseURL: authServer.url });
    await loginViaUi(await first.newPage(), { username: 'mira', password: ACCOUNTS.mira!.password }, file);
    await first.close();

    const second = await browser.newContext({ baseURL: authServer.url, storageState: file });
    const page = await second.newPage();
    await page.goto('/account.html');
    await expect(page.getByTestId('who')).toHaveText('mira (customer)');
    await expect(page.getByTestId('prefs')).toHaveText('compact');
    await expect(page.getByTestId('tab-token')).toHaveText('missing');
    await second.close();
  });
});
