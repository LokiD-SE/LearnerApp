// Lists the quarantined tests in a Playwright JSON report and fails when a quarantine has no ticket and
// expiry date, or has expired. Usage: node support/ci-quarantine-check.mjs report.json [--today=YYYY-MM-DD]
// A quarantined test carries an annotation { type: 'quarantine', description: 'PAY-1234 until 2026-12-16' }.
import { readFileSync } from 'node:fs';

const [file, ...options] = process.argv.slice(2);
const today =
  options.find((option) => option.startsWith('--today='))?.slice('--today='.length) ??
  new Date().toISOString().slice(0, 10);
const report = JSON.parse(readFileSync(file, 'utf8'));
let problems = 0;

function walk(suite, path) {
  const here = suite.title ? [...path, suite.title] : path;
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests) {
      const quarantine = test.annotations.find((annotation) => annotation.type === 'quarantine');
      if (!quarantine) continue;
      const name = [...here, spec.title].join(' > ');
      const match = /^([A-Z]+-\d+) until (\d{4}-\d{2}-\d{2})$/.exec(quarantine.description ?? '');
      if (!match) {
        console.log(`INVALID  ${name}: the description must be "TICKET until YYYY-MM-DD"`);
        problems += 1;
      } else if (match[2] < today) {
        console.log(`EXPIRED  ${name}: ${match[1]} expired on ${match[2]}`);
        problems += 1;
      } else {
        console.log(`ok       ${name}: ${match[1]} until ${match[2]}`);
      }
    }
  }
  for (const child of suite.suites ?? []) walk(child, here);
}

for (const suite of report.suites) walk(suite, []);
process.exit(problems === 0 ? 0 : 1);
