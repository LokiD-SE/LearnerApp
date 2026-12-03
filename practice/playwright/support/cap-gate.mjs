// The release gate as a command, for a CI step after the test run:
//   node support/cap-gate.mjs <report.json> [--max-failed 0] [--max-flaky 1] [--min-passed 10] [--impl exercises|solutions]
// Exit code 0 for GO, 1 for NO-GO, 2 when the report cannot be read. --impl picks whose releaseGate to use
// (default: yours, in exercises/). Node runs the TypeScript directly (type stripping), so no build step.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? fallback : args[at + 1];
};
const reportPath = args.find((arg, i) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!reportPath) {
  console.error(
    'usage: node support/cap-gate.mjs <report.json> [--max-failed n] [--max-flaky n] [--min-passed n]',
  );
  process.exit(2);
}

const impl = option('impl', 'exercises');
const { releaseGate } = await import(
  pathToFileURL(resolve(import.meta.dirname, '..', impl, 'capstone', 'cap-release-gate.ts')).href
);
const thresholds = {
  maxFailed: Number(option('max-failed', 0)),
  maxFlaky: Number(option('max-flaky', 1)),
  minPassed: Number(option('min-passed', 10)),
};

let result;
try {
  result = releaseGate(JSON.parse(readFileSync(reportPath, 'utf8')), thresholds);
} catch (error) {
  console.error(`release gate: cannot read ${reportPath}: ${error.message}`);
  process.exit(2);
}
console.log(`release gate: ${result.decision}`);
console.log(
  `  passed ${result.passed}, failed ${result.failed}, flaky ${result.flaky}, skipped ${result.skipped}`,
);
console.log(
  `  limits: failed <= ${thresholds.maxFailed}, flaky <= ${thresholds.maxFlaky}, passed >= ${thresholds.minPassed}`,
);
for (const reason of result.reasons) console.log(`  - ${reason}`);
process.exit(result.decision === 'GO' ? 0 : 1);
