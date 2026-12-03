// Exercise - check a GitHub Actions workflow for the CI practices of the lesson, with plain text checks.
//
// Lesson: "Playwright in CI: reporters, artifacts and merged reports". Tests: tests/ci/ci-workflow-check.spec.ts
// Run: npx playwright test tests/ci/ci-workflow-check.spec.ts
//
// There is no YAML library here: read the workflow text line by line. Ignore blank lines and lines whose first
// character (after indentation) is '#'. Return exactly five findings, in this order, each { rule, ok, detail }:
//
//  1. 'pinned-actions'   every `uses: owner/repo@ref` (also `- uses:`) has a ref that is not missing and not a
//                       floating branch name (main, master, latest, HEAD, develop, dev, trunk - any case). A tag
//                       such as v6 or a commit SHA is fine. Skip `./local` actions and `docker://` images. Remove
//                       a trailing ` # comment` and surrounding quotes from the value first. detail: each bad
//                       value with its line number, e.g. 'line 12: actions/checkout@main'.
//  2. 'browser-deps'    a line with `playwright install ... --with-deps`, OR a job container whose
//                       `image: mcr.microsoft.com/playwright:v<digit>...` is pinned to a version tag (not
//                       `:latest`, not missing).
//  3. 'artifact-upload' there is at least one `actions/upload-artifact@` step, and every such step that is in a
//                       job that also runs `playwright test` (in a line before the step) has the line
//                       `if: ${{ !cancelled() }}` among its own step lines - so the report is uploaded when
//                       tests fail. A step runs from its `- ` line up to the next line indented the same or less.
//                       A job runs from its key under `jobs:` to the next key at the same indentation.
//  4. 'retention-days'  every upload-artifact step has `retention-days: N` with N a whole number from 1 to 90.
//                       With no upload step this rule is ok (nothing to retain) - rule 3 reports the gap.
//  5. 'no-secret-echo'  no line contains `${{ secrets.NAME }}` unless the whole line is a mapping value of the
//                       form `KEY: ${{ secrets.NAME }}` (an env: or with: entry, optional quotes); and no line
//                       with `echo` or `printf` mentions a variable whose name contains TOKEN, SECRET,
//                       PASSWORD, PASSWD or APIKEY / API_KEY (any case), such as `echo "$API_TOKEN"`.
//
// `detail` is a short sentence for people. Keep it specific: name the offending line numbers or values.
export type WorkflowRule =
  'pinned-actions' | 'browser-deps' | 'artifact-upload' | 'retention-days' | 'no-secret-echo';

export interface WorkflowFinding {
  rule: WorkflowRule;
  ok: boolean;
  detail: string;
}

export function checkWorkflow(text: string): WorkflowFinding[] {
  throw new Error('TODO: return the five findings described above');
}
