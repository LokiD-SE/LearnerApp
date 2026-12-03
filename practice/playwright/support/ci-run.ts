// Helper for the "Playwright in CI" exercises: runs the six-test demo suite (ci-demo.spec.ts) with the real
// Playwright CLI in a throw-away folder, so reports, blobs and test-results never touch the outer run.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(here, '..');
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');

export interface DemoRun {
  /** The exit code of `npx playwright test` (null if it was killed by a signal). */
  status: number | null;
  stdout: string;
  stderr: string;
  /** The working folder of the run: blob-report/, playwright-report/ and test-results/ appear here. */
  dir: string;
  /** Reads a file the run wrote, relative to `dir`. */
  read(file: string): string;
  /** Deletes the working folder. */
  cleanup(): void;
}

export interface DemoOptions {
  /** Added to a clean environment: Playwright and colour variables of the outer run are removed. Set `CI: '1'` to run as CI does. */
  env?: Record<string, string>;
  /** A custom reporter file (absolute path) and the options its constructor receives - only a config file can pass options. */
  reporter?: { file: string; options?: Record<string, unknown> };
}

/** Runs `playwright test -c ci-demo.config.ts <args>` against a copy of the demo suite. */
export function runDemo(args: string[], { env = {}, reporter }: DemoOptions = {}): DemoRun {
  const dir = mkdtempSync(join(tmpdir(), 'learnerapp-ci-demo-'));
  for (const file of ['ci-demo.config.ts', 'ci-demo.spec.ts']) cpSync(join(here, file), join(dir, file));
  symlinkSync(
    join(projectRoot, 'node_modules'),
    join(dir, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue;
    if (['CI', 'FORCE_COLOR', 'NO_COLOR', 'TEST_WORKER_INDEX'].includes(key)) continue;
    if (key.startsWith('PW_') || key.startsWith('PLAYWRIGHT_') || key.startsWith('TEST_PARALLEL')) continue;
    clean[key] = value;
  }
  let config = 'ci-demo.config.ts';
  if (reporter) {
    config = 'ci-run.config.ts';
    writeFileSync(
      join(dir, config),
      `import { defineConfig } from '@playwright/test';
import base from './ci-demo.config';
export default defineConfig({ ...base, reporter: [[${JSON.stringify(reporter.file)}, ${JSON.stringify(reporter.options ?? {})}]] });
`,
    );
  }
  const result = spawnSync(process.execPath, [cli, 'test', '-c', config, ...args], {
    cwd: dir,
    env: { ...clean, ...env },
    encoding: 'utf8',
    timeout: 120_000,
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    dir,
    read: (file) => readFileSync(join(dir, file), 'utf8'),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
