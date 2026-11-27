import { useState } from 'preact/hooks';
import { resetPinToDefault, DEFAULT_PIN_VALUE } from '../../security/pin';
import type { ContentIndex } from '../../content/validate';
import { useProfiles } from '../../store/ProfilesContext';
import {
  MAX_NAME_LENGTH,
  OWNER_ID,
  addProfileAs,
  progressKey,
  removeProfile,
  setAccess,
  validateFirstName,
} from '../../store/profiles';

/** Owner-only: add and remove profiles, reset PINs and choose which courses each profile may open. */
export function ManagePage({ index }: { index: ContentIndex }) {
  const { state, update, store } = useProfiles();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [note, setNote] = useState<string | undefined>();
  const [confirmRemove, setConfirmRemove] = useState<string | undefined>();
  const others = Object.entries(state.profiles).filter(([id]) => id !== OWNER_ID);
  const subjects = [...index.subjects.values()];

  const onAdd = (event: Event) => {
    event.preventDefault();
    const result = validateFirstName(name, state);
    if (!result.ok) return setError(result.error);
    update((s) => addProfileAs(s, OWNER_ID, result.firstName));
    setNote(
      `${result.firstName} was added with PIN ${DEFAULT_PIN_VALUE} and no courses. Choose courses below.`,
    );
    setName('');
    setError(undefined);
  };

  const toggle = (id: string, subject: string, on: boolean) =>
    update((s) => {
      const current = new Set(s.access[id] ?? []);
      if (on) current.add(subject);
      else current.delete(subject);
      return setAccess(s, OWNER_ID, id, [...current]);
    });

  const reset = async (id: string, firstName: string) => {
    const ok = await resetPinToDefault(store, id);
    setNote(
      ok
        ? `${firstName}'s PIN was reset to ${DEFAULT_PIN_VALUE}.`
        : `${firstName}'s PIN could not be saved in this browser.`,
    );
  };

  const remove = (id: string, firstName: string) => {
    update((s) => removeProfile(s, OWNER_ID, id));
    try {
      store?.removeItem?.(progressKey(id));
      const pins = JSON.parse(store?.getItem('learnerapp.pins.v1') ?? '{}') as Record<string, unknown>;
      delete pins[id];
      store?.setItem('learnerapp.pins.v1', JSON.stringify(pins));
    } catch {
      // The profile is gone from the list; leftover data is harmless and unreachable.
    }
    setConfirmRemove(undefined);
    setNote(`${firstName} was removed, with their progress and PIN.`);
  };

  return (
    <section class="page narrow">
      <h1 tabIndex={-1}>Manage profiles</h1>
      <p class="lead">
        Only you (Loki) see this page. Other profiles can open only the courses you tick, and anything else is
        blocked even if they type its address.
      </p>
      {note && (
        <p class="small" role="status">
          {note}
        </p>
      )}

      <form class="card add-profile" onSubmit={onAdd} noValidate>
        <h2>Add a profile</h2>
        <label class="field-label" for="new-profile-name">
          First name
        </label>
        <div class="search-form">
          <input
            id="new-profile-name"
            type="text"
            autocomplete="off"
            maxLength={MAX_NAME_LENGTH + 10}
            value={name}
            onInput={(e) => {
              const value = e.currentTarget.value;
              setName(value);
              const result = validateFirstName(value, state);
              setError(value.trim() === '' || result.ok ? undefined : result.error);
            }}
            aria-invalid={error ? true : undefined}
          />
          <button type="submit" class="button primary">
            Add profile
          </button>
        </div>
        {error && (
          <p class="error small" role="alert">
            {error}
          </p>
        )}
      </form>

      {others.length === 0 && <p class="muted">There are no other profiles.</p>}
      {others.map(([id, profile]) => {
        const allowed = new Set(state.access[id] ?? []);
        return (
          <section class="card" key={id} aria-label={profile.firstName}>
            <h2>{profile.firstName}</h2>
            <fieldset>
              <legend class="small">Courses {profile.firstName} may open</legend>
              <p class="pin-actions">
                <button
                  type="button"
                  class="button ghost small"
                  onClick={() =>
                    update((s) =>
                      setAccess(
                        s,
                        OWNER_ID,
                        id,
                        subjects.map((c) => c.id),
                      ),
                    )
                  }
                >
                  Allow all
                </button>
                <button
                  type="button"
                  class="button ghost small"
                  onClick={() => update((s) => setAccess(s, OWNER_ID, id, []))}
                >
                  Allow none
                </button>
              </p>
              <ul class="plain">
                {subjects.map((subject) => (
                  <li key={subject.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={allowed.has(subject.id)}
                        onChange={(e) => toggle(id, subject.id, e.currentTarget.checked)}
                      />{' '}
                      {subject.title}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <p class="pin-actions">
              <button
                type="button"
                class="button ghost small"
                onClick={() => void reset(id, profile.firstName)}
              >
                Reset PIN to {DEFAULT_PIN_VALUE}
              </button>
              {confirmRemove === id ? (
                <>
                  <button type="button" class="button small" onClick={() => remove(id, profile.firstName)}>
                    Confirm remove {profile.firstName}
                  </button>
                  <button
                    type="button"
                    class="button ghost small"
                    onClick={() => setConfirmRemove(undefined)}
                  >
                    Keep
                  </button>
                </>
              ) : (
                <button type="button" class="button ghost small" onClick={() => setConfirmRemove(id)}>
                  Remove profile
                </button>
              )}
            </p>
          </section>
        );
      })}
    </section>
  );
}
