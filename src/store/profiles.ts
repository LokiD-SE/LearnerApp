/**
 * Learner profiles on a shared device: who is studying now, and a summary of each profile's
 * progress. Signing in needs the profile's PIN (see src/security/pin.ts). Each profile's full progress
 * (a ProgressState) lives under its own localStorage key, so profiles never see each other's
 * data; the registry here keeps only the summary shown on the profile screen.
 *
 * Everything except loadProfiles / saveProfiles is pure and unit-tested without a browser.
 */
import { z } from 'zod';
import { STORAGE_KEY, type KeyValueStore } from './storage';

export const PROFILES_KEY = 'learnerapp.profiles.v1';
export const PROFILES_CORRUPT_PREFIX = 'learnerapp.profiles.corrupt.';
export const DEFAULT_PROFILES = ['Loki', 'Gayu', 'Kishore', 'Saurabh', 'Raji', 'Karan'] as const;
/** Profiles added to the defaults after release; browsers saved before then get them once. */
const LATER_DEFAULTS: Record<number, string[]> = { 2: ['Karan'] };
export const SEED_VERSION = 2;
/** The only profile that manages the others: PINs, profiles and which courses each may open. */
export const OWNER_ID = 'loki';
export const isOwner = (id: string | null) => id === OWNER_ID;
/** The profile that inherits progress saved before profiles existed. */
export const LEGACY_PROFILE_ID = 'loki';
export const MAX_NAME_LENGTH = 30;
export const NAME_RULE_ERROR = 'Please enter a single-word first name with no spaces';

/** Where a profile's full progress is stored; ids are the lower-cased first name (see validateFirstName). */
export const progressKey = (profileId: string) => `learnerapp.profile.${profileId}.progress.v1`;

const ProfileSchema = z.object({
  firstName: z.string().min(1),
  /** ids of published lessons that are completed or mastered */
  completedLessons: z.array(z.string()).default([]),
  lastActiveLesson: z.string().nullable().default(null),
  /** completed lessons / published lessons * 100, rounded */
  progressPercentage: z.number().min(0).max(100).default(0),
});

export const ProfilesStateSchema = z.object({
  activeUserId: z.string().nullable().default(null),
  profiles: z.record(z.string(), ProfileSchema),
  /** This browser's own course choices (set in Manage); a profile without an entry uses content/access.yaml. */
  access: z.record(z.string(), z.array(z.string())).default({}),
  seedVersion: z.number().int().default(1),
});

export type Profile = z.infer<typeof ProfileSchema>;
export type ProfilesState = z.infer<typeof ProfilesStateSchema>;
export type ProfileSummary = Pick<Profile, 'completedLessons' | 'lastActiveLesson' | 'progressPercentage'>;

const newProfile = (firstName: string): Profile => ({
  firstName,
  completedLessons: [],
  lastActiveLesson: null,
  progressPercentage: 0,
});

export const profileId = (firstName: string) => firstName.toLowerCase();

export const defaultProfiles = (): ProfilesState => ({
  activeUserId: null,
  profiles: Object.fromEntries(DEFAULT_PROFILES.map((name) => [profileId(name), newProfile(name)])),
  access: {},
  seedVersion: SEED_VERSION,
});

/** Marks "every course" in an access list, so courses added later are included. */
const ALL = '*';

/**
 * The access list that applies to a profile: the owner's choice saved in this browser if there is one,
 * otherwise the list published with the app (content/access.yaml), otherwise nothing.
 */
export const accessList = (state: ProfilesState, id: string, published: Record<string, string[]> = {}) =>
  state.access[id] ?? published[id] ?? [];

/** The subjects a profile may open; null means all of them (the owner, or a list containing '*'). */
export const allowedSubjects = (
  state: ProfilesState,
  id: string,
  published: Record<string, string[]> = {},
): ReadonlySet<string> | null => {
  if (isOwner(id)) return null;
  const list = accessList(state, id, published);
  return list.includes(ALL) ? null : new Set(list);
};

/** Like allowedSubjects, but with '*' spelled out as every id in allIds (for ticking checkboxes). */
export const grantedSubjects = (
  state: ProfilesState,
  id: string,
  allIds: readonly string[],
  published: Record<string, string[]> = {},
): ReadonlySet<string> => allowedSubjects(state, id, published) ?? new Set(allIds);

/** Owner only: drops this browser's own choices so the published access list applies again. */
export const resetToPublishedAccess = (state: ProfilesState, actor: string): ProfilesState =>
  isOwner(actor) ? { ...state, access: {} } : state;

/** Owner only: sets which subjects a non-owner profile may open. */
export function setAccess(
  state: ProfilesState,
  actor: string,
  id: string,
  subjects: string[],
): ProfilesState {
  if (!isOwner(actor) || isOwner(id) || !state.profiles[id]) return state;
  return { ...state, access: { ...state.access, [id]: [...new Set(subjects)].sort() } };
}

/** Owner only: adds a profile (with no course access) without signing it in. */
export function addProfileAs(state: ProfilesState, actor: string, firstName: string): ProfilesState {
  if (!isOwner(actor)) return state;
  const id = profileId(firstName);
  // An explicit empty list, so a name that is also in content/access.yaml does not inherit that access.
  return {
    ...state,
    profiles: { ...state.profiles, [id]: newProfile(firstName) },
    access: { ...state.access, [id]: [] },
  };
}

/** Owner only: removes a profile and its access. The owner cannot be removed. */
export function removeProfile(state: ProfilesState, actor: string, id: string): ProfilesState {
  if (!isOwner(actor) || isOwner(id) || !state.profiles[id]) return state;
  const profiles = { ...state.profiles };
  delete profiles[id];
  const access = { ...state.access };
  delete access[id];
  return { ...state, profiles, access, activeUserId: state.activeUserId === id ? null : state.activeUserId };
}

/**
 * A new profile's name: trimmed, one word of letters only, first letter capitalised.
 * Letters of any script (with their combining marks, as in Tamil) are allowed.
 */
export function validateFirstName(
  input: string,
  existing: ProfilesState,
): { ok: true; firstName: string; id: string } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (trimmed === '') return { ok: false, error: 'Please enter a first name' };
  if (!/^\p{L}[\p{L}\p{M}]*$/u.test(trimmed)) return { ok: false, error: NAME_RULE_ERROR };
  if (trimmed.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Please keep the name to ${MAX_NAME_LENGTH} letters or fewer` };
  }
  const firstName = trimmed.charAt(0).toLocaleUpperCase() + trimmed.slice(1);
  const id = profileId(firstName);
  if (existing.profiles[id]) {
    return { ok: false, error: `There is already a profile called ${existing.profiles[id].firstName}` };
  }
  return { ok: true, firstName, id };
}

/** Adds a profile and signs it in. The name must already have passed validateFirstName. */
export function addProfile(state: ProfilesState, firstName: string): ProfilesState {
  const id = profileId(firstName);
  return { ...state, activeUserId: id, profiles: { ...state.profiles, [id]: newProfile(firstName) } };
}

export function signIn(state: ProfilesState, id: string): ProfilesState {
  return state.profiles[id] ? { ...state, activeUserId: id } : state;
}

export const signOut = (state: ProfilesState): ProfilesState => ({ ...state, activeUserId: null });

/** Stores a profile's latest summary; returns the same object when nothing changed. */
export function withSummary(state: ProfilesState, id: string, summary: ProfileSummary): ProfilesState {
  const current = state.profiles[id];
  if (!current) return state;
  const same =
    current.lastActiveLesson === summary.lastActiveLesson &&
    current.progressPercentage === summary.progressPercentage &&
    current.completedLessons.length === summary.completedLessons.length &&
    current.completedLessons.every((lesson, i) => lesson === summary.completedLessons[i]);
  if (same) return state;
  return { ...state, profiles: { ...state.profiles, [id]: { ...current, ...summary } } };
}

export const progressPercentage = (completed: number, total: number) =>
  total > 0 ? Math.round((completed / total) * 100) : 0;

export interface ProfilesLoad {
  state: ProfilesState;
  /** Set when the saved profiles could not be read; shown to the learner. */
  warning?: string;
}

/**
 * Reads the profiles, creating the five default profiles on a fresh browser. Progress saved
 * before profiles existed is copied to Loki's profile the first time, so it is not lost.
 */
export function loadProfiles(store: KeyValueStore | undefined, now: Date = new Date()): ProfilesLoad {
  if (!store) return { state: defaultProfiles() };
  let raw: string | null;
  try {
    raw = store.getItem(PROFILES_KEY);
  } catch {
    return { state: defaultProfiles() };
  }

  if (raw === null) {
    const state = defaultProfiles();
    try {
      const legacy = store.getItem(STORAGE_KEY);
      if (legacy !== null && store.getItem(progressKey(LEGACY_PROFILE_ID)) === null) {
        store.setItem(progressKey(LEGACY_PROFILE_ID), legacy);
      }
    } catch {
      // The legacy progress stays where it was; nothing is lost.
    }
    saveProfiles(store, state);
    return { state };
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    json = undefined;
  }
  const parsed = ProfilesStateSchema.safeParse(json);
  if (parsed.success) {
    const state = parsed.data;
    // Defaults added after release appear once; a profile removed later stays removed.
    for (let v = state.seedVersion + 1; v <= SEED_VERSION; v++) {
      for (const name of LATER_DEFAULTS[v] ?? []) {
        if (!state.profiles[profileId(name)]) state.profiles[profileId(name)] = newProfile(name);
      }
    }
    if (state.seedVersion < SEED_VERSION) {
      state.seedVersion = SEED_VERSION;
      saveProfiles(store, state);
    }
    // A signed-in profile that no longer exists means nobody is signed in.
    if (state.activeUserId !== null && !state.profiles[state.activeUserId]) state.activeUserId = null;
    return { state };
  }

  const backupKey = `${PROFILES_CORRUPT_PREFIX}${now.toISOString()}`;
  try {
    store.setItem(backupKey, raw);
  } catch {
    // The warning still tells the learner.
  }
  const state = defaultProfiles();
  saveProfiles(store, state);
  return {
    state,
    warning: `The saved profile list could not be read, so the default profiles were restored. The old list was kept in this browser as "${backupKey}"; each profile's progress is stored separately and was not touched.`,
  };
}

export function saveProfiles(store: KeyValueStore | undefined, state: ProfilesState): boolean {
  if (!store) return false;
  try {
    store.setItem(PROFILES_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
