import { describe, expect, it } from 'vitest';
import { conceptMastery, type ConceptItem, type Evidence } from '../../src/domain/mastery';
import {
  dueForecast,
  prioritiseDue,
  reviewedToday,
  reviewPlan,
  scheduledItems,
} from '../../src/store/selectors';
import {
  DEFAULT_DAILY_REVIEW_LIMIT,
  MAX_ATTEMPTS_KEPT,
  RESPONSES_KEPT_FOR,
  compactAttempts,
  emptyState,
  itemKey,
  setDailyReviewLimit,
  type Attempt,
  type ProgressState,
} from '../../src/store/state';
import { parseProgress } from '../../src/store/storage';
import { at, days, realIndex } from './helpers';

const index = realIndex();
const now = at('2026-11-10T12:00:00.000Z');
const dayMs = days(1);

/** A state with `count` recall cards scheduled, all due, each a day apart in how overdue they are. */
function stateWithDue(count: number, extra: Partial<ProgressState> = {}): ProgressState {
  const reviews: ProgressState['reviews'] = {};
  let made = 0;
  for (const lesson of index.lessons.values()) {
    for (const card of lesson.recall) {
      if (made >= count) break;
      reviews[itemKey(lesson.id, card.id)] = {
        lessonId: lesson.id,
        itemId: card.id,
        kind: 'recall',
        concept: card.concept,
        box: 2,
        // earlier items are more overdue
        due: new Date(now.getTime() - (count - made) * 60_000).toISOString(),
        reviews: 1,
        lapses: 0,
      };
      made += 1;
    }
  }
  expect(made).toBe(count);
  return { ...emptyState(), reviews, ...extra };
}

const reviewAttempt = (key: string, when: Date, extra: Partial<Attempt> = {}): Attempt => {
  const [lessonId, itemId] = key.split('/') as [string, string];
  return {
    lessonId,
    itemId,
    kind: 'recall',
    concept: 'c',
    skill: 'recall',
    score: 1,
    credit: 1,
    hintsUsed: 0,
    selfAssessed: true,
    firstTry: true,
    mode: 'review',
    at: when.toISOString(),
    ...extra,
  };
};

describe('settings', () => {
  it('default to 30 reviews a day, including for progress saved before the setting existed', () => {
    expect(emptyState().settings.dailyReviewLimit).toBe(DEFAULT_DAILY_REVIEW_LIMIT);
    const old = { version: 1, lessons: {}, exercises: {}, reviews: {}, attempts: [] };
    const parsed = parseProgress(JSON.stringify(old));
    expect(parsed.ok && parsed.state.settings.dailyReviewLimit).toBe(30);
  });

  it('accepts the offered limits and rejects nonsense', () => {
    expect(setDailyReviewLimit(emptyState(), 50).settings.dailyReviewLimit).toBe(50);
    expect(setDailyReviewLimit(emptyState(), 0).settings.dailyReviewLimit).toBe(0);
    expect(setDailyReviewLimit(emptyState(), -4).settings.dailyReviewLimit).toBe(30);
    expect(setDailyReviewLimit(emptyState(), 2.5).settings.dailyReviewLimit).toBe(30);
  });
});

describe('reviewPlan', () => {
  it('holds back what is over the daily limit, so a backlog is not a wall', () => {
    const state = stateWithDue(80);
    const plan = reviewPlan(index, state, now);
    expect(plan.dueTotal).toBe(80);
    expect(plan.session).toHaveLength(30);
    expect(plan.held).toBe(50);
  });

  it('puts the longest overdue first', () => {
    const state = stateWithDue(80);
    const plan = reviewPlan(index, state, now);
    const chosen = new Set(plan.session.map((item) => item.key));
    const oldest = prioritiseDue(scheduledItems(index, state)).slice(0, 30);
    expect(oldest.every((item) => chosen.has(item.key))).toBe(true);
  });

  it('reviews forgotten items before merely overdue ones', () => {
    const state = stateWithDue(80);
    const [lapsedKey] = Object.keys(state.reviews).slice(-1);
    state.reviews[lapsedKey!] = { ...state.reviews[lapsedKey!]!, box: 1, lapses: 2 };
    const plan = reviewPlan(index, state, now);
    expect(plan.session.map((item) => item.key)).toContain(lapsedKey);
    expect(prioritiseDue(scheduledItems(index, state))[0]!.key).toBe(lapsedKey);
  });

  it("counts today's first-try reviews against the limit", () => {
    const base = stateWithDue(80);
    const keys = Object.keys(base.reviews).slice(0, 10);
    const attempts = keys.map((key, i) => reviewAttempt(key, new Date(now.getTime() - i * 60_000)));
    const plan = reviewPlan(index, { ...base, attempts }, now);
    expect(reviewedToday({ ...base, attempts }, now)).toBe(10);
    expect(plan.session).toHaveLength(20);
  });

  it('does not count retries, lesson answers or another day', () => {
    const base = stateWithDue(5);
    const [key] = Object.keys(base.reviews);
    const attempts = [
      reviewAttempt(key!, now, { firstTry: false }),
      reviewAttempt(key!, now, { mode: 'lesson' }),
      reviewAttempt(key!, new Date(now.getTime() - 2 * dayMs)),
    ];
    expect(reviewedToday({ ...base, attempts }, now)).toBe(0);
  });

  it('lets the learner carry on with an extra allowance once the limit is reached', () => {
    const base = stateWithDue(100);
    const done = Object.keys(base.reviews)
      .slice(0, 30)
      .map((key) => reviewAttempt(key, now));
    const state = { ...base, attempts: done };
    expect(reviewPlan(index, state, now).session).toHaveLength(0);
    expect(reviewPlan(index, state, now).held).toBe(100);
    expect(reviewPlan(index, state, now, 30).session).toHaveLength(30);
  });

  it('has no limit when set to 0', () => {
    const state = setDailyReviewLimit(stateWithDue(80), 0);
    const plan = reviewPlan(index, state, now);
    expect(plan.session).toHaveLength(80);
    expect(plan.held).toBe(0);
  });

  it('interleaves the chosen items across concepts', () => {
    const plan = reviewPlan(index, stateWithDue(60), now);
    const concepts = plan.session.map((item) => item.concept);
    let adjacentSame = 0;
    for (let i = 1; i < concepts.length; i += 1) if (concepts[i] === concepts[i - 1]) adjacentSame += 1;
    expect(adjacentSame).toBeLessThan(concepts.length / 3);
  });
});

describe('dueForecast', () => {
  it('counts overdue and today in day 0 and spreads later items over the next days', () => {
    const state = stateWithDue(6);
    const keys = Object.keys(state.reviews);
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    state.reviews[keys[0]!] = {
      ...state.reviews[keys[0]!]!,
      due: new Date(start.getTime() - 3 * dayMs).toISOString(),
    };
    state.reviews[keys[1]!] = {
      ...state.reviews[keys[1]!]!,
      due: new Date(start.getTime() + dayMs + 3_600_000).toISOString(),
    };
    state.reviews[keys[2]!] = {
      ...state.reviews[keys[2]!]!,
      due: new Date(start.getTime() + 3 * dayMs + 3_600_000).toISOString(),
    };
    state.reviews[keys[3]!] = {
      ...state.reviews[keys[3]!]!,
      due: new Date(start.getTime() + 20 * dayMs).toISOString(),
    };
    const forecast = dueForecast(index, state, now, 7);
    expect(forecast).toHaveLength(7);
    expect(forecast[0]).toBe(3); // overdue + the two untouched ones
    expect(forecast[1]).toBe(1);
    expect(forecast[3]).toBe(1);
    expect(forecast.reduce((a, b) => a + b, 0)).toBe(5); // the one 20 days out is beyond the window
  });
});

describe('compactAttempts', () => {
  const concept: ConceptItem[] = [
    { key: 'l/a', skill: 'application' },
    { key: 'l/b', skill: 'recall' },
  ];
  const toEvidence = (attempts: readonly Attempt[]): Evidence[] =>
    attempts
      .filter((a) => a.concept === 'k')
      .map((a) => ({
        key: itemKey(a.lessonId, a.itemId),
        skill: a.skill,
        credit: a.credit,
        selfAssessed: a.selfAssessed,
        mode: a.mode,
        at: a.at,
        firstTry: a.firstTry,
      }));
  const mk = (lessonId: string, itemId: string, when: Date, extra: Partial<Attempt> = {}): Attempt => ({
    lessonId,
    itemId,
    kind: 'exercise',
    concept: 'k',
    skill: itemId === 'a' ? 'application' : 'recall',
    score: 1,
    credit: 1,
    hintsUsed: 0,
    selfAssessed: false,
    firstTry: true,
    mode: 'lesson',
    at: when.toISOString(),
    ...extra,
  });

  /** Early evidence for one concept, then plenty of unrelated later attempts. */
  const history = () => {
    const t0 = at('2026-01-05T09:00:00.000Z');
    const early = [
      mk('l', 'a', t0),
      mk('l', 'b', new Date(t0.getTime() + 1000)),
      mk('l', 'a', new Date(t0.getTime() + 3 * dayMs), { mode: 'review' }), // the retention proof
    ];
    const noise = Array.from({ length: MAX_ATTEMPTS_KEPT + 300 }, (_, i) =>
      mk('noise', `n${i % 50}`, new Date(t0.getTime() + 5 * dayMs + i * 60_000), {
        concept: 'other',
        response: 'x'.repeat(20),
      }),
    );
    return [...early, ...noise];
  };

  it('leaves a short log unchanged', () => {
    const attempts = history().slice(0, 50);
    expect(compactAttempts(attempts)).toEqual(attempts);
  });

  it('keeps the log within the cap', () => {
    expect(compactAttempts(history()).length).toBeLessThanOrEqual(MAX_ATTEMPTS_KEPT);
  });

  it('does not change what mastery says when old attempts are dropped', () => {
    const all = history();
    const compacted = compactAttempts(all);
    const before = conceptMastery(concept, toEvidence(all));
    const after = conceptMastery(concept, toEvidence(compacted));
    expect(before.level).toBe('mastered');
    expect(after).toEqual(before);
    // a plain "keep the newest 2000" would have lost all of it
    const naive = conceptMastery(concept, toEvidence(all.slice(-MAX_ATTEMPTS_KEPT)));
    expect(naive.level).toBe('not-started');
  });

  it('keeps the attempts in time order and trims old free-text responses', () => {
    const compacted = compactAttempts(history());
    const times = compacted.map((a) => a.at);
    expect([...times].sort()).toEqual(times);
    const withResponse = compacted.filter((a) => a.response !== undefined).length;
    expect(withResponse).toBeLessThanOrEqual(RESPONSES_KEPT_FOR);
    expect(compacted.at(-1)!.response).toBe('x'.repeat(20));
  });
});
