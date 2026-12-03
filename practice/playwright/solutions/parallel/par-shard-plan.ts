// Reference solution - longest-processing-time-first (LPT) greedy planning.
//
// Sort the files from slowest to fastest, then give each one to the shard that is currently shortest.
// Slow files are placed while there is still room to balance around them; fast files fill the gaps.
// Ties are broken by file name and shard number so the plan is the same on every call.

export interface FileTiming {
  /** The spec file, as in the report. */
  file: string;
  /** How long its tests took in the last run, in milliseconds. */
  ms: number;
}

export function planShards(timings: FileTiming[], shards: number): string[][] {
  const plan: string[][] = Array.from({ length: shards }, () => []);
  const load: number[] = Array.from({ length: shards }, () => 0);
  const slowestFirst = [...timings].sort((a, b) => b.ms - a.ms || a.file.localeCompare(b.file));
  for (const { file, ms } of slowestFirst) {
    let shortest = 0;
    for (let shard = 1; shard < shards; shard += 1) if (load[shard]! < load[shortest]!) shortest = shard;
    plan[shortest]!.push(file);
    load[shortest]! += ms;
  }
  return plan;
}
