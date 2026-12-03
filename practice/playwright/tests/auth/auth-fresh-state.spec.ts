import { readFileSync, writeFileSync } from 'node:fs';
import { request } from '@playwright/test';
import { ACCOUNTS, expect, test } from '../../support/auth-test';
import { ensureFreshState } from '../../exercises/auth/fresh-state';

const lena = { username: 'lena', password: ACCOUNTS.lena!.password };

test.describe('reuse a saved login only while it is good', { tag: '@exercise' }, () => {
  test.beforeEach(({ authServer }) => authServer.reset());

  test('no file: log in and save; second call: reuse without logging in again', async ({
    authServer,
  }, testInfo) => {
    const file = testInfo.outputPath('lena.json');
    expect(await ensureFreshState(authServer.url, lena, file)).toBe('refreshed');
    expect(await ensureFreshState(authServer.url, lena, file)).toBe('reused');
    expect(authServer.stats().logins).toBe(1);
  });

  test('a session the server has ended is refreshed, although the file looks fine', async ({
    authServer,
  }, testInfo) => {
    const file = testInfo.outputPath('lena.json');
    await ensureFreshState(authServer.url, lena, file);
    const control = await request.newContext({ baseURL: authServer.url });
    await control.post('/__test/expire', { data: { username: 'lena' } });
    await control.dispose();

    expect(await ensureFreshState(authServer.url, lena, file)).toBe('refreshed');
    expect(authServer.stats().logins).toBe(2);
    const check = await request.newContext({ baseURL: authServer.url, storageState: file });
    expect((await check.get('/api/me')).status()).toBe(200);
    await check.dispose();
  });

  test('a cookie past its own expiry is refreshed even if the server would accept it', async ({
    authServer,
  }, testInfo) => {
    const file = testInfo.outputPath('lena.json');
    await ensureFreshState(authServer.url, lena, file);
    const state = JSON.parse(readFileSync(file, 'utf8')) as { cookies: { expires: number }[] };
    state.cookies[0]!.expires = 1; // 1 January 1970, plus one second
    writeFileSync(file, JSON.stringify(state));

    expect(await ensureFreshState(authServer.url, lena, file)).toBe('refreshed');
    expect(authServer.stats().logins).toBe(2);
  });

  test('an unreadable file is replaced, not trusted', async ({ authServer }, testInfo) => {
    const file = testInfo.outputPath('lena.json');
    writeFileSync(file, '{ this is not json');
    expect(await ensureFreshState(authServer.url, lena, file)).toBe('refreshed');
    expect(await ensureFreshState(authServer.url, lena, file)).toBe('reused');
  });

  test('a rejected login is an error naming the account and status', async ({ authServer }, testInfo) => {
    await expect(
      ensureFreshState(
        authServer.url,
        { username: 'lena', password: 'wrong' },
        testInfo.outputPath('x.json'),
      ),
    ).rejects.toThrow('login failed for lena: HTTP 401');
  });
});
