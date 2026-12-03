// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { conceptMastery } from '../../src/domain/mastery';
import {
  EnvelopeError,
  MAX_KDF_ITERATIONS,
  decryptText,
  encryptText,
  fromBase64,
  toBase64,
} from '../../src/sync/envelope';
import { SyncError, GIST_DESCRIPTION } from '../../src/sync/gist';
import { mergeProgress, sameProgress, stableStringify } from '../../src/sync/merge';
import {
  SYNC_CONFIG_KEY,
  clearSyncConfig,
  loadSyncConfig,
  saveSyncConfig,
  syncFileName,
  syncProgress,
} from '../../src/sync/engine';
import { conceptItems, evidenceFor } from '../../src/store/selectors';
import {
  emptyState,
  markRead,
  recordAttempt,
  setDailyReviewLimit,
  setNotes,
  toggleBookmark,
  visitLesson,
  type ProgressState,
} from '../../src/store/state';
import { at, memoryStore, realIndex } from './helpers';

/** Key derivation at the real cost takes about a second; tests use a tiny figure. */
const FAST = 1000;
const lesson = realIndex().lessons.get('idempotency-keys')!;
const exercises = lesson.exercises;

function answer(
  state: ProgressState,
  exerciseIndex: number,
  when: string,
  score = 1,
  mode: 'lesson' | 'review' = 'lesson',
) {
  const exercise = exercises[exerciseIndex]!;
  return recordAttempt(
    state,
    {
      lesson,
      itemId: exercise.id,
      kind: 'exercise',
      concept: exercise.concept,
      skill: exercise.skill,
      score,
      hintsUsed: 0,
      selfAssessed: false,
      firstTry: true,
      mode,
    },
    at(when),
  );
}

/* ---------------------------------------------------------------- fake GitHub Gist API */

interface FakeGist {
  id: string;
  description: string;
  files: Record<string, string>;
}

function fakeGitHub(validToken = 'good') {
  const gists = new Map<string, FakeGist>();
  const calls: string[] = [];
  let counter = 0;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  const fetchImpl = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    calls.push(`${method} ${url.pathname}`);
    const auth = (init.headers as Record<string, string> | undefined)?.Authorization;
    if (auth !== `Bearer ${validToken}`) return json({ message: 'Bad credentials' }, 401);

    if (method === 'GET' && url.pathname === '/gists') {
      return json([...gists.values()].map((g) => ({ id: g.id, description: g.description })));
    }
    if (method === 'POST' && url.pathname === '/gists') {
      const body = JSON.parse(String(init.body)) as {
        description: string;
        files: Record<string, { content: string }>;
      };
      counter += 1;
      const gist: FakeGist = {
        id: `gist${counter}`,
        description: body.description,
        files: Object.fromEntries(Object.entries(body.files).map(([n, f]) => [n, f.content])),
      };
      gists.set(gist.id, gist);
      return json({ id: gist.id }, 201);
    }
    const match = /^\/gists\/([^/]+)$/.exec(url.pathname);
    if (match) {
      const gist = gists.get(match[1]!);
      if (!gist) return json({ message: 'Not Found' }, 404);
      if (method === 'GET') {
        return json({
          id: gist.id,
          description: gist.description,
          files: Object.fromEntries(
            Object.entries(gist.files).map(([n, c]) => [n, { filename: n, content: c, truncated: false }]),
          ),
        });
      }
      if (method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { files: Record<string, { content: string }> };
        for (const [n, f] of Object.entries(body.files)) gist.files[n] = f.content;
        return json({ id: gist.id });
      }
    }
    return json({ message: 'unexpected' }, 500);
  }) as typeof fetch;

  return { fetchImpl, gists, calls };
}

const base = { profileId: 'loki', passphrase: 'correct horse battery', iterations: FAST };

/* ---------------------------------------------------------------- envelope */

describe('envelope', () => {
  it('round-trips text, including non-ASCII', async () => {
    const secret = 'progress { "note": "naïve café ₹" }'.repeat(50);
    const sealed = await encryptText('a good passphrase', secret, FAST);
    expect(await decryptText('a good passphrase', sealed)).toBe(secret);
  });

  it('does not contain the plaintext and differs on every encryption', async () => {
    const a = await encryptText('a good passphrase', 'idempotency-keys', FAST);
    const b = await encryptText('a good passphrase', 'idempotency-keys', FAST);
    expect(a).not.toContain('idempotency');
    expect(a).not.toBe(b);
  });

  it('rejects a wrong passphrase', async () => {
    const sealed = await encryptText('a good passphrase', 'hello', FAST);
    await expect(decryptText('another passphrase', sealed)).rejects.toMatchObject({ code: 'bad-passphrase' });
  });

  it('rejects a modified file, including its authenticated format fields', async () => {
    const sealed = JSON.parse(await encryptText('a good passphrase', 'hello hello hello', FAST)) as Record<
      string,
      unknown
    >;
    const flipped = fromBase64(String(sealed.data));
    flipped[0] = flipped[0]! ^ 1;
    const tamperedData = JSON.stringify({ ...sealed, data: toBase64(flipped) });
    await expect(decryptText('a good passphrase', tamperedData)).rejects.toMatchObject({
      code: 'bad-passphrase',
    });
    const tamperedIter = JSON.stringify({ ...sealed, iter: FAST + 1 });
    await expect(decryptText('a good passphrase', tamperedIter)).rejects.toBeInstanceOf(EnvelopeError);
    const tamperedZ = JSON.stringify({ ...sealed, z: sealed.z === 1 ? 0 : 1 });
    await expect(decryptText('a good passphrase', tamperedZ)).rejects.toBeInstanceOf(EnvelopeError);
  });

  it('refuses files that are not envelopes, are newer, or ask for absurd key-derivation work', async () => {
    await expect(decryptText('a good passphrase', 'not json')).rejects.toMatchObject({ code: 'corrupt' });
    await expect(decryptText('a good passphrase', '{"app":"other"}')).rejects.toMatchObject({
      code: 'corrupt',
    });
    const sealed = JSON.parse(await encryptText('a good passphrase', 'x', FAST)) as Record<string, unknown>;
    await expect(decryptText('a good passphrase', JSON.stringify({ ...sealed, v: 2 }))).rejects.toMatchObject(
      {
        code: 'unsupported',
      },
    );
    await expect(
      decryptText('a good passphrase', JSON.stringify({ ...sealed, iter: MAX_KDF_ITERATIONS + 1 })),
    ).rejects.toMatchObject({ code: 'corrupt' });
  });

  it('refuses a short passphrase', async () => {
    await expect(encryptText('short', 'x', FAST)).rejects.toMatchObject({ code: 'bad-passphrase' });
  });
});

/* ---------------------------------------------------------------- merge */

describe('mergeProgress', () => {
  const a0 = visitLesson(emptyState(), lesson.id, at('2026-11-01T09:00:00.000Z'));
  const deviceA = setNotes(
    toggleBookmark(
      markRead(
        answer(answer(a0, 0, '2026-11-01T09:05:00.000Z'), 1, '2026-11-01T09:06:00.000Z'),
        lesson,
        at('2026-11-01T09:10:00.000Z'),
      ),
      lesson.id,
    ),
    lesson.id,
    'note from A',
  );
  const b0 = visitLesson(emptyState(), lesson.id, at('2026-11-02T09:00:00.000Z'));
  const deviceB = answer(answer(b0, 2, '2026-11-02T09:05:00.000Z'), 3, '2026-11-02T09:06:00.000Z', 0.5);

  it('keeps every attempt from both sides, in time order, without duplicates', () => {
    const merged = mergeProgress(deviceA, deviceB);
    expect(merged.attempts).toHaveLength(deviceA.attempts.length + deviceB.attempts.length);
    const times = merged.attempts.map((x) => x.at);
    expect([...times].sort()).toEqual(times);
    // merging again with either side adds nothing
    expect(mergeProgress(merged, deviceA).attempts).toHaveLength(merged.attempts.length);
  });

  it('is idempotent and gives the same result whichever copy is "local"', () => {
    const ab = mergeProgress(deviceA, deviceB);
    const ba = mergeProgress(deviceB, deviceA);
    expect(sameProgress(mergeProgress(ab, ab), ab)).toBe(true);
    expect(stableStringify({ ...ab, lessons: undefined })).toBe(
      stableStringify({ ...ba, lessons: undefined }),
    );
    // lesson fields agree too except where the rule picks "more recently visited", which both sides agree on
    expect(sameProgress(ab, ba)).toBe(true);
  });

  it('merges evidence, so mastery after a merge reflects both devices', () => {
    const merged = mergeProgress(deviceA, deviceB);
    const concept = lesson.concepts.find((c) => c.id === exercises[0]!.concept)!;
    const items = conceptItems(lesson, concept.id);
    const mastery = conceptMastery(items, evidenceFor(merged, concept.id));
    const onlyA = conceptMastery(items, evidenceFor(deviceA, concept.id));
    expect(mastery.itemsAttempted).toBeGreaterThanOrEqual(onlyA.itemsAttempted);
  });

  it('takes earliest read time, latest visit, and bookmark and notes from the more recent visit', () => {
    const merged = mergeProgress(deviceA, deviceB);
    const l = merged.lessons[lesson.id]!;
    expect(l.firstVisitedAt).toBe('2026-11-01T09:00:00.000Z');
    expect(l.readAt).toBeDefined();
    // B visited later and has no notes or bookmark, so A's notes are kept (the winner's are empty)
    expect(l.notes).toBe('note from A');
    expect(l.lastVisitedAt! >= '2026-11-02T09:00:00.000Z').toBe(true);
  });

  it('keeps the schedule entry reviewed more recently, and the larger lapse count', () => {
    const key = Object.keys(deviceA.reviews)[0]!;
    const older = {
      ...deviceA,
      reviews: {
        [key]: {
          ...deviceA.reviews[key]!,
          lastReviewedAt: '2026-11-03T09:00:00.000Z',
          box: 3,
          lapses: 1,
          reviews: 3,
        },
      },
    };
    const newer = {
      ...deviceA,
      reviews: {
        [key]: {
          ...deviceA.reviews[key]!,
          lastReviewedAt: '2026-11-05T09:00:00.000Z',
          box: 1,
          lapses: 2,
          reviews: 4,
        },
      },
    };
    const merged = mergeProgress(older, newer).reviews[key]!;
    expect(merged.box).toBe(1);
    expect(merged.lapses).toBe(2);
  });

  it("keeps this device's review limit unless it still has the default", () => {
    const custom = setDailyReviewLimit(deviceA, 50);
    expect(mergeProgress(custom, deviceB).settings.dailyReviewLimit).toBe(50);
    expect(mergeProgress(deviceA, setDailyReviewLimit(deviceB, 20)).settings.dailyReviewLimit).toBe(20);
  });

  it('returns a state that passes the schema', () => {
    expect(() => mergeProgress(deviceA, deviceB)).not.toThrow();
  });
});

/* ---------------------------------------------------------------- engine */

describe('syncProgress', () => {
  const deviceA = answer(
    visitLesson(emptyState(), lesson.id, at('2026-11-01T09:00:00.000Z')),
    0,
    '2026-11-01T09:05:00.000Z',
  );
  const now = at('2026-11-10T10:00:00.000Z');

  it('creates the sync gist on the first sync and stores only ciphertext', async () => {
    const github = fakeGitHub();
    const result = await syncProgress({
      ...base,
      token: 'good',
      local: deviceA,
      fetchImpl: github.fetchImpl,
      now,
    });
    expect(result.created).toBe(true);
    expect(result.pushed).toBe(true);
    expect(result.pulled).toBe(false);
    const gist = github.gists.get(result.gistId)!;
    expect(gist.description).toBe(GIST_DESCRIPTION);
    const stored = gist.files[syncFileName('loki')]!;
    for (const readable of [lesson.id, 'attempts', 'idempotency']) expect(stored).not.toContain(readable);
  });

  it('restores progress on a new device (empty local state)', async () => {
    const github = fakeGitHub();
    await syncProgress({ ...base, token: 'good', local: deviceA, fetchImpl: github.fetchImpl, now });
    const fresh = await syncProgress({
      ...base,
      token: 'good',
      local: emptyState(),
      fetchImpl: github.fetchImpl,
      now,
    });
    expect(fresh.created).toBe(false);
    expect(fresh.pulled).toBe(true);
    expect(fresh.pushed).toBe(false);
    expect(fresh.merged.attempts).toEqual(deviceA.attempts);
  });

  it('merges two devices that worked separately, and both end up with all the evidence', async () => {
    const github = fakeGitHub();
    const deviceB = answer(
      visitLesson(emptyState(), lesson.id, at('2026-11-02T09:00:00.000Z')),
      1,
      '2026-11-02T09:05:00.000Z',
    );
    const first = await syncProgress({
      ...base,
      token: 'good',
      local: deviceA,
      fetchImpl: github.fetchImpl,
      now,
    });
    const second = await syncProgress({
      ...base,
      token: 'good',
      gistId: first.gistId,
      local: deviceB,
      fetchImpl: github.fetchImpl,
      now,
    });
    const third = await syncProgress({
      ...base,
      token: 'good',
      gistId: first.gistId,
      local: first.merged,
      fetchImpl: github.fetchImpl,
      now,
    });
    expect(second.merged.attempts).toHaveLength(2);
    expect(third.merged.attempts).toHaveLength(2);
    expect(third.pulled).toBe(true);
    expect(sameProgress(second.merged, third.merged)).toBe(true);
    // a further sync changes nothing and pushes nothing
    const again = await syncProgress({
      ...base,
      token: 'good',
      gistId: first.gistId,
      local: third.merged,
      fetchImpl: github.fetchImpl,
      now,
    });
    expect(again.pushed).toBe(false);
    expect(again.pulled).toBe(false);
  });

  it('never overwrites the synced copy when the passphrase is wrong', async () => {
    const github = fakeGitHub();
    const first = await syncProgress({
      ...base,
      token: 'good',
      local: deviceA,
      fetchImpl: github.fetchImpl,
      now,
    });
    const before = github.gists.get(first.gistId)!.files[syncFileName('loki')];
    await expect(
      syncProgress({
        ...base,
        passphrase: 'a different passphrase',
        token: 'good',
        gistId: first.gistId,
        local: emptyState(),
        fetchImpl: github.fetchImpl,
        now,
      }),
    ).rejects.toMatchObject({ code: 'bad-passphrase' });
    expect(github.gists.get(first.gistId)!.files[syncFileName('loki')]).toBe(before);
    expect(github.calls.filter((c) => c.startsWith('PATCH'))).toHaveLength(0);
  });

  it('keeps profiles apart inside one gist', async () => {
    const github = fakeGitHub();
    const first = await syncProgress({
      ...base,
      token: 'good',
      local: deviceA,
      fetchImpl: github.fetchImpl,
      now,
    });
    const gayu = await syncProgress({
      ...base,
      profileId: 'gayu',
      token: 'good',
      gistId: first.gistId,
      local: emptyState(),
      fetchImpl: github.fetchImpl,
      now,
    });
    expect(gayu.merged.attempts).toHaveLength(0);
    expect(Object.keys(github.gists.get(first.gistId)!.files).sort()).toEqual(
      [syncFileName('gayu'), syncFileName('loki')].sort(),
    );
  });

  it('finds an existing sync gist without being told its id', async () => {
    const github = fakeGitHub();
    const first = await syncProgress({
      ...base,
      token: 'good',
      local: deviceA,
      fetchImpl: github.fetchImpl,
      now,
    });
    const other = await syncProgress({
      ...base,
      token: 'good',
      local: emptyState(),
      fetchImpl: github.fetchImpl,
      now,
    });
    expect(other.gistId).toBe(first.gistId);
    expect(github.gists.size).toBe(1);
  });

  it('recovers when the remembered gist was deleted', async () => {
    const github = fakeGitHub();
    const result = await syncProgress({
      ...base,
      token: 'good',
      gistId: 'deleted',
      local: deviceA,
      fetchImpl: github.fetchImpl,
      now,
    });
    expect(result.created).toBe(true);
    expect(result.gistId).not.toBe('deleted');
  });

  it('reports a bad token, a missing network and server errors clearly', async () => {
    const github = fakeGitHub();
    await expect(
      syncProgress({ ...base, token: 'wrong', local: deviceA, fetchImpl: github.fetchImpl, now }),
    ).rejects.toMatchObject({ code: 'auth' });
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(
      syncProgress({ ...base, token: 'good', local: deviceA, fetchImpl: offline, now }),
    ).rejects.toMatchObject({ code: 'network' });
    const broken = (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
    await expect(
      syncProgress({ ...base, token: 'good', local: deviceA, fetchImpl: broken, now }),
    ).rejects.toBeInstanceOf(SyncError);
    const limited = (async () =>
      new Response('{}', {
        status: 403,
        headers: { 'x-ratelimit-remaining': '0' },
      })) as unknown as typeof fetch;
    await expect(
      syncProgress({ ...base, token: 'good', local: deviceA, fetchImpl: limited, now }),
    ).rejects.toMatchObject({ code: 'rate-limit' });
    const noGistScope = (async () => new Response('{}', { status: 403 })) as unknown as typeof fetch;
    await expect(
      syncProgress({ ...base, token: 'good', local: deviceA, fetchImpl: noGistScope, now }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('sends the token only to api.github.com', async () => {
    const github = fakeGitHub();
    const seen: string[] = [];
    const spy = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new URL(String(input)).host);
      return github.fetchImpl(input, init);
    }) as typeof fetch;
    await syncProgress({ ...base, token: 'good', local: deviceA, fetchImpl: spy, now });
    expect(new Set(seen)).toEqual(new Set(['api.github.com']));
  });
});

describe('sync config', () => {
  it('is remembered per device and can be cleared', () => {
    const store = memoryStore();
    expect(loadSyncConfig(store)).toBeUndefined();
    expect(
      saveSyncConfig(store, { token: 'tok', gistId: 'g1', lastSyncedAt: '2026-11-10T10:00:00.000Z' }),
    ).toBe(true);
    expect(loadSyncConfig(store)).toEqual({
      token: 'tok',
      gistId: 'g1',
      lastSyncedAt: '2026-11-10T10:00:00.000Z',
    });
    expect(store.data[SYNC_CONFIG_KEY]).not.toContain('passphrase');
    const withRemove = { ...store, removeItem: (k: string) => void delete store.data[k] };
    clearSyncConfig(withRemove);
    expect(loadSyncConfig(store)).toBeUndefined();
  });

  it('ignores damaged config', () => {
    expect(loadSyncConfig(memoryStore({ [SYNC_CONFIG_KEY]: '{bad' }))).toBeUndefined();
    expect(loadSyncConfig(memoryStore({ [SYNC_CONFIG_KEY]: '{"token":""}' }))).toBeUndefined();
  });

  it('turns a profile id into a safe file name', () => {
    expect(syncFileName('Loki')).toBe('learnerapp-progress-loki.json');
    expect(syncFileName('../../x')).toBe('learnerapp-progress-------x.json');
  });
});
