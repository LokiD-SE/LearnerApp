import { expect, test } from '@playwright/test';
import { summariseReport } from '../../exercises/ci/ci-flaky-report';
import { runDemo } from '../../support/ci-run';

type Status = 'expected' | 'unexpected' | 'flaky' | 'skipped';

/** One entry of a spec's `tests`: one project, one test, one result per attempt (durations in ms). */
const test_ = (status: Status, durations: number[], projectName = 'chromium') => ({
  projectName,
  status,
  results: durations.map((duration) => ({ duration, status: 'passed' })),
});

/** A report shaped like the JSON reporter's output, built by hand so the numbers are exact. */
const report = {
  errors: [],
  suites: [
    {
      title: 'cart.spec.ts',
      specs: [{ title: 'adds a product', tests: [test_('expected', [300])] }],
      suites: [
        {
          title: 'checkout',
          specs: [
            { title: 'pays with a saved card', tests: [test_('flaky', [900, 1100])] },
            {
              title: 'refunds a settled order',
              tests: [test_('unexpected', [500, 500]), test_('unexpected', [450], 'webkit')],
            },
            { title: 'is not available yet', tests: [test_('skipped', [0])] },
          ],
          suites: [
            {
              title: '3-D Secure',
              specs: [
                { title: 'challenge completes', tests: [test_('flaky', [200, 800])] },
                { title: 'challenge is abandoned', tests: [test_('expected', [2000])] },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'login.spec.ts',
      specs: [{ title: 'signs in', tests: [test_('expected', [2000])] }],
      suites: [],
    },
  ],
};

test.describe('summarising a JSON report', { tag: '@exercise' }, () => {
  test('lists the flaky tests by full name, sorted', () => {
    expect(summariseReport(report, 3).flaky).toEqual([
      '[chromium] › cart.spec.ts › checkout › 3-D Secure › challenge completes',
      '[chromium] › cart.spec.ts › checkout › pays with a saved card',
    ]);
  });

  test('lists the failed tests - one per project - sorted', () => {
    expect(summariseReport(report, 3).failed).toEqual([
      '[chromium] › cart.spec.ts › checkout › refunds a settled order',
      '[webkit] › cart.spec.ts › checkout › refunds a settled order',
    ]);
  });

  test('the slowest tests add up every attempt, slowest first, ties by name, skipped excluded', () => {
    expect(summariseReport(report, 4).slowest).toEqual([
      {
        name: '[chromium] › cart.spec.ts › checkout › 3-D Secure › challenge is abandoned',
        durationMs: 2000,
      },
      { name: '[chromium] › cart.spec.ts › checkout › pays with a saved card', durationMs: 2000 },
      { name: '[chromium] › login.spec.ts › signs in', durationMs: 2000 },
      // 1000 ms twice (200 + 800, and 500 + 500): the name decides
      { name: '[chromium] › cart.spec.ts › checkout › 3-D Secure › challenge completes', durationMs: 1000 },
    ]);
  });

  test('asking for more tests than there are returns them all, and zero returns none', () => {
    const everything = summariseReport(report, 100).slowest;
    expect(everything).toHaveLength(7);
    expect(everything.some((slow) => slow.name.includes('is not available yet'))).toBe(false);
    expect(summariseReport(report, 0).slowest).toEqual([]);
  });

  test('a report without projects, tests or errors is empty', () => {
    expect(summariseReport({ suites: [], errors: [] }, 5)).toEqual({
      failed: [],
      flaky: [],
      slowest: [],
      errorCount: 0,
    });
    const noProject = {
      suites: [
        {
          title: 'a.spec.ts',
          specs: [{ title: 'x', tests: [{ status: 'flaky', results: [{ duration: 5 }] }] }],
        },
      ],
    };
    expect(summariseReport(noProject, 1).flaky).toEqual(['a.spec.ts › x']);
  });

  test('counts the top-level errors of the run', () => {
    const broken = {
      suites: [],
      errors: [{ message: 'SyntaxError: ...' }, { message: 'Error: No tests found' }],
    };
    expect(summariseReport(broken, 3).errorCount).toBe(2);
  });

  test.describe('a real report', () => {
    test.describe.configure({ timeout: 90_000 });

    test('from the demo suite run with --retries=1', () => {
      const run = runDemo(['--retries=1', '--reporter=json']);
      try {
        const summary = summariseReport(JSON.parse(run.stdout), 10);
        expect(summary.flaky).toEqual([
          '[demo] › ci-demo.spec.ts › checkout › 3-D Secure challenge completes @quarantine',
        ]);
        expect(summary.failed).toEqual([
          '[demo] › ci-demo.spec.ts › settlement › ledger total equals the settlement report',
        ]);
        expect(summary.errorCount).toBe(0);
        // five tests ran (one was skipped); the order is by duration, whatever this machine's speed
        const durations = summary.slowest.map((slow) => slow.durationMs);
        expect(durations).toHaveLength(5);
        expect(durations).toEqual([...durations].sort((a, b) => b - a));
      } finally {
        run.cleanup();
      }
    });
  });
});
