// Reference solution - counts come from the tests themselves (stats can disagree with a filtered or merged
// report), the smoke rule does not depend on the thresholds, and every reason is one sentence a person can
// act on. A report that cannot be read is an error, never a quiet GO.
export interface GateThresholds {
  maxFailed: number;
  maxFlaky: number;
  minPassed: number;
}

export interface GateResult {
  decision: 'GO' | 'NO-GO';
  passed: number;
  failed: number;
  flaky: number;
  skipped: number;
  reasons: string[];
}

interface ReportTest {
  status?: string;
}
interface ReportSpec {
  title?: string;
  tags?: string[];
  tests?: ReportTest[];
}
interface ReportSuite {
  specs?: ReportSpec[];
  suites?: ReportSuite[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function* specsOf(suites: ReportSuite[]): Generator<ReportSpec> {
  for (const suite of suites) {
    yield* suite.specs ?? [];
    yield* specsOf(suite.suites ?? []);
  }
}

export function releaseGate(report: unknown, thresholds: GateThresholds): GateResult {
  if (!isRecord(report) || !Array.isArray(report.suites)) throw new TypeError('not a Playwright JSON report');

  const counts = { passed: 0, failed: 0, flaky: 0, skipped: 0 };
  const smokeFailures: string[] = [];
  for (const spec of specsOf(report.suites as ReportSuite[])) {
    const isSmoke = (spec.tags ?? []).some((tag) => tag.replace(/^@/, '') === 'smoke');
    for (const test of spec.tests ?? []) {
      if (test.status === 'expected') counts.passed += 1;
      else if (test.status === 'flaky') counts.flaky += 1;
      else if (test.status === 'skipped') counts.skipped += 1;
      else if (test.status === 'unexpected') {
        counts.failed += 1;
        if (isSmoke) smokeFailures.push(`smoke failure: ${spec.title}`);
      }
    }
  }

  const reasons: string[] = [];
  const runErrors = Array.isArray(report.errors) ? report.errors.length : 0;
  if (runErrors > 0) reasons.push(`run errors: ${runErrors}`);
  const ran = counts.passed + counts.failed + counts.flaky;
  if (ran === 0) reasons.push('no tests ran');
  reasons.push(...smokeFailures);
  if (counts.failed > thresholds.maxFailed)
    reasons.push(`${counts.failed} failed (limit ${thresholds.maxFailed})`);
  if (counts.flaky > thresholds.maxFlaky)
    reasons.push(`${counts.flaky} flaky (limit ${thresholds.maxFlaky})`);
  const passing = counts.passed + counts.flaky;
  if (ran > 0 && passing < thresholds.minPassed)
    reasons.push(`only ${passing} passed (minimum ${thresholds.minPassed})`);

  return { decision: reasons.length === 0 ? 'GO' : 'NO-GO', ...counts, reasons };
}
