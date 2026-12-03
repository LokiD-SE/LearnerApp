// Reference solution - see exercises/ci/ci-summary-reporter.ts.
import type { FullConfig, FullResult, Reporter, Suite } from '@playwright/test/reporter';

export interface SummaryReporterOptions {
  failOnFlaky?: boolean;
}

const LABELS = {
  expected: 'PASSED',
  unexpected: 'FAILED',
  flaky: 'FLAKY',
  skipped: 'SKIPPED',
} as const;

export default class SummaryReporter implements Reporter {
  private suite?: Suite;

  constructor(private readonly options: SummaryReporterOptions = {}) {}

  onBegin(_config: FullConfig, suite: Suite): void {
    this.suite = suite;
  }

  async onEnd(_result: FullResult): Promise<{ status: FullResult['status'] } | undefined> {
    const counts = { expected: 0, unexpected: 0, flaky: 0, skipped: 0 };
    for (const test of this.suite?.allTests() ?? []) {
      // the final outcome of the test, after retries - not the status of one attempt
      const outcome = test.outcome();
      counts[outcome] += 1;
      const name = test.titlePath().slice(2).join(' > ');
      const attempts = test.results.length > 1 ? ` (${test.results.length} attempts)` : '';
      console.log(`${LABELS[outcome].padEnd(7)} ${name}${attempts}`);
    }
    console.log(
      `SUMMARY passed=${counts.expected} failed=${counts.unexpected} flaky=${counts.flaky} skipped=${counts.skipped}`,
    );
    // a reporter may change the status of the run, and with it the exit code
    return this.options.failOnFlaky && counts.flaky > 0 ? { status: 'failed' } : undefined;
  }
}
