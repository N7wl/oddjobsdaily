// 60-day balance report (v3: free team size): perfect share of total pay,
// greedy share of perfect, gate pass rate, which try passed, and generation
// time (worst day named). Runs on the real content and on the realistic
// fixture pool. Prints its numbers; asserts the 2 s time budget, that at most
// 10% of days fall back to the closest try, and basic sanity.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { JOBS, WORKERS } from './content/index.ts';
import { MAX_GENERATION_TRIES, generateCandidate, generateReport } from './engine.ts';
import { FIXTURE_POOL, NO_MODS, ROSTER, dayAt } from './fixtures.test.ts';
import type { JobDef, WorkerDef } from './types.ts';

const DAYS = 60;

type Summary = {
  passRate: number;
  medianPerfect: number;
  medianGreedy: number;
  maxMs: number;
  medianMs: number;
};

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;

const median = (xs: readonly number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

const avg = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

const range = (xs: readonly number[]): string =>
  `${pct(Math.min(...xs))}-${pct(Math.max(...xs))}`;

const report = (label: string, roster: WorkerDef[], pool: JobDef[]): Summary => {
  const perfect: number[] = [];
  const greedy: number[] = [];
  const times: number[] = [];
  const tries: number[] = [];
  let passed = 0;
  let worstDay = '';
  const rows: string[] = [];
  for (let offset = 0; offset < DAYS; offset++) {
    const day = dayAt(offset);
    const start = performance.now();
    const r = generateReport(day, NO_MODS, roster, pool);
    const ms = performance.now() - start;
    if (times.every((t) => t < ms)) worstDay = day;
    perfect.push(r.stats.perfectShare);
    greedy.push(r.stats.greedyShare);
    times.push(ms);
    tries.push(r.tries);
    if (r.passed) passed++;
    const teams = r.puzzle.jobs.filter((j) => j.teamMax > 1).length;
    rows.push(
      `${day}  jobs ${r.puzzle.jobs.length} (${teams} crew)  perfect ${r.puzzle.perfectScore}/${r.stats.totalPay} ` +
        `${pct(r.stats.perfectShare)}  greedy ${pct(r.stats.greedyShare)}  ` +
        `${r.passed ? `pass at try ${r.salt + 1}` : `FAIL (closest: try ${r.salt + 1})`}  ${ms.toFixed(1)} ms`
    );
  }
  const summary: Summary = {
    passRate: passed / DAYS,
    medianPerfect: median(perfect),
    medianGreedy: median(greedy),
    maxMs: Math.max(...times),
    medianMs: median(times),
  };
  console.log(`\n=== Balance: ${label}, ${DAYS} days from ${dayAt(0)}, no modifiers ===`);
  for (const row of rows) console.log(row);
  console.log(
    [
      `perfect share of total pay: median ${pct(summary.medianPerfect)}, avg ${pct(avg(perfect))}, range ${range(perfect)}`,
      `greedy share of perfect:    median ${pct(summary.medianGreedy)}, avg ${pct(avg(greedy))}, range ${range(greedy)}`,
      `gate pass rate ${passed}/${DAYS} (${pct(summary.passRate)}), tries median ${median(tries)}, ` +
        `avg ${avg(tries).toFixed(1)}, max ${Math.max(...tries)} of ${MAX_GENERATION_TRIES}`,
      `ms per day (all tries): median ${summary.medianMs.toFixed(1)}, avg ${avg(times).toFixed(1)}, ` +
        `worst ${summary.maxMs.toFixed(1)} on ${worstDay}`,
    ].join('\n')
  );
  return summary;
};

void test('balance report: realistic fixture pool', () => {
  const s = report('fixture pool (45 solo, 18 pair, 12 trio)', ROSTER, FIXTURE_POOL);
  assert.ok(s.maxMs < 2000, `a day took ${s.maxMs} ms`);
  assert.ok(s.passRate >= 0.9, `only ${pct(s.passRate)} of days passed the gate`);
});

void test('balance report: real content', (t) => {
  if (WORKERS.length < 5 || JOBS.length < 12) {
    t.skip(`real content too small (${WORKERS.length} workers, ${JOBS.length} jobs)`);
    return;
  }
  const s = report('real content', WORKERS, JOBS);
  assert.ok(s.maxMs < 2000, `a day took ${s.maxMs} ms`);
  assert.ok(s.passRate >= 0.9, `only ${pct(s.passRate)} of days passed the gate`);
});

void test('worst case: every one of the tries generated and solved stays under 2 s', () => {
  const realReady = WORKERS.length >= 5 && JOBS.length >= 12;
  const roster = realReady ? WORKERS : ROSTER;
  const pool = realReady ? JOBS : FIXTURE_POOL;
  // A day that never passes the gate runs all MAX_GENERATION_TRIES tries.
  // Time that directly: every salt of 10 days, no early stop.
  let worst = 0;
  let worstDay = '';
  for (let offset = 0; offset < 10; offset++) {
    const day = dayAt(offset);
    const start = performance.now();
    for (let salt = 0; salt < MAX_GENERATION_TRIES; salt++) {
      generateCandidate(day, salt, NO_MODS, roster, pool);
    }
    const ms = performance.now() - start;
    if (ms > worst) {
      worst = ms;
      worstDay = day;
    }
  }
  console.log(
    `all ${MAX_GENERATION_TRIES} tries of one day (${realReady ? 'real content' : 'fixtures'}): ` +
      `worst ${worst.toFixed(1)} ms on ${worstDay}`
  );
  assert.ok(worst < 2000, `all tries of a day took ${worst} ms`);
});
