import { expect, test } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runDemo } from '../../support/ci-run';

const reporter = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../exercises/ci/ci-summary-reporter.ts',
);

// each test starts the Playwright CLI on the demo suite in a temporary folder
test.describe.configure({ timeout: 90_000 });

test.describe('custom summary reporter', { tag: '@exercise' }, () => {
  test('prints one line per test in file order, with the final outcome and the attempts', () => {
    const run = runDemo(['--retries=1', `--reporter=${reporter}`]);
    try {
      expect(run.stdout.trim().split('\n')).toEqual([
        'PASSED  ci-demo.spec.ts > checkout > creates a PENDING order @smoke',
        'PASSED  ci-demo.spec.ts > checkout > refund of a settled order is accepted @smoke',
        'FLAKY   ci-demo.spec.ts > checkout > 3-D Secure challenge completes @quarantine (2 attempts)',
        'PASSED  ci-demo.spec.ts > settlement > lists the settlement batches @smoke',
        'FAILED  ci-demo.spec.ts > settlement > ledger total equals the settlement report (2 attempts)',
        'SKIPPED ci-demo.spec.ts > settlement > partial capture of a split order',
        'SUMMARY passed=3 failed=1 flaky=1 skipped=1',
      ]);
      // the reporter does not change the verdict: one test failed every attempt, so the run fails
      expect(run.status).toBe(1);
    } finally {
      run.cleanup();
    }
  });

  test('without retries the flaky test is simply failed', () => {
    const run = runDemo([`--reporter=${reporter}`]);
    try {
      const lines = run.stdout.trim().split('\n');
      expect(lines).toContain(
        'FAILED  ci-demo.spec.ts > checkout > 3-D Secure challenge completes @quarantine',
      );
      expect(lines.at(-1)).toBe('SUMMARY passed=3 failed=2 flaky=0 skipped=1');
    } finally {
      run.cleanup();
    }
  });

  test('only the selected tests are reported, and a passing run exits with 0', () => {
    const run = runDemo(['--grep', '@smoke', `--reporter=${reporter}`]);
    try {
      expect(run.stdout.trim().split('\n')).toEqual([
        'PASSED  ci-demo.spec.ts > checkout > creates a PENDING order @smoke',
        'PASSED  ci-demo.spec.ts > checkout > refund of a settled order is accepted @smoke',
        'PASSED  ci-demo.spec.ts > settlement > lists the settlement batches @smoke',
        'SUMMARY passed=3 failed=0 flaky=0 skipped=0',
      ]);
      expect(run.status).toBe(0);
    } finally {
      run.cleanup();
    }
  });

  test('failOnFlaky turns a run with a flaky test into a failed run', () => {
    const only = ['--grep', '3-D Secure', '--retries=1'];
    const tolerant = runDemo(only, { reporter: { file: reporter } });
    const strict = runDemo(only, { reporter: { file: reporter, options: { failOnFlaky: true } } });
    try {
      for (const run of [tolerant, strict]) {
        expect(run.stdout.trim().split('\n')).toEqual([
          'FLAKY   ci-demo.spec.ts > checkout > 3-D Secure challenge completes @quarantine (2 attempts)',
          'SUMMARY passed=0 failed=0 flaky=1 skipped=0',
        ]);
      }
      expect(tolerant.status).toBe(0);
      expect(strict.status).toBe(1);
    } finally {
      tolerant.cleanup();
      strict.cleanup();
    }
  });
});
