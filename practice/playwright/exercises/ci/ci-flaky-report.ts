// Exercise - read a Playwright JSON report.
//
// Lesson: "Playwright in CI: reporters, artifacts and merged reports". Tests: tests/ci/ci-flaky-report.spec.ts
// Run: npx playwright test tests/ci/ci-flaky-report.spec.ts
//
// `npx playwright test --reporter=json` prints an object { config, suites, errors, stats }. Suites nest (a file
// is a suite, a test.describe is a child suite); a suite's `specs` are the test() calls; each spec has `tests`
// (one per project), and each test has a `status` ('expected' | 'unexpected' | 'flaky' | 'skipped') and
// `results` (one per attempt, each with a `duration` in milliseconds).
//
// Implement summariseReport(report, slowestCount):
//   - name of a test: its project in brackets (omitted when projectName is empty or missing), then the suite
//     titles from the file down, then the spec title, all joined with ' › ' - for example
//       '[chromium] › cart.spec.ts › checkout › pays with a saved card'
//   - failed: names of tests whose status is 'unexpected'; flaky: names of tests whose status is 'flaky'
//     (both sorted by name, plain string comparison)
//   - durationMs of a test: the sum of the durations of ALL its attempts (what the job paid for)
//   - slowest: the slowestCount tests with the largest durationMs, slowest first, ties by name; skipped tests
//     are not included
//   - errorCount: the number of entries in the report's top-level `errors` (a syntax error or "No tests
//     found" fails the run without any failed test)
export interface SlowTest {
  name: string;
  durationMs: number;
}

export interface ReportSummary {
  failed: string[];
  flaky: string[];
  slowest: SlowTest[];
  errorCount: number;
}

export function summariseReport(report: unknown, slowestCount: number): ReportSummary {
  // TODO: walk report.suites and fill in the summary
  return { failed: [], flaky: [], slowest: [], errorCount: 0 };
}
