import { useEffect, useState } from 'preact/hooks';
import { useProfiles } from '../../store/ProfilesContext';
import { signIn } from '../../store/profiles';
import { PinGate } from '../components/PinGate';

/** Shown when nobody is signed in: pick a profile and enter its PIN, or add one. */
export function ProfilesPage() {
  const { state, update, store, warning, dismissWarning } = useProfiles();
  const [locked, setLocked] = useState<string | undefined>();
  const profiles = Object.entries(state.profiles);

  useEffect(() => {
    const heading = document.querySelector<HTMLElement>('main h1');
    heading?.focus({ preventScroll: true });
    document.title = 'Who is learning? - LearnerApp';
  }, []);

  return (
    <main id="main" tabIndex={-1} class="page narrow profiles-page">
      <p class="brand">
        <span class="brand-mark" aria-hidden="true">
          L
        </span>{' '}
        LearnerApp
      </p>
      {warning && (
        <div class="banner" role="alert">
          <p>{warning}</p>
          <button type="button" class="button ghost small" onClick={dismissWarning}>
            Dismiss
          </button>
        </div>
      )}
      <h1 tabIndex={-1}>Who is learning?</h1>
      <p class="lead">
        Pick your profile and enter its PIN. Each profile keeps its own progress on this device. Profiles are
        added by Loki.
      </p>

      <ul class="profile-list" aria-label="Profiles">
        {profiles.map(([id, profile]) => (
          <li key={id}>
            <button
              type="button"
              class="profile-button"
              onClick={() => setLocked(id)}
              aria-pressed={locked === id}
            >
              <span class="profile-avatar" aria-hidden="true">
                {profile.firstName.charAt(0)}
              </span>
              <span class="profile-name">{profile.firstName}</span>
              <span class="small muted">
                {profile.completedLessons.length} lessons · {profile.progressPercentage}%
              </span>
            </button>
          </li>
        ))}
      </ul>

      {locked && state.profiles[locked] && (
        <PinGate
          key={locked}
          id={locked}
          firstName={state.profiles[locked].firstName}
          store={store}
          onUnlock={() => update((current) => signIn(current, locked))}
          onCancel={() => setLocked(undefined)}
        />
      )}
    </main>
  );
}
