import { expect, test } from '@playwright/test';
import { checkWorkflow, type WorkflowFinding } from '../../exercises/ci/ci-workflow-check';

/** Joins lines, so that `${{ ... }}` needs no escaping in a template literal. */
const lines = (...text: string[]) => text.join('\n');

// The workflow from https://playwright.dev/docs/ci#on-pushpull_request (as documented on 2 December 2026).
const DOCS_WORKFLOW = lines(
  'name: Playwright Tests',
  'on:',
  '  push:',
  '    branches: [ main, master ]',
  '  pull_request:',
  '    branches: [ main, master ]',
  'jobs:',
  '  test:',
  '    runs-on: ubuntu-latest',
  '    steps:',
  '    - uses: actions/checkout@v6',
  '    - uses: actions/setup-node@v6',
  '      with:',
  '        node-version: lts/*',
  '    - name: Install dependencies',
  '      run: npm ci',
  '    - name: Install Playwright Browsers',
  '      run: npx playwright install --with-deps',
  '    - name: Run Playwright tests',
  '      run: npx playwright test',
  '    - uses: actions/upload-artifact@v5',
  '      if: ${{ !cancelled() }}',
  '      with:',
  '        name: playwright-report',
  '        path: playwright-report/',
  '        retention-days: 30',
);

// The container variant (same page): no upload step.
const DOCS_CONTAINER_WORKFLOW = lines(
  'name: Playwright Tests',
  'on:',
  '  push:',
  '    branches: [ main, master ]',
  'jobs:',
  '  playwright:',
  "    name: 'Playwright Tests'",
  '    runs-on: ubuntu-latest',
  '    container:',
  '      image: mcr.microsoft.com/playwright:v1.64.1-noble',
  '      options: --user 1001',
  '    steps:',
  '      - uses: actions/checkout@v6',
  '      - uses: actions/setup-node@v6',
  '        with:',
  '          node-version: lts/*',
  '      - name: Install dependencies',
  '        run: npm ci',
  '      - name: Run your tests',
  '        run: npx playwright test',
);

// The sharded workflow from https://playwright.dev/docs/test-sharding (two jobs; the merge job has its own upload).
const DOCS_SHARDED_WORKFLOW = lines(
  'name: Playwright Tests',
  'on:',
  '  push:',
  '    branches: [ main, master ]',
  'jobs:',
  '  playwright-tests:',
  '    runs-on: ubuntu-latest',
  '    strategy:',
  '      fail-fast: false',
  '      matrix:',
  '        shardIndex: [1, 2, 3, 4]',
  '        shardTotal: [4]',
  '    steps:',
  '    - uses: actions/checkout@v6',
  '    - uses: actions/setup-node@v6',
  '      with:',
  '        node-version: lts/*',
  '    - name: Install dependencies',
  '      run: npm ci',
  '    - name: Install Playwright browsers',
  '      run: npx playwright install --with-deps',
  '    - name: Run Playwright tests',
  '      run: npx playwright test --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}',
  '    - name: Upload blob report to GitHub Actions Artifacts',
  '      if: ${{ !cancelled() }}',
  '      uses: actions/upload-artifact@v5',
  '      with:',
  '        name: blob-report-${{ matrix.shardIndex }}',
  '        path: blob-report',
  '        retention-days: 1',
  '  merge-reports:',
  '    if: ${{ !cancelled() }}',
  '    needs: [playwright-tests]',
  '    runs-on: ubuntu-latest',
  '    steps:',
  '    - uses: actions/checkout@v6',
  '    - uses: actions/setup-node@v6',
  '      with:',
  '        node-version: lts/*',
  '    - name: Install dependencies',
  '      run: npm ci',
  '    - name: Download blob reports from GitHub Actions Artifacts',
  '      uses: actions/download-artifact@v5',
  '      with:',
  '        path: all-blob-reports',
  '        pattern: blob-report-*',
  '        merge-multiple: true',
  '    - name: Merge into HTML Report',
  '      run: npx playwright merge-reports --reporter html ./all-blob-reports',
  '    - name: Upload HTML report',
  '      uses: actions/upload-artifact@v5',
  '      with:',
  '        name: html-report--attempt-${{ github.run_attempt }}',
  '        path: playwright-report',
  '        retention-days: 14',
);

const rules = (findings: WorkflowFinding[]) => findings.map((finding) => finding.rule);
const failing = (findings: WorkflowFinding[]) =>
  findings.filter((finding) => !finding.ok).map((finding) => finding.rule);
const detail = (findings: WorkflowFinding[], rule: string) =>
  findings.find((finding) => finding.rule === rule)?.detail ?? '';

/** The docs workflow with one text replaced. */
const changed = (from: string, to: string, base = DOCS_WORKFLOW) => {
  expect(base).toContain(from);
  return base.replace(from, to);
};

test.describe('workflow checker', { tag: '@exercise' }, () => {
  test('returns the five findings in a fixed order', () => {
    expect(rules(checkWorkflow(DOCS_WORKFLOW))).toEqual([
      'pinned-actions',
      'browser-deps',
      'artifact-upload',
      'retention-days',
      'no-secret-echo',
    ]);
  });

  test('the documented workflows pass, except where they have no upload step', () => {
    expect(failing(checkWorkflow(DOCS_WORKFLOW))).toEqual([]);
    expect(failing(checkWorkflow(DOCS_SHARDED_WORKFLOW))).toEqual([]);
    // a pinned container replaces --with-deps, but the container example never uploads the report
    expect(failing(checkWorkflow(DOCS_CONTAINER_WORKFLOW))).toEqual(['artifact-upload']);
  });

  test.describe('pinned actions', () => {
    test('a floating branch or a missing version fails, and the finding names the line and the action', () => {
      const branch = checkWorkflow(changed('actions/checkout@v6', 'actions/checkout@main'));
      expect(failing(branch)).toEqual(['pinned-actions']);
      expect(detail(branch, 'pinned-actions')).toContain('line 11: actions/checkout@main');
      expect(failing(checkWorkflow(changed('actions/setup-node@v6', 'actions/setup-node')))).toEqual([
        'pinned-actions',
      ]);
      expect(failing(checkWorkflow(changed('actions/checkout@v6', 'actions/checkout@LATEST')))).toEqual([
        'pinned-actions',
      ]);
    });

    test('a tag or a commit SHA passes, with or without a comment or quotes; local actions are skipped', () => {
      const sha = 'a'.repeat(40);
      expect(
        failing(checkWorkflow(changed('actions/checkout@v6', `actions/checkout@${sha} # v6.0.0`))),
      ).toEqual([]);
      expect(
        failing(checkWorkflow(changed('uses: actions/checkout@v6', "uses: 'actions/checkout@v6'"))),
      ).toEqual([]);
      expect(
        failing(checkWorkflow(changed('uses: actions/checkout@v6', 'uses: ./.github/actions/prepare'))),
      ).toEqual([]);
    });
  });

  test.describe('browsers and dependencies', () => {
    test('without --with-deps or a pinned Playwright container the rule fails', () => {
      expect(
        failing(checkWorkflow(changed('npx playwright install --with-deps', 'npx playwright install'))),
      ).toEqual(['browser-deps']);
      const latest = changed(
        'mcr.microsoft.com/playwright:v1.64.1-noble',
        'mcr.microsoft.com/playwright:latest',
        DOCS_CONTAINER_WORKFLOW,
      );
      expect(failing(checkWorkflow(latest))).toContain('browser-deps');
      const untagged = changed(
        'mcr.microsoft.com/playwright:v1.64.1-noble',
        'mcr.microsoft.com/playwright',
        DOCS_CONTAINER_WORKFLOW,
      );
      expect(detail(checkWorkflow(untagged), 'browser-deps')).toContain('mcr.microsoft.com/playwright');
    });

    test('a commented-out install does not count', () => {
      const commented = changed(
        '      run: npx playwright install --with-deps',
        '      # run: npx playwright install --with-deps\n      run: npm ls',
      );
      expect(failing(checkWorkflow(commented))).toEqual(['browser-deps']);
    });
  });

  test.describe('artifact upload', () => {
    test('no upload step fails the upload rule but not the retention rule', () => {
      const withoutUpload = DOCS_WORKFLOW.split('\n').slice(0, 20).join('\n');
      expect(failing(checkWorkflow(withoutUpload))).toEqual(['artifact-upload']);
    });

    test('an upload step without if: ${{ !cancelled() }} fails, because it is skipped after a failed test', () => {
      const noIf = changed('      if: ${{ !cancelled() }}\n', '');
      const findings = checkWorkflow(noIf);
      expect(failing(findings)).toEqual(['artifact-upload']);
      expect(detail(findings, 'artifact-upload')).toContain('line 21');
      expect(failing(checkWorkflow(changed('if: ${{ !cancelled() }}', 'if: always()')))).toEqual([
        'artifact-upload',
      ]);
    });

    test('the condition must be on the upload step itself', () => {
      const elsewhere = changed('      if: ${{ !cancelled() }}\n', '').replace(
        '      run: npx playwright test\n',
        '      run: npx playwright test\n      if: ${{ !cancelled() }}\n',
      );
      expect(failing(checkWorkflow(elsewhere))).toEqual(['artifact-upload']);
    });

    test('an upload in a job that runs no tests needs no condition', () => {
      // the sharded workflow's merge-reports job uploads the HTML report with no `if` of its own
      expect(DOCS_SHARDED_WORKFLOW).toContain('name: Upload HTML report');
      expect(failing(checkWorkflow(DOCS_SHARDED_WORKFLOW))).toEqual([]);
      // ... but the upload in the job that runs the tests does
      const noIf = changed(
        '      if: ${{ !cancelled() }}\n      uses: actions/upload-artifact@v5',
        '      uses: actions/upload-artifact@v5',
        DOCS_SHARDED_WORKFLOW,
      );
      expect(failing(checkWorkflow(noIf))).toEqual(['artifact-upload']);
    });
  });

  test.describe('retention', () => {
    test('retention-days must be a whole number from 1 to 90', () => {
      expect(failing(checkWorkflow(changed('\n        retention-days: 30', '')))).toEqual(['retention-days']);
      for (const bad of ['0', '91', '1.5', '${{ vars.DAYS }}']) {
        expect(failing(checkWorkflow(changed('retention-days: 30', `retention-days: ${bad}`)))).toEqual([
          'retention-days',
        ]);
      }
      for (const good of ['1', '14', '90']) {
        expect(failing(checkWorkflow(changed('retention-days: 30', `retention-days: ${good}`)))).toEqual([]);
      }
    });

    test('every upload step is checked, not only the first', () => {
      const second = changed('retention-days: 14', 'retention-days: 120', DOCS_SHARDED_WORKFLOW);
      expect(failing(checkWorkflow(second))).toEqual(['retention-days']);
    });
  });

  test.describe('secrets', () => {
    const withStep = (...step: string[]) =>
      changed('    - name: Run Playwright tests\n', `${lines(...step)}\n    - name: Run Playwright tests\n`);

    test('a secret passed with env: is fine', () => {
      const env = withStep(
        '    - name: Smoke test the sandbox',
        '      run: npm run smoke',
        '      env:',
        '        SANDPAY_API_KEY: ${{ secrets.SANDPAY_API_KEY }}',
        '        QUOTED: "${{ secrets.OTHER }}"',
      );
      expect(failing(checkWorkflow(env))).toEqual([]);
    });

    test('echoing a secret, or writing it into a command, fails', () => {
      const echoed = withStep('    - run: echo ${{ secrets.SANDPAY_API_KEY }}');
      expect(failing(checkWorkflow(echoed))).toEqual(['no-secret-echo']);
      expect(detail(checkWorkflow(echoed), 'no-secret-echo')).toContain('line 19');

      const inCommand = withStep(
        '    - run: curl -H "Authorization: Bearer ${{ secrets.SANDPAY_API_KEY }}" https://api.sandpay.example/ping',
      );
      expect(failing(checkWorkflow(inCommand))).toEqual(['no-secret-echo']);
    });

    test('printing a secret variable fails; a comment about it does not', () => {
      expect(failing(checkWorkflow(withStep('    - run: echo "token is $SANDPAY_API_TOKEN"')))).toEqual([
        'no-secret-echo',
      ]);
      expect(failing(checkWorkflow(withStep('    - run: printf %s "${CLIENT_SECRET}"')))).toEqual([
        'no-secret-echo',
      ]);
      expect(failing(checkWorkflow(withStep('    # never: echo ${{ secrets.SANDPAY_API_KEY }}')))).toEqual(
        [],
      );
      expect(failing(checkWorkflow(withStep('    - run: echo "build $GITHUB_SHA"')))).toEqual([]);
    });
  });

  test('several problems are reported together', () => {
    const bad = lines(
      'jobs:',
      '  test:',
      '    steps:',
      '      - uses: actions/checkout@main',
      '      - run: npx playwright install',
      '      - run: npx playwright test',
      '      - uses: actions/upload-artifact@v4',
      '        with:',
      '          path: playwright-report/',
    );
    expect(failing(checkWorkflow(bad))).toEqual([
      'pinned-actions',
      'browser-deps',
      'artifact-upload',
      'retention-days',
    ]);
  });
});
