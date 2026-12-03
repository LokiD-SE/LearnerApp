// A stand-in for a shared test database with a UNIQUE index on the order reference.
//
// Used by the exercise tests/parallel/par-order-refs.spec.ts - not an exercise. Every worker process
// of every run on this machine shares one folder, so a reference that is placed twice (by two tests,
// two workers, a retry, a repeat, or the previous run) is reported as a duplicate. Entries expire
// after 30 seconds so the folder cleans itself, like a test database that is reset between runs.
import { closeSync, mkdirSync, openSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folder = join(tmpdir(), 'learnerapp-par-ledger');
const lifetimeMs = 30_000;

function reapExpired(): void {
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(folder)) {
    try {
      if (Date.now() - statSync(join(folder, name)).mtimeMs > lifetimeMs) unlinkSync(join(folder, name));
    } catch {
      /* another worker removed it first */
    }
  }
}

function safeName(value: string): string {
  if (!/^[A-Za-z0-9-]{1,100}$/.test(value)) throw new Error(`not a valid ledger key: ${value}`);
  return value;
}

/** Creates `file` only if it does not exist yet - one atomic step, like an INSERT with a unique key. */
function createOnce(file: string): boolean {
  try {
    closeSync(openSync(join(folder, file), 'wx'));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

/** "Places an order": `created`, or `duplicate` when the reference was already used. */
export function placeOrder(reference: string): 'created' | 'duplicate' {
  reapExpired();
  return createOnce(`order-${safeName(reference)}`) ? 'created' : 'duplicate';
}

/**
 * A worker announces the namespace it uses for its test data. `conflict` means a different worker
 * process has announced the same namespace - two workers would be writing into the same data.
 */
export function claimNamespace(namespace: string, pid: number): 'ok' | 'conflict' {
  reapExpired();
  const prefix = `ns-${safeName(namespace)}-`;
  createOnce(`${prefix}${pid}`);
  return readdirSync(folder).every((name) => !name.startsWith(prefix) || name === `${prefix}${pid}`)
    ? 'ok'
    : 'conflict';
}
