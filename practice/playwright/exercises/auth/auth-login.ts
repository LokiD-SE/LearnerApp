// Exercise - log in once and save the storage state.
//
// Lesson: "Authentication, storage state and test isolation". Tests: tests/auth/auth-login.spec.ts
// Run: npx playwright test tests/auth/auth-login.spec.ts
//
// The fixture server (support/auth-server.mjs) has a login form at /login.html and an API at
// POST /api/login. Implement both ways of logging in; each saves the signed-in state to `statePath` so
// that other browser contexts can start already signed in.
import type { Page } from '@playwright/test';

export interface Account {
  username: string;
  password: string;
}

/**
 * Logs in through POST /api/login (JSON body { username, password }) on `baseURL` and saves the cookies
 * to `statePath` (create the folder if needed). Throw `login failed for <username>: HTTP <status>` when
 * the server says no. Use a new APIRequestContext (`request.newContext({ baseURL })`) and dispose it.
 */
export async function loginViaApi(baseURL: string, account: Account, statePath: string): Promise<void> {
  throw new Error('TODO: log in with an APIRequestContext, then save its storageState to statePath');
}

/**
 * Logs in through the real form on `page` (labels "Username" and "Password", button "Sign in"), waits
 * until the account page shows who is signed in (data-testid="who"), then saves the page's context state
 * to `statePath` (create the folder if needed).
 */
export async function loginViaUi(page: Page, account: Account, statePath: string): Promise<void> {
  throw new Error('TODO: fill the form, wait for the signed-in page, then save the context state');
}
