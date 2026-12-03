// Exercise - plan shards by duration, not by file count.
//
// Lesson: "Parallel runs, sharding and flaky tests". Tests: tests/parallel/par-shard-plan.spec.ts
// Run: npx playwright test tests/parallel/par-shard-plan.spec.ts
//
// `--shard=x/y` splits by granularity (files, or tests with fullyParallel) - it does not know how long
// a file takes. Given the duration of every test file from a previous run (a JSON list), plan which
// files each of `shards` machines should run so the slowest machine finishes as early as possible.

export interface FileTiming {
  /** The spec file, as in the report. */
  file: string;
  /** How long its tests took in the last run, in milliseconds. */
  ms: number;
}

/**
 * Returns exactly `shards` lists of file names. Every file in `timings` must appear in exactly one
 * list; a list may be empty when there are fewer files than shards. Do not change `timings`.
 * The plan must be the same every time it is called with the same input.
 */
export function planShards(timings: FileTiming[], shards: number): string[][] {
  // naive plan: deal the files out like cards, in the order they were given
  const plan: string[][] = Array.from({ length: shards }, () => []);
  timings.forEach((timing, index) => plan[index % shards]!.push(timing.file));
  return plan;
}
