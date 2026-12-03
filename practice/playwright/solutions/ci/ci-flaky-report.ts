// Reference solution - see exercises/ci/ci-flaky-report.ts.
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

// only the parts of the JSON report this function reads
interface JsonTest {
  projectName?: string;
  status?: string;
  results?: { duration?: number }[];
}
interface JsonSuite {
  title?: string;
  specs?: { title: string; tests?: JsonTest[] }[];
  suites?: JsonSuite[];
}
interface JsonReport {
  suites?: JsonSuite[];
  errors?: unknown[];
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function summariseReport(report: unknown, slowestCount: number): ReportSummary {
  const { suites = [], errors = [] } = report as JsonReport;
  const failed: string[] = [];
  const flaky: string[] = [];
  const timed: SlowTest[] = [];

  const walk = (suite: JsonSuite, path: string[]): void => {
    const here = suite.title ? [...path, suite.title] : path;
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const project = test.projectName ? `[${test.projectName}] › ` : '';
        const name = project + [...here, spec.title].join(' › ');
        if (test.status === 'unexpected') failed.push(name);
        if (test.status === 'flaky') flaky.push(name);
        if (test.status !== 'skipped') {
          const durationMs = (test.results ?? []).reduce((sum, result) => sum + (result.duration ?? 0), 0);
          timed.push({ name, durationMs });
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child, here);
  };
  for (const suite of suites) walk(suite, []);

  timed.sort((a, b) => b.durationMs - a.durationMs || byName(a.name, b.name));
  return {
    failed: failed.sort(byName),
    flaky: flaky.sort(byName),
    slowest: timed.slice(0, Math.max(0, slowestCount)),
    errorCount: errors.length,
  };
}
