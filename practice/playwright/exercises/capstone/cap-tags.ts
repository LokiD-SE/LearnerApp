// Exercise - from a risk-based test list to run tags.
//
// Lesson: "Capstone suite and Playwright mock interview". Tests: tests/capstone/cap-tags.spec.ts
// Run: npx playwright test tests/capstone/cap-tags.spec.ts
//
// The plan (support/cap-test-plan.ts) lists every test with its likelihood and impact on 1-5 scales, how
// long it takes and whether it is automated. Turn it into the tags that decide which run a test belongs to.
import type { PlannedTest } from '../../support/cap-test-plan';

/** Risk level = likelihood x impact. Throws a RangeError naming the test if either is not an integer from 1 to 5. */
export function riskScore(test: PlannedTest): number {
  throw new Error('TODO');
}

/**
 * The tags for one test, in this order, for use as `test(title, { tag: tagsFor(plan) }, ...)`:
 *   "@smoke"        automated, risk level 12 or more, and not slow
 *   "@regression"   every automated test (smoke tests belong to the regression run too)
 *   "@<area>"       the test's area, for example "@payments"
 *   "@slow"         the test takes more than 5 seconds
 * A test that is not automated gets no tags at all.
 */
export function tagsFor(test: PlannedTest): string[] {
  throw new Error('TODO');
}

/**
 * The ids of the tests a run executes: every test whose tags include "@smoke" or "@regression". Highest
 * risk level first, so the most important failures show up first; ties in plan order.
 */
export function runSelection(plan: PlannedTest[], run: 'smoke' | 'regression'): string[] {
  throw new Error('TODO');
}

/**
 * The tests that are not automated but cannot be left to chance: risk level 12 or more, or mandatory. Someone
 * must own each one (a manual check, monitoring or a signed acceptance). Highest risk level first.
 */
export function needsAnOwner(plan: PlannedTest[]): string[] {
  throw new Error('TODO');
}
