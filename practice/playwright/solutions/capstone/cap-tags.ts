// Reference solution - one scoring function, one tagging function, and every selection derived from them,
// so the plan has a single source of truth. Validation sits in riskScore: every other function calls it.
import type { PlannedTest } from '../../support/cap-test-plan';

const SMOKE_FROM_RISK = 12;
const SLOW_SECONDS = 5;

const isScale = (value: number) => Number.isInteger(value) && value >= 1 && value <= 5;

export function riskScore(test: PlannedTest): number {
  if (!isScale(test.likelihood) || !isScale(test.impact))
    throw new RangeError(
      `${test.id}: likelihood and impact must be whole numbers from 1 to 5, got ${test.likelihood} and ${test.impact}`,
    );
  return test.likelihood * test.impact;
}

export function tagsFor(test: PlannedTest): string[] {
  const score = riskScore(test);
  if (!test.automate) return [];
  const slow = test.seconds > SLOW_SECONDS;
  return [
    ...(score >= SMOKE_FROM_RISK && !slow ? ['@smoke'] : []),
    '@regression',
    `@${test.area}`,
    ...(slow ? ['@slow'] : []),
  ];
}

/** Highest score first; Array.prototype.sort is stable, so ties keep plan order. */
const byRiskDescending = (a: { score: number }, b: { score: number }) => b.score - a.score;

export function runSelection(plan: PlannedTest[], run: 'smoke' | 'regression'): string[] {
  return plan
    .filter((test) => tagsFor(test).includes(`@${run}`))
    .map((test) => ({ id: test.id, score: riskScore(test) }))
    .sort(byRiskDescending)
    .map((entry) => entry.id);
}

export function needsAnOwner(plan: PlannedTest[]): string[] {
  return plan
    .filter((test) => !test.automate && (riskScore(test) >= SMOKE_FROM_RISK || test.mandatory))
    .map((test) => ({ id: test.id, score: riskScore(test) }))
    .sort(byRiskDescending)
    .map((entry) => entry.id);
}
