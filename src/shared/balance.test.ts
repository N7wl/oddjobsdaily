// 60-day balance report (v4): perfect share of total pay, greedy share of
// perfect, greedy stars, gate pass rate, tries, and generation time (worst
// day named). Runs on the real content (placeholders until the content agent
// lands). Prints its numbers; asserts the 2 s budget, that at most 10% of
// days fall back to the closest try, and basic sanity.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CONTENT } from './content/index.ts';
import { MAX_GENERATION_TRIES, generateCandidate, generateReport, starsFor } from './engine.ts';
import { NO_MODS, dayAt } from './fixtures.test.ts';

const DAYS = 60;

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;

const median = (xs: readonly number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

const avg = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

const range = (xs: readonly number[]): string => `${pct(Math.min(...xs))}-${pct(Math.max(...xs))}`;

void test(`balance report: ${DAYS} days of real content`, () => {
  const perfect: number[] = [];
  const greedy: number[] = [];
  const times: number[] = [];
  const tries: number[] = [];
  const stars = [0, 0, 0, 0];
  let passed = 0;
  let worstDay = '';
  const rows: string[] = [];
  for (let offset = 0; offset < DAYS; offset++) {
    const day = dayAt(offset);
    const start = performance.now();
    const r = generateReport(day, NO_MODS, CONTENT);
    const ms = performance.now() - start;
    if (times.every((t) => t < ms)) worstDay = day;
    perfect.push(r.stats.perfectShare);
    greedy.push(r.stats.greedyShare);
    times.push(ms);
    tries.push(r.tries);
    const s = starsFor(r.stats.greedyScore, r.stats.perfectScore);
    stars[s] = (stars[s] ?? 0) + 1;
    if (r.passed) passed++;
    const doubles = r.puzzle.jobs.filter((j) => !j.team && j.slots === 2).length;
    rows.push(
      `${day}  posts ${r.puzzle.jobs.length} (${doubles} x2)  perfect ${r.puzzle.perfectScore}/${r.stats.totalPay} ` +
        `${pct(r.stats.perfectShare)}  greedy ${r.stats.greedyScore} ${pct(r.stats.greedyShare)} (${s}*)  ` +
        `${r.passed ? `pass at try ${r.salt + 1}` : `FAIL (closest: try ${r.salt + 1})`}  ${ms.toFixed(1)} ms`
    );
    assert.ok(r.puzzle.perfectScore > 0 && r.stats.greedyScore <= r.puzzle.perfectScore);
    assert.ok(r.puzzle.perfectScore <= r.stats.totalPay);
  }
  console.log(`\n=== Balance: real content, ${DAYS} days from ${dayAt(0)}, no modifiers ===`);
  for (const row of rows) console.log(row);
  console.log(
    [
      `perfect share of total pay: median ${pct(median(perfect))}, avg ${pct(avg(perfect))}, range ${range(perfect)}`,
      `greedy share of perfect:    median ${pct(median(greedy))}, avg ${pct(avg(greedy))}, range ${range(greedy)}`,
      `greedy stars: 3* ${stars[3]}, 2* ${stars[2]}, 1* ${stars[1]}, 0* ${stars[0]}`,
      `gate pass rate ${passed}/${DAYS} (${pct(passed / DAYS)}), tries median ${median(tries)}, ` +
        `avg ${avg(tries).toFixed(1)}, max ${Math.max(...tries)} of ${MAX_GENERATION_TRIES}`,
      `ms per day (all tries): median ${median(times).toFixed(1)}, avg ${avg(times).toFixed(1)}, ` +
        `worst ${Math.max(...times).toFixed(1)} on ${worstDay}`,
    ].join('\n')
  );
  assert.ok(Math.max(...times) < 2000, `a day took ${Math.max(...times)} ms`);
  assert.ok(passed / DAYS >= 0.9, `only ${pct(passed / DAYS)} of days passed the gate`);
});

void test('worst case: every one of the tries generated and solved stays under 2 s', () => {
  // A day that never passes the gate runs all MAX_GENERATION_TRIES tries.
  // Time that directly: every salt of 10 days, no early stop.
  let worst = 0;
  let worstDay = '';
  for (let offset = 0; offset < 10; offset++) {
    const day = dayAt(offset);
    const start = performance.now();
    for (let salt = 0; salt < MAX_GENERATION_TRIES; salt++) generateCandidate(day, salt, NO_MODS, CONTENT);
    const ms = performance.now() - start;
    if (ms > worst) {
      worst = ms;
      worstDay = day;
    }
  }
  console.log(`all ${MAX_GENERATION_TRIES} tries of one day: worst ${worst.toFixed(1)} ms on ${worstDay}`);
  assert.ok(worst < 2000, `all tries of a day took ${worst} ms`);
});
