// 60-day balance report: perfect share of total pay, greedy share of perfect,
// gate pass rate, which try passed, and generation time. Runs on the real
// content and on the realistic fixture pool. Prints its numbers; asserts only
// the time budget and basic sanity.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { JOBS, WORKERS } from './content/index.ts';
import { MAX_GENERATION_TRIES, generateReport } from './engine.ts';
import { FIXTURE_POOL, NO_MODS, ROSTER, dayAt } from './fixtures.test.ts';
import type { JobDef, WorkerDef } from './types.ts';

const DAYS = 60;

type Summary = {
  passRate: number;
  avgPerfect: number;
  avgGreedy: number;
  maxMs: number;
  avgMs: number;
};

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;

const report = (label: string, roster: WorkerDef[], pool: JobDef[]): Summary => {
  const perfect: number[] = [];
  const greedy: number[] = [];
  const times: number[] = [];
  const tries: number[] = [];
  let passed = 0;
  const rows: string[] = [];
  for (let offset = 0; offset < DAYS; offset++) {
    const day = dayAt(offset);
    const start = performance.now();
    const r = generateReport(day, NO_MODS, roster, pool);
    const ms = performance.now() - start;
    perfect.push(r.stats.perfectShare);
    greedy.push(r.stats.greedyShare);
    times.push(ms);
    tries.push(r.tries);
    if (r.passed) passed++;
    const teams = r.puzzle.jobs.filter((j) => j.teamMax > 1).length;
    rows.push(
      `${day}  jobs ${r.puzzle.jobs.length} (${teams} team)  perfect ${r.puzzle.perfectScore}/${r.stats.totalPay} ` +
        `${pct(r.stats.perfectShare)}  greedy ${pct(r.stats.greedyShare)}  ` +
        `${r.passed ? `pass at try ${r.salt + 1}` : `FAIL (closest: try ${r.salt + 1})`}  ${ms.toFixed(1)} ms`
    );
  }
  const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
  const range = (xs: number[]): string => `${pct(Math.min(...xs))}-${pct(Math.max(...xs))}`;
  const summary: Summary = {
    passRate: passed / DAYS,
    avgPerfect: avg(perfect),
    avgGreedy: avg(greedy),
    maxMs: Math.max(...times),
    avgMs: avg(times),
  };
  console.log(`\n=== Balance: ${label}, ${DAYS} days from ${dayAt(0)}, no modifiers ===`);
  for (const row of rows) console.log(row);
  console.log(
    `perfect share avg ${pct(summary.avgPerfect)} range ${range(perfect)}\n` +
      `greedy share  avg ${pct(summary.avgGreedy)} range ${range(greedy)}\n` +
      `gate pass rate ${passed}/${DAYS} (${pct(summary.passRate)}), ` +
      `tries avg ${avg(tries).toFixed(1)} max ${Math.max(...tries)} of ${MAX_GENERATION_TRIES}\n` +
      `ms per day avg ${summary.avgMs.toFixed(1)} max ${summary.maxMs.toFixed(1)}`
  );
  return summary;
};

void test('balance report: realistic fixture pool', () => {
  const s = report('fixture pool (45 solo, 18 pair, 12 trio)', ROSTER, FIXTURE_POOL);
  assert.ok(s.maxMs < 2000, `a day took ${s.maxMs} ms`);
  assert.ok(s.passRate >= 0.9);
});

void test('balance report: real content', (t) => {
  // While content is mid-rewrite a job may lack teamMax; treat it as solo
  // here only, so the report still runs.
  const pool = JOBS.map((def): JobDef => ({ ...def, teamMax: def.teamMax ?? 1 }));
  if (WORKERS.length < 5 || pool.length < 12) {
    t.skip(`real content too small (${WORKERS.length} workers, ${pool.length} jobs)`);
    return;
  }
  const missing = JOBS.filter((def) => def.teamMax === undefined).length;
  if (missing > 0) console.log(`note: ${missing} real jobs have no teamMax yet (treated as 1)`);
  const s = report('real content', WORKERS, pool);
  assert.ok(s.maxMs < 2000, `a day took ${s.maxMs} ms`);
});
