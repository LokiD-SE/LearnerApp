// Reference solution - see exercises/ci/ci-workflow-check.ts.
export type WorkflowRule =
  'pinned-actions' | 'browser-deps' | 'artifact-upload' | 'retention-days' | 'no-secret-echo';

export interface WorkflowFinding {
  rule: WorkflowRule;
  ok: boolean;
  detail: string;
}

interface Line {
  no: number; // 1-based line number in the original text
  indent: number;
  text: string; // trimmed
}

const FLOATING_REFS = new Set(['main', 'master', 'latest', 'head', 'develop', 'dev', 'trunk']);

/** The non-blank, non-comment lines. Not a YAML parser: indentation and `- ` are all it looks at. */
function readLines(text: string): Line[] {
  const lines: Line[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) return;
    lines.push({ no: index + 1, indent: raw.length - raw.trimStart().length, text: trimmed });
  });
  return lines;
}

/** The value of a `uses:` line (also `- uses:`), without a trailing comment or quotes; undefined for other lines. */
function usesValue(line: Line): string | undefined {
  const match = /^(?:-\s+)?uses:\s*(.+)$/.exec(line.text);
  if (!match) return undefined;
  return match[1]!.replace(/\s+#.*$/, '').replace(/^['"]|['"]$/g, '');
}

/** The index range [start, end) of the step that contains lines[index]. */
function stepRange(lines: Line[], index: number): [number, number] {
  let start = index;
  while (start > 0 && !(lines[start]!.text.startsWith('- ') && lines[start]!.indent <= lines[index]!.indent))
    start -= 1;
  let end = start + 1;
  while (end < lines.length && lines[end]!.indent > lines[start]!.indent) end += 1;
  return [start, end];
}

/** The index range [start, end) of the job under `jobs:` that contains lines[index]. */
function jobRange(lines: Line[], index: number): [number, number] {
  const jobs = lines.findIndex((line) => /^jobs:\s*$/.test(line.text));
  if (jobs < 0 || index <= jobs) return [0, lines.length];
  const keyIndent = lines[jobs + 1]!.indent;
  let start = index;
  while (start > jobs && lines[start]!.indent !== keyIndent) start -= 1;
  let end = index + 1;
  while (end < lines.length && lines[end]!.indent > keyIndent) end += 1;
  return [start, end];
}

export function checkWorkflow(text: string): WorkflowFinding[] {
  const lines = readLines(text);
  const finding = (rule: WorkflowRule, problems: string[], good: string): WorkflowFinding => ({
    rule,
    ok: problems.length === 0,
    detail: problems.length === 0 ? good : problems.join('; '),
  });

  // 1. pinned actions
  const unpinned: string[] = [];
  for (const line of lines) {
    const value = usesValue(line);
    if (value === undefined || value.startsWith('./') || value.startsWith('docker://')) continue;
    const at = value.lastIndexOf('@');
    const ref = at > 0 ? value.slice(at + 1) : '';
    if (ref === '' || FLOATING_REFS.has(ref.toLowerCase())) unpinned.push(`line ${line.no}: ${value}`);
  }

  // 2. browsers and their system dependencies
  const withDeps = lines.some((line) => /\bplaywright\s+install\b.*--with-deps\b/.test(line.text));
  const images = lines
    .map((line) => /^image:\s*['"]?(mcr\.microsoft\.com\/playwright\S*?)['"]?$/.exec(line.text)?.[1])
    .filter((image): image is string => image !== undefined);
  const pinnedImage = images.some((image) => /^mcr\.microsoft\.com\/playwright:v\d/.test(image));
  const depsProblems =
    withDeps || pinnedImage
      ? []
      : images.length > 0
        ? [`the container image ${images[0]} has no version tag`]
        : ['no `playwright install --with-deps` and no pinned mcr.microsoft.com/playwright container'];

  // 3 and 4. artifact uploads
  const uploads = lines.flatMap((line, index) =>
    usesValue(line)?.startsWith('actions/upload-artifact@') ? [index] : [],
  );
  const uploadProblems: string[] = [];
  const retentionProblems: string[] = [];
  if (uploads.length === 0) uploadProblems.push('no actions/upload-artifact step');
  for (const index of uploads) {
    const [start, end] = stepRange(lines, index);
    const step = lines.slice(start, end);
    const [jobStart] = jobRange(lines, index);
    const runsTests = lines.slice(jobStart, start).some((line) => /\bplaywright\s+test\b/.test(line.text));
    const where = `line ${lines[index]!.no}`;
    if (
      runsTests &&
      !step.some((line) => /^(?:-\s+)?if:\s*\$\{\{\s*!\s*cancelled\(\)\s*\}\}$/.test(line.text))
    )
      uploadProblems.push(
        `${where}: the upload step needs if: \${{ !cancelled() }} to run after failed tests`,
      );
    const retention = step
      .map((line) => /^retention-days:\s*(\S+)\s*(?:#.*)?$/.exec(line.text)?.[1])
      .find(Boolean);
    const days = retention === undefined ? Number.NaN : Number(retention);
    if (!Number.isInteger(days) || days < 1 || days > 90)
      retentionProblems.push(`${where}: retention-days must be a whole number from 1 to 90`);
  }

  // 5. secrets
  const secretProblems: string[] = [];
  for (const line of lines) {
    if (/\$\{\{\s*secrets\./.test(line.text)) {
      if (!/^[\w.-]+:\s*['"]?\$\{\{\s*secrets\.\w+\s*\}\}['"]?\s*(?:#.*)?$/.test(line.text))
        secretProblems.push(`line ${line.no}: a secret is written into a command; pass it with env:`);
    } else if (
      /\b(?:echo|printf)\b/.test(line.text) &&
      /\$\{?\w*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY)\w*/i.test(line.text)
    ) {
      secretProblems.push(`line ${line.no}: a secret variable is printed`);
    }
  }

  return [
    finding('pinned-actions', unpinned, 'every action has a version'),
    finding('browser-deps', depsProblems, withDeps ? 'install --with-deps' : 'pinned Playwright container'),
    finding('artifact-upload', uploadProblems, `${uploads.length} upload step(s), run after failures`),
    finding(
      'retention-days',
      retentionProblems,
      uploads.length === 0 ? 'no upload steps to check' : 'every upload has retention-days',
    ),
    finding('no-secret-echo', secretProblems, 'no secret is echoed or written into a command'),
  ];
}
