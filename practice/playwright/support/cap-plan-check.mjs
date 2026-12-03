// Checks that the suite and the risk-based plan agree: for each run (smoke, regression) the test ids that
// Playwright would run (npx playwright test --list) must be the ids the plan selects. Run from practice/playwright:
//   node support/cap-plan-check.mjs [--impl exercises|solutions]
// Exit code 0 when they agree, 1 when they differ. Titles must start with the plan id, for example "PAY-02 ...".
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const impl = process.argv.includes('--impl') ? process.argv[process.argv.indexOf('--impl') + 1] : 'exercises';
const root = resolve(import.meta.dirname, '..');
const { runSelection } = await import(pathToFileURL(resolve(root, impl, 'capstone', 'cap-tags.ts')).href);
const { shopPlan } = await import(pathToFileURL(resolve(root, 'support', 'cap-test-plan.ts')).href);

const idsInSuite = (project) => {
  const listed = spawnSync(
    'npx',
    [
      'playwright',
      'test',
      '-c',
      'support/cap.config.ts',
      '--list',
      '--reporter=json',
      `--project=${project}`,
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  const ids = new Set();
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      const id = spec.title.match(/^([A-Z0-9]+-\d+) /)?.[1];
      if (id) ids.add(id);
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of JSON.parse(listed.stdout).suites) walk(suite);
  return ids;
};

let agree = true;
for (const run of ['smoke', 'regression']) {
  const planned = new Set(runSelection(shopPlan, run));
  const inSuite = idsInSuite(run);
  const missing = [...planned].filter((id) => !inSuite.has(id));
  const extra = [...inSuite].filter((id) => !planned.has(id));
  const verdict = missing.length || extra.length ? 'DIFFER' : 'agree';
  console.log(`${run}: plan ${planned.size}, suite ${inSuite.size} - ${verdict}`);
  if (missing.length) console.log(`  in the plan but not tagged @${run} in the suite: ${missing.join(', ')}`);
  if (extra.length)
    console.log(`  tagged @${run} in the suite but not selected by the plan: ${extra.join(', ')}`);
  if (verdict === 'DIFFER') agree = false;
}
process.exit(agree ? 0 : 1);
