// Exercise - a release gate over Playwright's JSON report.
//
// Lesson: "Capstone suite and Playwright mock interview". Tests: tests/capstone/cap-release-gate.spec.ts
// Run: npx playwright test tests/capstone/cap-release-gate.spec.ts
//
// The JSON reporter (reporter: [['json', { outputFile }]]) writes one object:
//   { stats: {...}, errors: [...], suites: [ { title, file, specs: [ { title, tags, tests: [ ... ] } ], suites?: [ ...nested ] } ] }
// A spec has one entry in `tests` per project it ran in, and each test has a `status`:
//   "expected"    ran as expected (a pass)        "unexpected"  failed, after every retry
//   "flaky"       failed, then passed on a retry  "skipped"     did not run
// `spec.tags` lists the tags without the "@" ("smoke"). Count the tests by walking the suites - do not
// trust `stats` alone - and decide GO or NO-GO against the thresholds.

export interface GateThresholds {
  /** The most failed tests a GO allows. */
  maxFailed: number;
  /** The most flaky tests a GO allows. */
  maxFlaky: number;
  /** At least this many tests must have passed (flaky ones count), so a suite that quietly shrank cannot pass. */
  minPassed: number;
}

export interface GateResult {
  decision: 'GO' | 'NO-GO';
  passed: number;
  failed: number;
  flaky: number;
  skipped: number;
  /** Why the decision is NO-GO, one sentence each, in the order of the rules below. Empty for GO. */
  reasons: string[];
}

/**
 * Decides GO or NO-GO. Reasons are added in this order, with exactly this wording:
 *   `run errors: ${n}`                      when report.errors is not empty
 *   `no tests ran`                          when no test passed, failed or was flaky (skipped ones do not count)
 *   `smoke failure: ${spec.title}`          for every failed test whose spec has the tag smoke
 *   `${failed} failed (limit ${maxFailed})` when failed > maxFailed
 *   `${flaky} flaky (limit ${maxFlaky})`    when flaky > maxFlaky
 *   `only ${n} passed (minimum ${minPassed})`  when something ran but passed + flaky < minPassed
 * Throws a TypeError, "not a Playwright JSON report", when `report` has no `suites` array.
 */
export function releaseGate(report: unknown, thresholds: GateThresholds): GateResult {
  throw new Error('TODO');
}
