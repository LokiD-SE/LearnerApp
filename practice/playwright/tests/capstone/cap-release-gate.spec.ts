import { expect, test } from '@playwright/test';
import { releaseGate, type GateThresholds } from '../../exercises/capstone/cap-release-gate';

// Hand-built reports in the shape of Playwright's JSON reporter (only the fields the gate may need).
type Status = 'expected' | 'unexpected' | 'flaky' | 'skipped';
const spec = (title: string, statuses: Status[], tags: string[] = []) => ({
  title,
  ok: !statuses.includes('unexpected'),
  tags,
  tests: statuses.map((status) => ({ status, projectName: 'regression', results: [] })),
});
const file = (title: string, specs: ReturnType<typeof spec>[], suites: unknown[] = []) => ({
  title,
  file: title,
  specs,
  suites,
});
const report = (suites: unknown[], errors: unknown[] = []) => ({ stats: {}, errors, suites });

const limits: GateThresholds = { maxFailed: 0, maxFlaky: 1, minPassed: 3 };

test.describe('release gate', { tag: '@exercise' }, () => {
  test('counts every test, including nested suites and one entry per project', () => {
    const result = releaseGate(
      report([
        file(
          'cap-a.spec.ts',
          [spec('PAY-01 pays', ['expected', 'expected'])],
          [file('inner', [spec('CAT-02 retries', ['flaky']), spec('PAY-04 settles', ['skipped'])])],
        ),
        file('cap-b.spec.ts', [spec('API-01 contract', ['expected'])]),
      ]),
      { maxFailed: 0, maxFlaky: 5, minPassed: 1 },
    );
    expect(result).toMatchObject({ passed: 3, failed: 0, flaky: 1, skipped: 1 });
  });

  test('GO when failures, flaky tests and passes are all within the limits', () => {
    const result = releaseGate(
      report([
        file('a', [spec('PAY-01', ['expected']), spec('CAT-01', ['expected']), spec('CAT-02', ['flaky'])]),
      ]),
      limits,
    );
    expect(result.decision).toBe('GO');
    expect(result.reasons).toEqual([]);
  });

  test('a failure over the limit is NO-GO and says how many', () => {
    const result = releaseGate(
      report([
        file('a', [
          spec('A', ['expected']),
          spec('B', ['expected']),
          spec('C', ['expected']),
          spec('D', ['unexpected']),
          spec('E', ['unexpected']),
        ]),
      ]),
      { maxFailed: 1, maxFlaky: 1, minPassed: 3 },
    );
    expect(result.decision).toBe('NO-GO');
    expect(result.reasons).toEqual(['2 failed (limit 1)']);
  });

  test('too many flaky tests is NO-GO even when nothing failed', () => {
    const result = releaseGate(
      report([
        file('a', [
          spec('A', ['expected']),
          spec('B', ['flaky']),
          spec('C', ['flaky']),
          spec('D', ['expected']),
        ]),
      ]),
      limits,
    );
    expect(result.decision).toBe('NO-GO');
    expect(result.reasons).toEqual(['2 flaky (limit 1)']);
  });

  test('a failed smoke test blocks the release whatever the thresholds allow', () => {
    const result = releaseGate(
      report([
        file('a', [
          spec('PAY-01 pays', ['unexpected'], ['smoke', 'regression']),
          spec('B', ['expected']),
          spec('C', ['expected']),
          spec('D', ['expected']),
        ]),
      ]),
      { maxFailed: 10, maxFlaky: 10, minPassed: 1 },
    );
    expect(result.decision).toBe('NO-GO');
    expect(result.reasons).toEqual(['smoke failure: PAY-01 pays']);
  });

  test('tags are recognised with or without the @', () => {
    const result = releaseGate(report([file('a', [spec('PAY-01', ['unexpected'], ['@smoke'])])]), {
      maxFailed: 5,
      maxFlaky: 5,
      minPassed: 0,
    });
    expect(result.reasons).toEqual(['smoke failure: PAY-01']);
  });

  test('a run where nothing ran is NO-GO, even if everything was skipped', () => {
    expect(releaseGate(report([]), limits).reasons).toEqual(['no tests ran']);
    const skipped = releaseGate(
      report([file('a', [spec('A', ['skipped']), spec('B', ['skipped'])])]),
      limits,
    );
    expect(skipped).toMatchObject({ decision: 'NO-GO', skipped: 2, reasons: ['no tests ran'] });
  });

  test('a suite that shrank below the minimum is NO-GO', () => {
    const result = releaseGate(
      report([file('a', [spec('A', ['expected']), spec('B', ['expected'])])]),
      limits,
    );
    expect(result.reasons).toEqual(['only 2 passed (minimum 3)']);
  });

  test('errors in the run are NO-GO, listed first, next to the other reasons', () => {
    const result = releaseGate(
      report(
        [file('a', [spec('PAY-01', ['unexpected'], ['smoke'])])],
        [{ message: 'globalTimeout exceeded' }],
      ),
      { maxFailed: 0, maxFlaky: 0, minPassed: 0 },
    );
    expect(result.reasons).toEqual(['run errors: 1', 'smoke failure: PAY-01', '1 failed (limit 0)']);
  });

  test('something that is not a Playwright report is an error, not a GO', () => {
    expect(() => releaseGate(null, limits)).toThrow(TypeError);
    expect(() => releaseGate({ stats: {} }, limits)).toThrow(/not a Playwright JSON report/);
    expect(() => releaseGate('{}', limits)).toThrow(TypeError);
  });
});
