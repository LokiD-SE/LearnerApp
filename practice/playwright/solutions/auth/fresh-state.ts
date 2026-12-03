// Reference solution - three cheap checks before trusting a saved login, from the cheapest (is there a
// file?) to the one only the server can answer (does it still accept this cookie?). Any failure falls
// through to a fresh login. The server check matters: a cookie can be unexpired on disk and dead on
// the server (logged out elsewhere, session store cleared, password rotated).
import { request } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Account {
  username: string;
  password: string;
}

export type StateOutcome = 'reused' | 'refreshed';

interface SavedCookie {
  name: string;
  expires: number;
}

function sessionCookieStillValid(statePath: string): boolean {
  if (!existsSync(statePath)) return false;
  try {
    const state = JSON.parse(readFileSync(statePath, 'utf8')) as { cookies?: SavedCookie[] };
    const cookie = state.cookies?.find((c) => c.name === 'sp_session');
    return cookie !== undefined && (cookie.expires === -1 || cookie.expires > Date.now() / 1000);
  } catch {
    return false;
  }
}

async function serverAccepts(baseURL: string, statePath: string): Promise<boolean> {
  const context = await request.newContext({ baseURL, storageState: statePath });
  try {
    return (await context.get('/api/me')).status() === 200;
  } finally {
    await context.dispose();
  }
}

export async function ensureFreshState(
  baseURL: string,
  account: Account,
  statePath: string,
): Promise<StateOutcome> {
  if (sessionCookieStillValid(statePath) && (await serverAccepts(baseURL, statePath))) return 'reused';

  const context = await request.newContext({ baseURL });
  try {
    const response = await context.post('/api/login', { data: account });
    if (!response.ok()) throw new Error(`login failed for ${account.username}: HTTP ${response.status()}`);
    mkdirSync(dirname(statePath), { recursive: true });
    await context.storageState({ path: statePath });
    return 'refreshed';
  } finally {
    await context.dispose();
  }
}
