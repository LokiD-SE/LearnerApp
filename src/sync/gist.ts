/**
 * A minimal GitHub Gist client for sync: find or create the learner's sync gist, read one file, write one file.
 * Free (GitHub gists cost nothing), and the REST API allows cross-origin calls, so a static page can use it.
 * The token is a fine-grained personal access token with only the account permission "Gists: read and write".
 * Everything written is an encrypted envelope (see envelope.ts), so the gist's visibility does not matter:
 * a "secret" gist is unlisted, not private, which is why nothing readable is ever put in it.
 *
 * Docs: https://docs.github.com/en/rest/gists/gists
 */

export const API_URL = 'https://api.github.com';
export const GIST_DESCRIPTION = 'LearnerApp sync (encrypted progress - safe to leave alone)';
const MAX_LIST_PAGES = 5;

export type SyncErrorCode =
  | 'auth'
  | 'forbidden'
  | 'not-found'
  | 'rate-limit'
  | 'network'
  | 'server'
  | 'too-large'
  | 'bad-passphrase'
  | 'corrupt'
  | 'unsupported';

export class SyncError extends Error {
  readonly code: SyncErrorCode;
  constructor(code: SyncErrorCode, message: string) {
    super(message);
    this.name = 'SyncError';
    this.code = code;
  }
}

export interface GistClient {
  token: string;
  fetchImpl: typeof fetch;
  baseUrl?: string;
}

interface GistFile {
  filename: string;
  truncated?: boolean;
  content?: string;
  raw_url?: string;
}
interface Gist {
  id: string;
  description?: string | null;
  files?: Record<string, GistFile | null>;
}

const urlOf = (client: GistClient, path: string) => `${client.baseUrl ?? API_URL}${path}`;

async function call(client: GistClient, path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await client.fetchImpl(urlOf(client, path), {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${client.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new SyncError('network', 'Could not reach GitHub. Check your connection and try again.');
  }
  if (response.ok) return response;
  if (response.status === 401) {
    throw new SyncError('auth', 'GitHub did not accept the token. It may be wrong, revoked or expired.');
  }
  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    if (response.status === 429 || remaining === '0') {
      throw new SyncError('rate-limit', 'GitHub is limiting requests for now. Try again in a few minutes.');
    }
    throw new SyncError(
      'forbidden',
      'The token is not allowed to use gists. It needs the "Gists: read and write" permission.',
    );
  }
  if (response.status === 404) throw new SyncError('not-found', 'The sync gist was not found.');
  if (response.status === 413 || response.status === 422) {
    throw new SyncError('too-large', 'GitHub refused the update (the synced file may be too large).');
  }
  throw new SyncError('server', `GitHub answered with an error (${response.status}). Try again later.`);
}

/** The learner's sync gist, found by its description among their most recent gists; undefined if none. */
export async function findSyncGist(client: GistClient): Promise<string | undefined> {
  for (let page = 1; page <= MAX_LIST_PAGES; page += 1) {
    const response = await call(client, `/gists?per_page=100&page=${page}`);
    const gists = (await response.json()) as Gist[];
    const found = gists.find((gist) => gist.description === GIST_DESCRIPTION);
    if (found) return found.id;
    if (gists.length < 100) return undefined;
  }
  return undefined;
}

/** Creates the sync gist (a secret one: unlisted; the content is encrypted anyway) with one file. */
export async function createSyncGist(client: GistClient, fileName: string, content: string): Promise<string> {
  const response = await call(client, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: { [fileName]: { content } },
    }),
  });
  return ((await response.json()) as Gist).id;
}

/** One file of the gist, or undefined if the gist has no such file. */
export async function readSyncFile(
  client: GistClient,
  gistId: string,
  fileName: string,
): Promise<string | undefined> {
  const response = await call(client, `/gists/${encodeURIComponent(gistId)}`);
  const gist = (await response.json()) as Gist;
  const file = gist.files?.[fileName];
  if (!file) return undefined;
  if (!file.truncated && typeof file.content === 'string') return file.content;
  // Files over about 1 MB come back truncated; the raw URL has the whole file.
  if (!file.raw_url) throw new SyncError('too-large', 'The synced file is too large to read back.');
  try {
    const raw = await client.fetchImpl(file.raw_url);
    if (!raw.ok) throw new Error(String(raw.status));
    return await raw.text();
  } catch {
    throw new SyncError('too-large', 'The synced file is too large to read back.');
  }
}

/** Adds or replaces one file of the gist; other files (other profiles) are left alone. */
export async function writeSyncFile(
  client: GistClient,
  gistId: string,
  fileName: string,
  content: string,
): Promise<void> {
  await call(client, `/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: { [fileName]: { content } } }),
  });
}
