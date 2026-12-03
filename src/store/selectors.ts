/**
 * Read-only views of progress joined with content: lesson status, concept mastery,
 * the review queue and weak areas. Pure functions, so they are unit-tested directly.
 */
import type { ContentIndex, LessonRef } from '../content/validate';
import type { Exercise, LearningPath, Lesson, RecallCard } from '../content/schema';
import { conceptMastery, type ConceptItem, type ConceptMastery, type Evidence } from '../domain/mastery';
import { interleave, isDue } from '../domain/srs';
import { exerciseOf, isLessonComplete, itemKey, type ProgressState, type ReviewEntry } from './state';

export type LessonStatus =
  'planned' | 'not-started' | 'in-progress' | 'tested-out' | 'completed' | 'mastered';

export const LESSON_STATUS_LABEL: Record<LessonStatus, string> = {
  planned: 'Planned',
  'not-started': 'Not started',
  'in-progress': 'In progress',
  'tested-out': 'Tested out',
  completed: 'Completed',
  mastered: 'Mastered',
};

export function conceptItems(lesson: Lesson, conceptId: string): ConceptItem[] {
  return [
    ...lesson.exercises
      .filter((exercise) => exercise.concept === conceptId)
      .map((exercise) => ({
        key: itemKey(lesson.id, exercise.id),
        skill: exercise.skill,
        choice: exercise.type === 'mcq',
      })),
    ...lesson.recall
      .filter((card) => card.concept === conceptId)
      .map((card) => ({ key: itemKey(lesson.id, card.id), skill: 'recall' as const })),
  ];
}

export function evidenceFor(state: ProgressState, conceptId: string): Evidence[] {
  return state.attempts
    .filter((attempt) => attempt.concept === conceptId)
    .map((attempt) => ({
      key: itemKey(attempt.lessonId, attempt.itemId),
      skill: attempt.skill,
      credit: attempt.credit,
      selfAssessed: attempt.selfAssessed,
      mode: attempt.mode,
      at: attempt.at,
      firstTry: attempt.firstTry,
    }));
}

export function masteryOf(lesson: Lesson, conceptId: string, state: ProgressState): ConceptMastery {
  return conceptMastery(conceptItems(lesson, conceptId), evidenceFor(state, conceptId));
}

export function lessonStatus(index: ContentIndex, state: ProgressState, lessonId: string): LessonStatus {
  const lesson = index.lessons.get(lessonId);
  if (!lesson) return 'planned';
  const progress = state.lessons[lessonId];
  const attempted = lesson.exercises.some((e) => exerciseOf(state, itemKey(lesson.id, e.id)).attempts > 0);
  if (isLessonComplete(state, lesson)) {
    const allMastered = lesson.concepts.every((c) => masteryOf(lesson, c.id, state).level === 'mastered');
    return allMastered ? 'mastered' : 'completed';
  }
  // Working through a lesson (completed, above) outranks having tested out of it.
  if (state.placements[lessonId]?.result === 'tested-out') return 'tested-out';
  if (progress?.readAt || progress?.lastVisitedAt || attempted) return 'in-progress';
  return 'not-started';
}

export interface LessonProgressSummary {
  status: LessonStatus;
  requiredAttempted: number;
  requiredTotal: number;
  read: boolean;
}

export function lessonProgress(
  index: ContentIndex,
  state: ProgressState,
  lessonId: string,
): LessonProgressSummary {
  const lesson = index.lessons.get(lessonId);
  const required = lesson?.exercises.filter((e) => e.required) ?? [];
  return {
    status: lessonStatus(index, state, lessonId),
    requiredAttempted: required.filter((e) => exerciseOf(state, itemKey(lessonId, e.id)).attempts > 0).length,
    requiredTotal: required.length,
    read: Boolean(state.lessons[lessonId]?.readAt),
  };
}

export type ReviewItem =
  | (ReviewEntry & { key: string; lesson: Lesson; kind: 'exercise'; exercise: Exercise })
  | (ReviewEntry & { key: string; lesson: Lesson; kind: 'recall'; card: RecallCard });

/** Scheduled items whose lesson and item still exist in the current content. */
export function scheduledItems(index: ContentIndex, state: ProgressState): ReviewItem[] {
  const items: ReviewItem[] = [];
  for (const [key, entry] of Object.entries(state.reviews)) {
    const lesson = index.lessons.get(entry.lessonId);
    if (!lesson) continue;
    if (entry.kind === 'exercise') {
      const exercise = lesson.exercises.find((e) => e.id === entry.itemId);
      if (exercise) items.push({ ...entry, key, lesson, kind: 'exercise', exercise });
    } else {
      const card = lesson.recall.find((c) => c.id === entry.itemId);
      if (card) items.push({ ...entry, key, lesson, kind: 'recall', card });
    }
  }
  return items;
}

/** Due items, interleaved across concepts so similar ideas have to be told apart. */
export function dueReviews(index: ContentIndex, state: ProgressState, now: Date): ReviewItem[] {
  return interleave(scheduledItems(index, state).filter((item) => isDue(item, now)));
}

const sameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Items reviewed for the first time in a review session today (local day) - what the daily limit counts. */
export function reviewedToday(state: ProgressState, now: Date): number {
  const keys = new Set<string>();
  for (let i = state.attempts.length - 1; i >= 0; i -= 1) {
    const attempt = state.attempts[i]!;
    const at = new Date(attempt.at);
    if (!sameLocalDay(at, now)) {
      if (at < now) break; // attempts are in time order: everything earlier is another day
      continue;
    }
    if (attempt.mode === 'review' && attempt.firstTry) keys.add(itemKey(attempt.lessonId, attempt.itemId));
  }
  return keys.size;
}

/**
 * Due items in the order they should be reviewed under a daily limit: items the learner has just
 * forgotten (back in box 1 after a lapse) first, then the longest overdue.
 */
export function prioritiseDue(items: readonly ReviewItem[]): ReviewItem[] {
  const lapsed = (item: ReviewItem) => (item.lapses > 0 && item.box <= 1 ? 0 : 1);
  return [...items].sort((a, b) => lapsed(a) - lapsed(b) || a.due.localeCompare(b.due));
}

export interface ReviewPlan {
  /** the daily limit; 0 = none */
  limit: number;
  reviewedToday: number;
  /** everything due now */
  dueTotal: number;
  /** today's session: the most important due items within the limit, interleaved across concepts */
  session: ReviewItem[];
  /** due now but held back until tomorrow by the limit */
  held: number;
}

/**
 * What to review now. With a daily limit, only as many items as are left of today's allowance (plus
 * `extra`, when the learner chooses to do more), most important first; the rest wait for tomorrow
 * instead of becoming a wall of due items.
 */
export function reviewPlan(index: ContentIndex, state: ProgressState, now: Date, extra = 0): ReviewPlan {
  const limit = state.settings.dailyReviewLimit;
  const due = scheduledItems(index, state).filter((item) => isDue(item, now));
  const done = reviewedToday(state, now);
  const allowance = limit === 0 ? due.length : Math.max(0, limit - done) + Math.max(0, extra);
  const chosen = prioritiseDue(due).slice(0, allowance);
  return {
    limit,
    reviewedToday: done,
    dueTotal: due.length,
    session: interleave(chosen),
    held: due.length - chosen.length,
  };
}

/** Items becoming due on each of the next `days` local days; day 0 also counts everything overdue. */
export function dueForecast(index: ContentIndex, state: ProgressState, now: Date, days = 7): number[] {
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const counts = Array.from({ length: days }, () => 0);
  for (const item of scheduledItems(index, state)) {
    const due = new Date(item.due);
    const day = Math.floor((due.getTime() - startOfDay.getTime()) / (24 * 60 * 60 * 1000));
    if (day < days) counts[Math.max(0, day)]! += 1;
  }
  return counts;
}

export function nextDueDate(index: ContentIndex, state: ProgressState, now: Date): Date | undefined {
  const upcoming = scheduledItems(index, state)
    .filter((item) => !isDue(item, now))
    .map((item) => Date.parse(item.due))
    .sort((a, b) => a - b);
  return upcoming.length ? new Date(upcoming[0]!) : undefined;
}

export interface ConceptRow {
  conceptId: string;
  name: string;
  lesson: Lesson;
  mastery: ConceptMastery;
}

export function conceptRows(index: ContentIndex, state: ProgressState): ConceptRow[] {
  const rows: ConceptRow[] = [];
  for (const lesson of index.lessons.values()) {
    for (const concept of lesson.concepts) {
      rows.push({
        conceptId: concept.id,
        name: concept.name,
        lesson,
        mastery: masteryOf(lesson, concept.id, state),
      });
    }
  }
  return rows;
}

/** Concepts with evidence that is not yet strong, weakest first. */
export function weakConcepts(index: ContentIndex, state: ProgressState): ConceptRow[] {
  return conceptRows(index, state)
    .filter((row) => row.mastery.level === 'attempted' || row.mastery.level === 'practising')
    .sort((a, b) => a.mastery.score - b.mastery.score);
}

export interface PathProgress {
  total: number;
  /** lessons in the path that are published */
  ready: number;
  /** published lessons completed or mastered */
  completed: number;
  /** published lessons skipped through placement (and not since completed) */
  testedOut: number;
  /** the first published lesson in path order that is neither completed nor tested out */
  next: LessonRef | undefined;
}

/** Progress along a learning path, in the path's own order. */
export function pathProgress(index: ContentIndex, state: ProgressState, path: LearningPath): PathProgress {
  const refs = path.lessons.map((id) => index.refs.get(id)).filter((ref): ref is LessonRef => Boolean(ref));
  const ready = refs.filter((ref) => !ref.planned);
  const status = (id: string) => lessonStatus(index, state, id);
  const done = (id: string) => ['completed', 'mastered'].includes(status(id));
  return {
    total: refs.length,
    ready: ready.length,
    completed: ready.filter((ref) => done(ref.id)).length,
    testedOut: ready.filter((ref) => status(ref.id) === 'tested-out').length,
    next: ready.find((ref) => !done(ref.id) && status(ref.id) !== 'tested-out'),
  };
}

export interface PlacementItem {
  lesson: Lesson;
  question: Lesson['placement'][number];
}

/** The placement questions for a learning path (in path order) or for one lesson. */
export function placementItems(
  index: ContentIndex,
  scope: { kind: 'path' | 'lesson'; id: string },
): PlacementItem[] {
  const lessonIds =
    scope.kind === 'lesson'
      ? [scope.id]
      : (index.curriculum.paths.find((p) => p.id === scope.id)?.lessons ?? []);
  return lessonIds.flatMap((id) => {
    const lesson = index.lessons.get(id);
    return lesson ? lesson.placement.map((question) => ({ lesson, question })) : [];
  });
}

/** Minutes of study left in these lessons: published ones not yet completed, mastered or tested out. */
export function minutesLeft(index: ContentIndex, state: ProgressState, refs: Iterable<LessonRef>): number {
  let minutes = 0;
  for (const ref of refs) {
    const lesson = index.lessons.get(ref.id);
    if (!lesson) continue;
    const status = lessonStatus(index, state, ref.id);
    if (status !== 'completed' && status !== 'mastered' && status !== 'tested-out')
      minutes += lesson.estimatedMinutes;
  }
  return minutes;
}
