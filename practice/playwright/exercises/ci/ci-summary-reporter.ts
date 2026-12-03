// Exercise - a custom Playwright reporter.
//
// Lesson: "Playwright in CI: reporters, artifacts and merged reports". Tests: tests/ci/ci-summary-reporter.spec.ts
// Run: npx playwright test tests/ci/ci-summary-reporter.spec.ts
//
// Write a reporter that prints ONE line per test when the run ends, then one summary line. The tests run it with
//   npx playwright test --reporter=<this file>
// against a small suite (support/ci-demo.spec.ts) and compare the output. The exact format is:
//
//   PASSED  <file> > <describe> > <title>
//   FLAKY   <file> > <describe> > <title> (2 attempts)      <- "(N attempts)" only when the test ran more than once
//   FAILED  ...                                              <- the label is padded to 7 characters, then a space
//   SKIPPED ...
//   SUMMARY passed=3 failed=1 flaky=1 skipped=1
//
// Tests appear in the order of the files, once each, with their FINAL outcome. Hints for the API:
//   test.outcome() is 'expected' | 'unexpected' | 'flaky' | 'skipped'; test.results has one entry per attempt;
//   test.titlePath() starts with '' (root) and the project name, then the file and the describe titles.
// Option failOnFlaky: when true and any test is flaky, onEnd returns { status: 'failed' } so the run exits with
// an error even though every test eventually passed.
import type { FullConfig, FullResult, Reporter, Suite } from '@playwright/test/reporter';

export interface SummaryReporterOptions {
  failOnFlaky?: boolean;
}

export default class SummaryReporter implements Reporter {
  constructor(private readonly options: SummaryReporterOptions = {}) {}

  onBegin(_config: FullConfig, _suite: Suite): void {
    // TODO: keep the root suite - its allTests() are the tests of this run
  }

  async onEnd(_result: FullResult): Promise<{ status: FullResult['status'] } | undefined> {
    // TODO: print one line per test and then the SUMMARY line; return { status: 'failed' } when options.failOnFlaky
    // is set and a test was flaky
    console.log('TODO');
    return undefined;
  }
}
