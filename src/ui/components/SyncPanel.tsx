/**
 * Optional sync across devices through the learner's own GitHub account: free, no server of ours, and
 * everything stored is encrypted in the browser with a passphrase only the learner knows. Off by default;
 * nothing is sent anywhere until the learner connects a token and presses "Sync now".
 */
import { useState } from 'preact/hooks';
import { useProfiles } from '../../store/ProfilesContext';
import { useProgress } from '../../store/ProgressContext';
import { browserStore } from '../../store/storage';
import {
  clearSyncConfig,
  loadSyncConfig,
  saveSyncConfig,
  syncProgress,
  type SyncConfig,
} from '../../sync/engine';
import { MIN_PASSPHRASE_LENGTH } from '../../sync/envelope';
import { SyncError } from '../../sync/gist';
import { mergeProgress } from '../../sync/merge';
import { formatDate } from './Badges';

type Message = { kind: 'ok' | 'error'; text: string };

const TOKEN_PAGE = 'https://github.com/settings/personal-access-tokens/new';

export function SyncPanel() {
  const { state, update, now } = useProgress();
  const profiles = useProfiles().state;
  const profileId = profiles.activeUserId ?? 'default';
  const [store] = useState(() => browserStore());
  const [config, setConfig] = useState<SyncConfig | undefined>(() => loadSyncConfig(store));
  const [token, setToken] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | undefined>();

  const connected = Boolean(config);

  const sync = async () => {
    const useToken = (config?.token ?? token).trim();
    if (!useToken) return setMessage({ kind: 'error', text: 'Paste your GitHub token first.' });
    if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
      return setMessage({
        kind: 'error',
        text: `The sync passphrase needs at least ${MIN_PASSPHRASE_LENGTH} characters.`,
      });
    }
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await syncProgress({
        token: useToken,
        gistId: config?.gistId,
        profileId,
        passphrase,
        local: state,
        fetchImpl: (input, init) => globalThis.fetch(input, init),
        now: now(),
      });
      // Merge into the progress as it is now: the learner may have answered something while this ran.
      if (result.pulled) update((current) => mergeProgress(current, result.merged));
      const next: SyncConfig = { token: useToken, gistId: result.gistId, lastSyncedAt: result.syncedAt };
      if (!saveSyncConfig(store, next)) {
        setMessage({ kind: 'error', text: 'Synced, but this browser could not remember the connection.' });
      } else {
        setMessage({
          kind: 'ok',
          text: result.created
            ? 'Connected. Your encrypted progress is saved to a new gist in your GitHub account.'
            : result.pulled && result.pushed
              ? 'Synced: combined this device with your other devices.'
              : result.pulled
                ? 'Synced: brought in progress from your other devices.'
                : result.pushed
                  ? 'Synced: saved this device’s progress.'
                  : 'Already up to date.',
        });
      }
      setConfig(next);
      setToken('');
      setPassphrase('');
    } catch (error) {
      setMessage({
        kind: 'error',
        text:
          error instanceof SyncError
            ? error.message
            : 'Sync failed for an unexpected reason. Your progress on this device is unchanged.',
      });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = () => {
    clearSyncConfig(store);
    setConfig(undefined);
    setMessage({
      kind: 'ok',
      text: 'This device is disconnected. Your synced copy stays in your gist; revoke the token on GitHub if you will not use it again.',
    });
  };

  return (
    <section aria-labelledby="sync-title" class="sync-panel">
      <h2 id="sync-title">Sync across devices (optional)</h2>
      <p class="muted">
        Keep progress in step between your laptop and phone using your own GitHub account. It is free, there
        is no LearnerApp server, and your progress is encrypted in this browser with a passphrase that only
        you know before anything is sent. Nothing is sent unless you press <strong>Sync now</strong>.
      </p>

      <details>
        <summary>How to set it up</summary>
        <ol>
          <li>
            Create a <em>fine-grained personal access token</em> at{' '}
            <a href={TOKEN_PAGE} target="_blank" rel="noopener noreferrer">
              github.com/settings/personal-access-tokens/new
            </a>
            . Under <strong>Account permissions</strong> set <strong>Gists</strong> to{' '}
            <strong>Read and write</strong>, grant nothing else, and choose an expiry date.
          </li>
          <li>
            Paste the token below and choose a sync passphrase ({MIN_PASSPHRASE_LENGTH}+ characters). Write
            the passphrase down: it cannot be recovered, and without it the synced copy cannot be read.
          </li>
          <li>
            Press <strong>Sync now</strong>. On your other device, open this page with the same profile and
            enter a token and the <em>same</em> passphrase.
          </li>
        </ol>
        <p class="small muted">
          The synced copy is a secret gist in your account holding one encrypted file per profile
          (AES-256-GCM, key from PBKDF2). A secret gist is unlisted, not private, which is why only ciphertext
          goes in it. The token is kept in this browser only; anyone who can use this browser profile can use
          it, so keep it to the Gists permission and revoke it on GitHub if a device is lost. Something you
          delete on one device (such as marking a lesson unread) can come back after a sync; evidence is never
          lost.
        </p>
      </details>

      {connected ? (
        <p>
          Connected on this device
          {config?.lastSyncedAt ? ` · last synced ${formatDate(config.lastSyncedAt)}` : ' · not synced yet'}.
        </p>
      ) : (
        <p>
          <label>
            GitHub token{' '}
            <input
              type="password"
              value={token}
              autocomplete="off"
              spellcheck={false}
              onInput={(event) => setToken((event.currentTarget as HTMLInputElement).value)}
            />
          </label>
        </p>
      )}
      <p>
        <label>
          Sync passphrase{' '}
          <input
            type="password"
            value={passphrase}
            autocomplete="off"
            spellcheck={false}
            onInput={(event) => setPassphrase((event.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </p>

      <div class="row">
        <button type="button" class="button secondary" disabled={busy} onClick={() => void sync()}>
          {busy ? 'Syncing…' : 'Sync now'}
        </button>
        {connected && (
          <button type="button" class="button ghost" disabled={busy} onClick={disconnect}>
            Disconnect this device
          </button>
        )}
      </div>
      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          class={message.kind === 'error' ? 'error' : undefined}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
