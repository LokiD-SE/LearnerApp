// Exercise - reuse a saved login only while it is still good.
//
// Lesson: "Authentication, storage state and test isolation". Tests: tests/auth/auth-fresh-state.spec.ts
// Run: npx playwright test tests/auth/auth-fresh-state.spec.ts
//
// A state file on disk is a claim ("this account was logged in once"), not a fact. It can be missing,
// unreadable, past its own cookie expiry, or still unexpired on disk while the server has already ended
// the session. Implement `ensureFreshState`: reuse the file only if all of these hold, otherwise log in
// again (POST /api/login with JSON { username, password }), overwrite the file and report 'refreshed'.
//   1. the file exists and is valid JSON with a `cookies` array;
//   2. it has an `sp_session` cookie whose `expires` is -1 (a session cookie) or still in the future
//      (`expires` is in seconds since the epoch);
//   3. the server accepts it: GET /api/me with the saved state answers 200.
// When the login itself fails, throw `login failed for <username>: HTTP <status>`.
export interface Account {
  username: string;
  password: string;
}

export type StateOutcome = 'reused' | 'refreshed';

export async function ensureFreshState(
  baseURL: string,
  account: Account,
  statePath: string,
): Promise<StateOutcome> {
  throw new Error('TODO: check the file, its cookie expiry and the server; otherwise log in and save again');
}
