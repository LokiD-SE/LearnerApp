// Reference solution - log in once, save the state, and let every later context start signed in.
// The API login is the fast path (no browser); the UI login is for the one test that must exercise the
// real form. Both end in storageState({ path }), and both check the login worked before saving, so a
// wrong password fails here with a clear message instead of as 40 "redirected to login" failures later.
import { expect, request, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Account {
  username: string;
  password: string;
}

/** Logs in through POST /api/login and saves the resulting cookies to `statePath`. */
export async function loginViaApi(baseURL: string, account: Account, statePath: string): Promise<void> {
  // a new, isolated APIRequestContext: it must not start from some other state
  const context = await request.newContext({ baseURL });
  try {
    const response = await context.post('/api/login', { data: account });
    if (!response.ok()) {
      throw new Error(`login failed for ${account.username}: HTTP ${response.status()}`);
    }
    mkdirSync(dirname(statePath), { recursive: true });
    await context.storageState({ path: statePath });
  } finally {
    await context.dispose();
  }
}

/** Logs in through the real form on `page` and saves the context's state to `statePath`. */
export async function loginViaUi(page: Page, account: Account, statePath: string): Promise<void> {
  await page.goto('/login.html');
  await page.getByLabel('Username').fill(account.username);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // wait for the signed-in page, not only the URL: the cookie is set by then, and so is localStorage
  await expect(page.getByTestId('who')).toContainText(account.username);
  mkdirSync(dirname(statePath), { recursive: true });
  await page.context().storageState({ path: statePath });
}
