/**
 * Sync one profile's progress with the learner's own encrypted gist: pull the synced copy, merge it with this
 * device's progress, push the merged result if it differs, and hand the merged state back to the app.
 *
 * Safety rules:
 * - A synced copy that cannot be decrypted (wrong passphrase) or understood is never overwritten.
 * - Nothing readable leaves the device: the file is an AES-GCM envelope (envelope.ts).
 * - Two devices syncing at the same moment can overwrite each other's push, but each keeps its own copy, and
 *   the next sync from either merges and pushes again, so no evidence is lost for good.
 */
import { parseProgress, type KeyValueStore } from '../store/storage';
import type { ProgressState } from '../store/state';
import { EnvelopeError, decryptText, encryptText } from './envelope';
import {
  SyncError,
  createSyncGist,
  findSyncGist,
  readSyncFile,
  writeSyncFile,
  type GistClient,
} from './gist';
import { mergeProgress, sameProgress } from './merge';

export const SYNC_CONFIG_KEY = 'learnerapp.sync.v1';

/** What this device remembers about sync. The passphrase is never part of it. */
export interface SyncConfig {
  token: string;
  gistId?: string;
  lastSyncedAt?: string;
}

export function loadSyncConfig(store: KeyValueStore | undefined): SyncConfig | undefined {
  try {
    const raw = store?.getItem(SYNC_CONFIG_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<SyncConfig> | null;
    if (!parsed || typeof parsed.token !== 'string' || parsed.token === '') return undefined;
    return {
      token: parsed.token,
      ...(typeof parsed.gistId === 'string' ? { gistId: parsed.gistId } : {}),
      ...(typeof parsed.lastSyncedAt === 'string' ? { lastSyncedAt: parsed.lastSyncedAt } : {}),
    };
  } catch {
    return undefined;
  }
}

export function saveSyncConfig(store: KeyValueStore | undefined, config: SyncConfig): boolean {
  try {
    store?.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
    return Boolean(store);
  } catch {
    return false;
  }
}

export function clearSyncConfig(store: KeyValueStore | undefined): void {
  try {
    store?.removeItem?.(SYNC_CONFIG_KEY);
  } catch {
    // nothing to clear
  }
}

/** The gist file for one profile; profile ids are lower-case first names, but never trust a path piece. */
export const syncFileName = (profileId: string) =>
  `learnerapp-progress-${profileId.toLowerCase().replace(/[^a-z0-9-]/g, '-')}.json`;

export interface SyncRequest {
  token: string;
  gistId?: string | undefined;
  profileId: string;
  passphrase: string;
  local: ProgressState;
  fetchImpl: typeof fetch;
  now: Date;
  /** Tests lower the key-derivation cost; the app always uses the default. */
  iterations?: number;
}

export interface SyncResult {
  merged: ProgressState;
  gistId: string;
  /** the synced copy changed this device's progress */
  pulled: boolean;
  /** this device's progress changed the synced copy */
  pushed: boolean;
  /** a new sync gist was created */
  created: boolean;
  syncedAt: string;
}

async function readRemote(
  client: GistClient,
  gistId: string,
  fileName: string,
  passphrase: string,
): Promise<ProgressState | undefined> {
  const text = await readSyncFile(client, gistId, fileName);
  if (text === undefined) return undefined;
  let plain: string;
  try {
    plain = await decryptText(passphrase, text);
  } catch (error) {
    if (error instanceof EnvelopeError) throw new SyncError(error.code, error.message);
    throw error;
  }
  const parsed = parseProgress(plain);
  if (!parsed.ok) throw new SyncError('corrupt', `The synced copy could not be read: ${parsed.error}.`);
  return parsed.state;
}

export async function syncProgress(request: SyncRequest): Promise<SyncResult> {
  const client: GistClient = { token: request.token, fetchImpl: request.fetchImpl };
  const fileName = syncFileName(request.profileId);

  let gistId = request.gistId;
  let remote: ProgressState | undefined;
  if (gistId) {
    try {
      remote = await readRemote(client, gistId, fileName, request.passphrase);
    } catch (error) {
      // The remembered gist was deleted: look for another one, or start a new one below.
      if (error instanceof SyncError && error.code === 'not-found') gistId = undefined;
      else throw error;
    }
  }
  if (!gistId) {
    gistId = await findSyncGist(client);
    if (gistId) remote = await readRemote(client, gistId, fileName, request.passphrase);
  }

  const merged = remote ? mergeProgress(request.local, remote) : request.local;
  const encrypt = (state: ProgressState) =>
    encryptText(request.passphrase, JSON.stringify(state), request.iterations);

  let created = false;
  let pushed = false;
  if (!gistId) {
    gistId = await createSyncGist(client, fileName, await encrypt(merged));
    created = true;
    pushed = true;
  } else if (!remote || !sameProgress(merged, remote)) {
    await writeSyncFile(client, gistId, fileName, await encrypt(merged));
    pushed = true;
  }

  return {
    merged,
    gistId,
    pulled: remote !== undefined && !sameProgress(merged, request.local),
    pushed,
    created,
    syncedAt: request.now.toISOString(),
  };
}
