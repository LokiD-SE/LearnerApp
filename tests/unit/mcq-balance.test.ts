import { describe, expect, it } from 'vitest';
import { realIndex } from './helpers';

/**
 * Test-wise learners pick the longest option, or the one that looks different. A content audit (docs/AUDIT.md)
 * found the correct option was the unique longest in 79% of single-answer multiple-choice questions (chance with
 * four options is 25%). Option order is shuffled at render time, which removes the position cue, but length is a
 * property of the text, so the bank was rebalanced and these tests keep it that way.
 *
 * Both directions are checked: tightening every correct option only swaps "longest" for "shortest" (two batches
 * of the rebalance did exactly that, at up to 51%).
 *
 * `node scripts/mcq-length-report.mjs <lesson.yaml>` lists the offending questions of a lesson.
 */
const BANK_CEILING = 0.25;
const LESSON_CEILING = 0.35;
/** Smaller lessons are too small for a share to mean much (1 of 3 is 33%). */
const MIN_QUESTIONS = 5;

const index = realIndex();
const byLesson = new Map<
  string,
  { id: string; options: { id: string; text: string }[]; correct: string }[]
>();
for (const lesson of index.lessons.values()) {
  const list = [...lesson.exercises, ...lesson.placement].flatMap((q) =>
    q.type === 'mcq' && q.correct.length === 1
      ? [{ id: q.id, options: q.options, correct: q.correct[0]! }]
      : [],
  );
  byLesson.set(lesson.id, list);
}
const questions = [...byLesson.values()].flat();

type Question = (typeof questions)[number];
const lengths = (q: Question) => q.options.map((o) => o.text.length);
const correctLength = (q: Question) => q.options.find((o) => o.id === q.correct)!.text.length;
// a tie is not a cue
const isUniqueLongest = (q: Question) => {
  const longest = Math.max(...lengths(q));
  return lengths(q).filter((n) => n === longest).length === 1 && correctLength(q) === longest;
};
const isUniqueShortest = (q: Question) => {
  const shortest = Math.min(...lengths(q));
  return lengths(q).filter((n) => n === shortest).length === 1 && correctLength(q) === shortest;
};
const share = (list: Question[], test: (q: Question) => boolean) =>
  list.length === 0 ? 0 : list.filter(test).length / list.length;

describe('multiple-choice answer length', () => {
  it('has a large bank to measure', () => {
    expect(questions.length).toBeGreaterThan(1500);
  });

  it(`has the correct option as the unique longest in at most ${BANK_CEILING * 100}% of questions`, () => {
    expect(share(questions, isUniqueLongest)).toBeLessThanOrEqual(BANK_CEILING);
  });

  it(`has the correct option as the unique shortest in at most ${BANK_CEILING * 100}% of questions`, () => {
    expect(share(questions, isUniqueShortest)).toBeLessThanOrEqual(BANK_CEILING);
  });

  it(`keeps every lesson of ${MIN_QUESTIONS}+ questions at or under ${LESSON_CEILING * 100}% on both cues`, () => {
    const offenders = [...byLesson.entries()]
      .filter(([, qs]) => qs.length >= MIN_QUESTIONS)
      .map(([lesson, qs]) => ({
        lesson,
        longest: share(qs, isUniqueLongest),
        shortest: share(qs, isUniqueShortest),
      }))
      .filter((r) => r.longest > LESSON_CEILING || r.shortest > LESSON_CEILING)
      .map(
        (r) =>
          `${r.lesson} (longest ${Math.round(r.longest * 100)}%, shortest ${Math.round(r.shortest * 100)}%)`,
      );
    expect(offenders).toEqual([]);
  });
});
