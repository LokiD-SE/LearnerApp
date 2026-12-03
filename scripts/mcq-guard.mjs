// Guards a multiple-choice rebalance: compares lesson files with their committed version (git HEAD) and fails
// if anything other than an option's `text` or `feedback` changed.
//
//   node scripts/mcq-guard.mjs <lesson.yaml> ...        specific lessons
//   node scripts/mcq-guard.mjs --changed                every lesson changed against HEAD
//
// Allowed: the `text` and `feedback` of options of multiple-choice questions (exercises and placement).
// Everything else - ids, option ids and their order, which option is correct, prompts, hints, solutions,
// sections, other question types, recall cards - must be identical, and no option may end up empty.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const changed = args.includes('--changed');

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const files = changed
  ? git('diff', '--name-only', 'HEAD', '--', 'content/lessons')
      .split('\n')
      .filter((f) => f.endsWith('.yaml'))
  : args.filter((a) => !a.startsWith('--')).map((f) => relative(root, isAbsolute(f) ? f : resolve(f)));

/** The lesson with every option's text and feedback blanked, so what is left must not change. */
function skeleton(lesson) {
  const copy = structuredClone(lesson);
  for (const list of [copy.exercises ?? [], copy.placement ?? []]) {
    for (const q of list) {
      if (q.type !== 'mcq') continue;
      for (const o of q.options) {
        o.text = '';
        o.feedback = '';
      }
    }
  }
  return copy;
}

function differences(before, after) {
  const problems = [];
  if (!isDeepStrictEqual(skeleton(before), skeleton(after))) {
    // name the first part that differs, to make the fix quick
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (!isDeepStrictEqual(skeleton(before)[key], skeleton(after)[key])) problems.push(`"${key}" changed`);
    }
  }
  for (const where of ['exercises', 'placement']) {
    const b = before[where] ?? [];
    const a = after[where] ?? [];
    for (const q of b) {
      const q2 = a.find((x) => x.id === q.id);
      if (!q2 || q.type !== 'mcq') continue;
      for (const [i, o] of q.options.entries()) {
        const o2 = q2.options[i];
        if (!o2) continue;
        if (o.text.trim() === '' || o2.text.trim() === '')
          problems.push(`${where} ${q.id}: empty option text`);
      }
    }
  }
  return problems;
}

let failed = 0;
for (const file of files) {
  let before;
  try {
    before = parse(git('show', `HEAD:${file}`));
  } catch {
    console.log(`SKIP ${file} (not in HEAD)`);
    continue;
  }
  const after = parse(readFileSync(resolve(root, file), 'utf8'));
  const problems = differences(before, after);
  if (problems.length) {
    failed += 1;
    console.log(`FAIL ${file}\n  ${problems.join('\n  ')}`);
  } else {
    console.log(`ok   ${file}`);
  }
}
if (files.length === 0) console.log('No changed lessons.');
process.exit(failed ? 1 : 0);
