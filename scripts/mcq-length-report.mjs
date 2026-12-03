// Reports where a single-answer multiple-choice question's correct option is the unique LONGEST or the unique
// SHORTEST option - length cues that let test-wise learners score well above chance without knowing the content
// (see docs/AUDIT.md). With four options chance is 25% for each; a rebalance that only tightens the correct
// option swaps the "longest" cue for the "shortest" one, so both are measured.
//
//   node scripts/mcq-length-report.mjs <lesson.yaml | folder> ...     table per lesson
//   node scripts/mcq-length-report.mjs --json <files...>              machine-readable, with the offending ids
//   node scripts/mcq-length-report.mjs --all                          every lesson under content/lessons
//
// Covers lesson exercises and placement questions. Multi-answer questions are skipped. A tie is not a cue.
// "L" is the unique-longest count, "S" the unique-shortest count; a "!" marks a lesson over 35% on either.
// "Margin" is the correct option's length divided by the longest (or, for shortest, shortest) wrong option's.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const json = args.includes('--json');
const all = args.includes('--all');
const targets = args.filter((a) => !a.startsWith('--'));
const LIMIT = 0.35;

function yamlFiles(path) {
  if (statSync(path).isDirectory()) {
    return readdirSync(path)
      .sort()
      .flatMap((name) => yamlFiles(join(path, name)));
  }
  return path.endsWith('.yaml') ? [path] : [];
}

/** Single-answer multiple-choice questions of one lesson, with where they came from. */
export function questionsOf(lesson) {
  const out = [];
  for (const [where, list] of [
    ['exercise', lesson.exercises ?? []],
    ['placement', lesson.placement ?? []],
  ]) {
    for (const q of list) {
      if (q.type === 'mcq' && q.correct.length === 1) out.push({ where, q });
    }
  }
  return out;
}

const lengthsOf = (q) => q.options.map((o) => o.text.length);
const correctLength = (q) => q.options.find((o) => o.id === q.correct[0]).text.length;
const wrongLengths = (q) => q.options.filter((o) => o.id !== q.correct[0]).map((o) => o.text.length);

export function isUniqueLongestCorrect(q) {
  const lengths = lengthsOf(q);
  const longest = Math.max(...lengths);
  return lengths.filter((n) => n === longest).length === 1 && correctLength(q) === longest;
}

export function isUniqueShortestCorrect(q) {
  const lengths = lengthsOf(q);
  const shortest = Math.min(...lengths);
  return lengths.filter((n) => n === shortest).length === 1 && correctLength(q) === shortest;
}

const marginLongest = (q) => correctLength(q) / Math.max(...wrongLengths(q));
const marginShortest = (q) => correctLength(q) / Math.min(...wrongLengths(q));

function report(file) {
  const lesson = parse(readFileSync(file, 'utf8'));
  const questions = questionsOf(lesson);
  const longest = questions.filter(({ q }) => isUniqueLongestCorrect(q));
  const shortest = questions.filter(({ q }) => isUniqueShortestCorrect(q));
  const n = questions.length;
  return {
    file: file.startsWith(root) ? file.slice(root.length + 1) : file,
    lesson: lesson.id,
    questions: n,
    uniqueLongest: longest.length,
    share: n ? longest.length / n : 0,
    offenders: longest.map(({ where, q }) => ({
      where,
      id: q.id,
      margin: Number(marginLongest(q).toFixed(2)),
    })),
    uniqueShortest: shortest.length,
    shortestShare: n ? shortest.length / n : 0,
    shortestOffenders: shortest.map(({ where, q }) => ({
      where,
      id: q.id,
      margin: Number(marginShortest(q).toFixed(2)),
    })),
  };
}

const pct = (x) => `${(x * 100).toFixed(0)}%`.padStart(4);

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = (all ? [join(root, 'content/lessons')] : targets).flatMap((t) => yamlFiles(resolve(t)));
  if (files.length === 0) {
    console.error('Usage: node scripts/mcq-length-report.mjs [--json] [--all | <lesson.yaml | folder> ...]');
    process.exit(2);
  }
  const rows = files.map(report);
  if (json) {
    console.log(JSON.stringify(rows, null, 2));
  } else {
    const line = (name, q, l, s, flag) =>
      `${name.padEnd(52)} L ${String(l).padStart(3)}/${String(q).padEnd(3)} ${pct(q ? l / q : 0)}   S ${String(s).padStart(3)}/${String(q).padEnd(3)} ${pct(q ? s / q : 0)} ${flag}`;
    for (const r of rows) {
      const flag = r.share > LIMIT || r.shortestShare > LIMIT ? '!' : '';
      console.log(line(r.lesson, r.questions, r.uniqueLongest, r.uniqueShortest, flag));
    }
    const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
    console.log(line('TOTAL', sum('questions'), sum('uniqueLongest'), sum('uniqueShortest'), ''));
  }
}
