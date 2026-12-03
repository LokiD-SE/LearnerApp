// Test helper for the configuration exercises: runs `playwright test --list --reporter=json` in a child
// process and returns what Playwright would run - project, file, title, tags and annotations - without
// running a single test. Used by tests/config/*.spec.ts; not part of any exercise.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ListedTest {
  project: string;
  /** File path relative to the config's test directory, for example `checkout.spec.ts`. */
  file: string;
  title: string;
  /** Tags without the leading @. */
  tags: string[];
  /** `skipped` for test.skip and test.fixme declarations, otherwise `passed`. */
  status: string;
  annotations: { type: string; description?: string }[];
}

interface JsonSpec {
  file: string;
  title: string;
  tags?: string[];
  tests: {
    projectName: string;
    expectedStatus: string;
    annotations: { type: string; description?: string }[];
  }[];
}
interface JsonSuite {
  specs?: JsonSpec[];
  suites?: JsonSuite[];
}

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');

/** Variables a parent Playwright run sets, plus the ones the exercises read: a child must not inherit them. */
const NOT_INHERITED =
  /^(PW_TEST_.*|PLAYWRIGHT_TEST|TEST_WORKER_INDEX|TEST_PARALLEL_INDEX|FORCE_COLOR|DEBUG_COLORS|CI|SUITE|SHOP_URL|SHOP_PORT)$/;

/**
 * Lists the tests a configuration selects.
 * @param config  path to a config file, relative to practice/playwright
 * @param env     the environment variables the child run sees (CI, SUITE, ...)
 * @param args    extra command-line arguments, for example ['--grep', '@smoke']
 */
export function listTests(
  config: string,
  env: Record<string, string> = {},
  args: string[] = [],
): ListedTest[] {
  const childEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !NOT_INHERITED.test(key)),
  );
  const run = spawnSync(process.execPath, [cli, 'test', '-c', config, '--list', '--reporter=json', ...args], {
    cwd: projectRoot,
    env: { ...childEnv, SHOP_URL: 'http://127.0.0.1:9/', ...env },
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (run.status !== 0) {
    throw new Error(
      `playwright --list failed (exit ${run.status}):\n${run.stderr || run.stdout}`.slice(0, 2000),
    );
  }
  const report = JSON.parse(run.stdout) as { suites: JsonSuite[] };
  const found: ListedTest[] = [];
  const walk = (suite: JsonSuite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests) {
        found.push({
          project: t.projectName,
          file: spec.file,
          title: spec.title,
          tags: spec.tags ?? [],
          status: t.expectedStatus,
          annotations: t.annotations.map(({ type, description }) => ({ type, description })),
        });
      }
    }
    suite.suites?.forEach(walk);
  };
  report.suites.forEach(walk);
  return found;
}
