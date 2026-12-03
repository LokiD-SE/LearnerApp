import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { planShards, type FileTiming } from '../../exercises/parallel/par-shard-plan';

const recorded = JSON.parse(
  readFileSync(new URL('../../support/par-timings.json', import.meta.url), 'utf8'),
) as FileTiming[];

const totalOf = (timings: FileTiming[], files: string[]): number =>
  files.reduce((sum, file) => sum + timings.find((t) => t.file === file)!.ms, 0);

/** The slowest shard decides when the pipeline ends. */
const makespan = (timings: FileTiming[], plan: string[][]): number =>
  Math.max(...plan.map((files) => totalOf(timings, files)));

/**
 * No plan can finish before the average load, nor before the slowest single file. Slowest-first greedy
 * planning stays within a few percent of this on the recorded timings; dealing files out in order does not.
 */
const lowerBound = (timings: FileTiming[], shards: number): number =>
  Math.max(timings.reduce((sum, t) => sum + t.ms, 0) / shards, ...timings.map((t) => t.ms));

test.describe('shard planning', { tag: '@exercise' }, () => {
  test('every file appears in exactly one shard, and there are exactly N shards', () => {
    for (const shards of [1, 3, 4, 20]) {
      const plan = planShards(recorded, shards);
      expect(plan).toHaveLength(shards);
      expect(plan.flat().sort()).toEqual(recorded.map((t) => t.file).sort());
    }
  });

  test('the slowest shard is within 10% of the best possible on the recorded timings', () => {
    for (const shards of [2, 3, 4]) {
      const plan = planShards(recorded, shards);
      expect(makespan(recorded, plan)).toBeLessThanOrEqual(1.1 * lowerBound(recorded, shards));
    }
  });

  test('one dominant file gets a shard to itself', () => {
    const timings: FileTiming[] = [
      { file: 'big.spec.ts', ms: 100_000 },
      ...Array.from({ length: 10 }, (_, i) => ({ file: `small-${i}.spec.ts`, ms: 5_000 })),
    ];
    const plan = planShards(timings, 3);
    // the best possible slowest shard is the big file alone: 100 s
    expect(makespan(timings, plan)).toBe(100_000);
    expect(plan.find((files) => files.includes('big.spec.ts'))).toEqual(['big.spec.ts']);
  });

  test('it does not change its input, and the same input gives the same plan', () => {
    const input = recorded.map((t) => ({ ...t }));
    const first = planShards(input, 4);
    expect(input).toEqual(recorded);
    expect(
      planShards(
        recorded.map((t) => ({ ...t })),
        4,
      ),
    ).toEqual(first);
  });

  test('equal files are spread evenly and empty input gives empty shards', () => {
    const equal = Array.from({ length: 8 }, (_, i) => ({ file: `f${i}.spec.ts`, ms: 1_000 }));
    expect(planShards(equal, 4).map((files) => files.length)).toEqual([2, 2, 2, 2]);
    expect(planShards([], 3)).toEqual([[], [], []]);
  });
});
