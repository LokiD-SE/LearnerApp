/**
 * Merging two copies of one profile's progress (this device and the synced copy) without losing evidence.
 *
 * Rules, per part of the state:
 * - attempts: the union (an attempt is identified by its item, time and mode), in time order, then compacted.
 *   Mastery is computed from attempts, so merging them merges the evidence.
 * - lessons: first/last visit, read and completion times keep the earliest or latest as appropriate; bookmark
 *   and notes come from the copy visited more recently.
 * - exercises: the attempt count is the larger; the "last result" comes from the more recent copy.
 * - review schedule: the entry reviewed more recently wins, with the larger lapse count.
 * - placement results: the more recent result per lesson.
 * - interviews: the union by id; an interview's attempts and rounds are merged the same way.
 * - settings: this device's, unless it still has the defaults.
 *
 * Known limit: a merge cannot tell "deleted on one device" from "never existed there", so something removed
 * on one device (marking a lesson unread, clearing a placement, deleting an interview) can return after a
 * sync. Evidence is never lost, which is the safer side to err on.
 */
import {
  DEFAULT_DAILY_REVIEW_LIMIT,
  MAX_INTERVIEWS_KEPT,
  MAX_INTERVIEW_ATTEMPTS_KEPT,
  ProgressStateSchema,
  compactAttempts,
  type Attempt,
  type ExerciseState,
  type InterviewAttempt,
  type InterviewRoundAttempt,
  type LessonState,
  type MockInterview,
  type ProgressState,
  type ReviewEntry,
} from '../store/state';

/** ISO timestamps from toISOString() compare correctly as strings. */
const earliest = (a?: string, b?: string) =>
  a !== undefined && b !== undefined ? (a <= b ? a : b) : (a ?? b);
const latest = (a?: string, b?: string) => (a !== undefined && b !== undefined ? (a >= b ? a : b) : (a ?? b));
const optional = <K extends string, V>(key: K, value: V | undefined) =>
  (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };

function mergeLesson(a: LessonState, b: LessonState): LessonState {
  const aNewer = (a.lastVisitedAt ?? '') >= (b.lastVisitedAt ?? '');
  const winner = aNewer ? a : b;
  const other = aNewer ? b : a;
  return {
    ...optional('firstVisitedAt', earliest(a.firstVisitedAt, b.firstVisitedAt)),
    ...optional('lastVisitedAt', latest(a.lastVisitedAt, b.lastVisitedAt)),
    ...optional('readAt', earliest(a.readAt, b.readAt)),
    ...optional('completedAt', earliest(a.completedAt, b.completedAt)),
    bookmarked: winner.bookmarked,
    notes: winner.notes !== '' ? winner.notes : other.notes,
  };
}

function mergeExercise(a: ExerciseState, b: ExerciseState): ExerciseState {
  const w = (a.lastAt ?? '') >= (b.lastAt ?? '') ? a : b;
  return {
    hintsShown: Math.max(a.hintsShown, b.hintsShown),
    solutionShown: a.solutionShown || b.solutionShown,
    attempts: Math.max(a.attempts, b.attempts),
    ...optional('draft', a.draft ?? b.draft),
    ...optional('lastScore', w.lastScore ?? (w === a ? b : a).lastScore),
    ...optional('lastCredit', w.lastCredit ?? (w === a ? b : a).lastCredit),
    ...optional('lastAt', latest(a.lastAt, b.lastAt)),
    ...optional('lastResponse', w.lastResponse ?? (w === a ? b : a).lastResponse),
  };
}

function mergeReview(a: ReviewEntry, b: ReviewEntry): ReviewEntry {
  const aNewer =
    (a.lastReviewedAt ?? '') > (b.lastReviewedAt ?? '') ||
    ((a.lastReviewedAt ?? '') === (b.lastReviewedAt ?? '') && a.reviews >= b.reviews);
  const winner = aNewer ? a : b;
  return { ...winner, lapses: Math.max(a.lapses, b.lapses), reviews: Math.max(a.reviews, b.reviews) };
}

function mergeRecords<T>(
  a: Record<string, T>,
  b: Record<string, T>,
  combine: (x: T, y: T) => T,
): Record<string, T> {
  const result: Record<string, T> = { ...a };
  for (const [key, value] of Object.entries(b)) {
    result[key] = key in a ? combine(a[key] as T, value) : value;
  }
  return result;
}

const attemptId = (attempt: Attempt) => `${attempt.lessonId}/${attempt.itemId}/${attempt.at}/${attempt.mode}`;

function mergeAttempts(a: readonly Attempt[], b: readonly Attempt[]): Attempt[] {
  const byId = new Map<string, Attempt>();
  for (const attempt of [...a, ...b]) {
    const known = byId.get(attemptId(attempt));
    // The same attempt on both sides: keep the copy that still has its free-text response.
    if (!known || (known.response === undefined && attempt.response !== undefined)) {
      byId.set(attemptId(attempt), attempt);
    }
  }
  return [...byId.values()].sort((x, y) => x.at.localeCompare(y.at));
}

const answeredIn = (round: InterviewRoundAttempt) => Object.keys(round.answers).length;

function mergeRound(a: InterviewRoundAttempt, b: InterviewRoundAttempt): InterviewRoundAttempt {
  if (a.finishedAt !== undefined && b.finishedAt === undefined) return a;
  if (b.finishedAt !== undefined && a.finishedAt === undefined) return b;
  return answeredIn(b) > answeredIn(a) ? b : a;
}

function mergeInterviewAttempt(a: InterviewAttempt, b: InterviewAttempt): InterviewAttempt {
  return { startedAt: a.startedAt, rounds: mergeRecords(a.rounds, b.rounds, mergeRound) };
}

function mergeInterview(a: MockInterview, b: MockInterview): MockInterview {
  const byStart = new Map<string, InterviewAttempt>();
  for (const attempt of [...a.attempts, ...b.attempts]) {
    const known = byStart.get(attempt.startedAt);
    byStart.set(attempt.startedAt, known ? mergeInterviewAttempt(known, attempt) : attempt);
  }
  const attempts = [...byStart.values()]
    .sort((x, y) => x.startedAt.localeCompare(y.startedAt))
    .slice(-MAX_INTERVIEW_ATTEMPTS_KEPT);
  return { ...a, attempts };
}

function mergeInterviews(a: readonly MockInterview[], b: readonly MockInterview[]): MockInterview[] {
  const byId = new Map<string, MockInterview>();
  for (const interview of [...a, ...b]) {
    const known = byId.get(interview.id);
    byId.set(interview.id, known ? mergeInterview(known, interview) : interview);
  }
  return [...byId.values()]
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt))
    .slice(-MAX_INTERVIEWS_KEPT);
}

function mergeLastLesson(
  a: ProgressState,
  b: ProgressState,
  lessons: ProgressState['lessons'],
): string | undefined {
  if (a.lastLessonId === undefined || b.lastLessonId === undefined) return a.lastLessonId ?? b.lastLessonId;
  const visited = (id: string) => lessons[id]?.lastVisitedAt ?? '';
  return visited(a.lastLessonId) >= visited(b.lastLessonId) ? a.lastLessonId : b.lastLessonId;
}

/** Merges `local` (this device) with `remote` (the synced copy). The result is validated against the schema. */
export function mergeProgress(local: ProgressState, remote: ProgressState): ProgressState {
  const lessons = mergeRecords(local.lessons, remote.lessons, mergeLesson);
  const lastLessonId = mergeLastLesson(local, remote, lessons);
  const localIsDefault = local.settings.dailyReviewLimit === DEFAULT_DAILY_REVIEW_LIMIT;
  const merged = {
    version: local.version,
    ...optional('lastLessonId', lastLessonId),
    lessons,
    exercises: mergeRecords(local.exercises, remote.exercises, mergeExercise),
    reviews: mergeRecords(local.reviews, remote.reviews, mergeReview),
    attempts: compactAttempts(mergeAttempts(local.attempts, remote.attempts)),
    placements: mergeRecords(local.placements, remote.placements, (x, y) => (y.at > x.at ? y : x)),
    interviews: mergeInterviews(local.interviews, remote.interviews),
    settings: localIsDefault ? remote.settings : local.settings,
  };
  return ProgressStateSchema.parse(merged);
}

/** JSON with sorted keys, so two states with the same content compare equal whatever their key order. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export const sameProgress = (a: ProgressState, b: ProgressState) => stableStringify(a) === stableStringify(b);
