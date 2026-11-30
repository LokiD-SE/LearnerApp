import { describe, expect, it } from 'vitest';
import {
  NAME_RULE_ERROR,
  PROFILES_KEY,
  addProfile,
  addProfileAs,
  allowedSubjects,
  grantedSubjects,
  resetToPublishedAccess,
  removeProfile,
  saveProfiles,
  setAccess,
  defaultProfiles,
  loadProfiles,
  progressKey,
  progressPercentage,
  signIn,
  signOut,
  validateFirstName,
  withSummary,
} from '../../src/store/profiles';
import { STORAGE_KEY } from '../../src/store/storage';
import { at, memoryStore } from './helpers';

describe('profiles', () => {
  it('a fresh browser gets the six default profiles, nobody signed in, and saves them', () => {
    const store = memoryStore();
    const { state, warning } = loadProfiles(store);
    expect(warning).toBeUndefined();
    expect(state.activeUserId).toBeNull();
    expect(Object.values(state.profiles).map((p) => p.firstName)).toEqual([
      'Loki',
      'Gayu',
      'Kishore',
      'Saurabh',
      'Raji',
      'Karan',
    ]);
    expect(state.profiles.loki).toEqual({
      firstName: 'Loki',
      completedLessons: [],
      lastActiveLesson: null,
      progressPercentage: 0,
    });
    expect(JSON.parse(store.data[PROFILES_KEY]!)).toEqual(state);
  });

  it('copies progress saved before profiles existed to Loki, once', () => {
    const store = memoryStore({ [STORAGE_KEY]: '{"old":true}' });
    loadProfiles(store);
    expect(store.data[progressKey('loki')]).toBe('{"old":true}');
    expect(store.data[progressKey('gayu')]).toBeUndefined();

    // Later loads find the profile list and leave Loki's own progress alone.
    store.data[progressKey('loki')] = '{"new":true}';
    loadProfiles(store);
    expect(store.data[progressKey('loki')]).toBe('{"new":true}');
  });

  it('keeps the signed-in profile across loads, and forgets one that no longer exists', () => {
    const store = memoryStore();
    store.data[PROFILES_KEY] = JSON.stringify(signIn(defaultProfiles(), 'raji'));
    expect(loadProfiles(store).state.activeUserId).toBe('raji');
    store.data[PROFILES_KEY] = JSON.stringify({ ...defaultProfiles(), activeUserId: 'ghost' });
    expect(loadProfiles(store).state.activeUserId).toBeNull();
  });

  it('a corrupt profile list is kept aside and the defaults restored', () => {
    const store = memoryStore({ [PROFILES_KEY]: '{broken' });
    const { state, warning } = loadProfiles(store, at('2026-10-29T10:00:00.000Z'));
    expect(state).toEqual(defaultProfiles());
    expect(warning).toContain('could not be read');
    expect(store.data['learnerapp.profiles.corrupt.2026-10-29T10:00:00.000Z']).toBe('{broken');
  });

  it('works without storage', () => {
    expect(loadProfiles(undefined).state).toEqual(defaultProfiles());
  });

  it('a new name is trimmed, one word of letters, capitalised and unique', () => {
    const state = defaultProfiles();
    expect(validateFirstName('  priya ', state)).toEqual({ ok: true, firstName: 'Priya', id: 'priya' });
    expect(validateFirstName('Mary Ann', state)).toEqual({ ok: false, error: NAME_RULE_ERROR });
    expect(validateFirstName('o-neil', state)).toEqual({ ok: false, error: NAME_RULE_ERROR });
    expect(validateFirstName('R2D2', state)).toEqual({ ok: false, error: NAME_RULE_ERROR });
    expect(validateFirstName('   ', state).ok).toBe(false);
    expect(validateFirstName('a'.repeat(31), state).ok).toBe(false);
    expect(validateFirstName('LOKI', state)).toEqual({
      ok: false,
      error: 'There is already a profile called Loki',
    });
    expect(validateFirstName('அருண்', state).ok).toBe(true);
  });

  it('adding signs the new profile in; switching signs out', () => {
    const added = addProfile(defaultProfiles(), 'Priya');
    expect(added.activeUserId).toBe('priya');
    expect(added.profiles.priya?.completedLessons).toEqual([]);
    expect(signOut(added).activeUserId).toBeNull();
    expect(signIn(added, 'nobody')).toBe(added);
  });

  it('stores a summary only when it changed', () => {
    const state = signIn(defaultProfiles(), 'gayu');
    const summary = { completedLessons: ['a', 'b'], lastActiveLesson: 'b', progressPercentage: 3 };
    const next = withSummary(state, 'gayu', summary);
    expect(next.profiles.gayu).toMatchObject(summary);
    expect(next.profiles.loki).toEqual(state.profiles.loki);
    expect(withSummary(next, 'gayu', { ...summary, completedLessons: ['a', 'b'] })).toBe(next);
  });

  it('progress percentage is completed over total, rounded', () => {
    expect(progressPercentage(0, 67)).toBe(0);
    expect(progressPercentage(1, 3)).toBe(33);
    expect(progressPercentage(67, 67)).toBe(100);
    expect(progressPercentage(0, 0)).toBe(0);
  });
});

describe('published access', () => {
  const published = { gayu: ['*'], karan: ['java'] };
  it('a fresh browser uses the published list; "*" means every course; unlisted means none', () => {
    const state = defaultProfiles();
    expect(allowedSubjects(state, 'gayu', published)).toBeNull();
    expect([...allowedSubjects(state, 'karan', published)!]).toEqual(['java']);
    expect([...allowedSubjects(state, 'raji', published)!]).toEqual([]);
    expect(allowedSubjects(state, 'loki', published)).toBeNull();
  });
  it("the owner's choice in this browser wins, and can be dropped", () => {
    let state = setAccess(defaultProfiles(), 'loki', 'gayu', ['api-testing']);
    expect([...allowedSubjects(state, 'gayu', published)!]).toEqual(['api-testing']);
    expect([...grantedSubjects(defaultProfiles(), 'gayu', ['a', 'b'], published)]).toEqual(['a', 'b']);
    expect(resetToPublishedAccess(state, 'gayu')).toBe(state);
    state = resetToPublishedAccess(state, 'loki');
    expect(allowedSubjects(state, 'gayu', published)).toBeNull();
  });
});

describe('owner control', () => {
  it('only Loki manages: others cannot add, remove or grant', () => {
    const base = defaultProfiles();
    expect(addProfileAs(base, 'gayu', 'Priya')).toBe(base);
    expect(removeProfile(base, 'gayu', 'karan')).toBe(base);
    expect(setAccess(base, 'karan', 'gayu', ['java'])).toBe(base);
    expect(removeProfile(base, 'loki', 'loki')).toBe(base);
  });
  it('Loki grants courses, adds and removes; removal clears access and sign-in', () => {
    let state = addProfileAs(defaultProfiles(), 'loki', 'Priya');
    expect(state.activeUserId).toBeNull();
    state = setAccess(state, 'loki', 'priya', ['java', 'java', 'api-testing']);
    expect(state.access.priya).toEqual(['api-testing', 'java']);
    expect(allowedSubjects(state, 'loki')).toBeNull();
    expect([...allowedSubjects(state, 'karan')!]).toEqual([]);
    // An added profile starts with nothing, even if its name is in the published file.
    expect([
      ...allowedSubjects(addProfileAs(defaultProfiles(), 'loki', 'Gayu'), 'gayu', { gayu: ['*'] })!,
    ]).toEqual([]);
    state = removeProfile({ ...state, activeUserId: 'priya' }, 'loki', 'priya');
    expect(state.profiles.priya).toBeUndefined();
    expect(state.access.priya).toBeUndefined();
    expect(state.activeUserId).toBeNull();
  });
  it('Karan is added once to a browser saved before he existed, and stays removed after', () => {
    const old = { activeUserId: null, profiles: { loki: { firstName: 'Loki' } } };
    const store = memoryStore({ [PROFILES_KEY]: JSON.stringify(old) });
    const { state } = loadProfiles(store);
    expect(state.profiles.karan?.firstName).toBe('Karan');
    const removed = removeProfile(state, 'loki', 'karan');
    saveProfiles(store, removed);
    expect(loadProfiles(store).state.profiles.karan).toBeUndefined();
  });
});
