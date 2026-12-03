import { describe, expect, it } from 'vitest';
import { shuffledOptions } from '../../src/ui/components/ExerciseCard';
import { itemKey } from '../../src/store/state';
import { realIndex } from './helpers';

const options = [
  { id: 'a', text: 'A' },
  { id: 'b', text: 'B' },
  { id: 'c', text: 'C' },
  { id: 'd', text: 'D' },
];

describe('shuffledOptions', () => {
  it('keeps every option exactly once', () => {
    const shuffled = shuffledOptions(options, 'x');
    expect(shuffled.map((o) => o.id).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('is stable for a seed, so options do not jump while a question is open', () => {
    expect(shuffledOptions(options, 'same')).toEqual(shuffledOptions(options, 'same'));
  });

  it('changes with the seed, so a position cannot be memorised across attempts', () => {
    const orders = new Set(
      Array.from({ length: 30 }, (_, i) =>
        shuffledOptions(options, `lesson/q#${i}.0`)
          .map((o) => o.id)
          .join(''),
      ),
    );
    expect(orders.size).toBeGreaterThan(8);
  });

  it('does not mutate its input', () => {
    const copy = options.map((o) => ({ ...o }));
    shuffledOptions(options, 'y');
    expect(options).toEqual(copy);
  });
});

/**
 * The content lists the correct option first (97% of single-answer questions), so the order shown
 * decides how well "always pick the first option" scores. This simulates that strategy on the real
 * lesson and placement questions.
 */
describe('always picking the first shown option', () => {
  const index = realIndex();
  const questions: { seed: string; options: { id: string }[]; correct: string }[] = [];
  for (const lesson of index.lessons.values()) {
    for (const exercise of lesson.exercises) {
      if (exercise.type === 'mcq' && exercise.correct.length === 1) {
        questions.push({
          seed: `${itemKey(lesson.id, exercise.id)}#0.0`,
          options: exercise.options,
          correct: exercise.correct[0]!,
        });
      }
    }
    for (const question of lesson.placement) {
      if (question.type === 'mcq' && question.correct.length === 1) {
        questions.push({
          seed: `placement-${lesson.id}-${question.id}@1`,
          options: question.options,
          correct: question.correct[0]!,
        });
      }
    }
  }

  it('has a large bank of single-answer questions to test against', () => {
    expect(questions.length).toBeGreaterThan(1500);
  });

  it('scores about chance, not about 100%', () => {
    const hits = questions.filter((q) => shuffledOptions(q.options, q.seed)[0]!.id === q.correct).length;
    const rate = hits / questions.length;
    // Four options mostly (a few have five or six): chance is a little under 25%.
    expect(rate).toBeGreaterThan(0.18);
    expect(rate).toBeLessThan(0.3);
  });
});
