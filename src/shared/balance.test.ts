// 60-day balance report on the real content, with chemistry on and off:
// perfect share of total pay, greedy share of perfect, greedy stars, the
// sensible player's stars (plays by the cards, cannot see the luck: the star
// thresholds are set so this player averages about 2), gate pass rate, tries, generation time (worst day named) and, with chemistry on,
// how often the rules actually come into play. Prints its numbers; asserts
// the 2 s budget, that every day passes the quality gate, and basic sanity.
// Chemistry is passed as an option, never read from config.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CONTENT } from './content/index.ts';
import {
  MAX_GENERATION_TRIES,
  MAX_GREEDY_SHARE,
  MIN_GREEDY_SHARE,
  MIN_PERFECT_SHARE,
  generateCandidate,
  generateReport,
  greedyPlay,
  scoreShift,
  solvePerfect,
  solvePlan,
  starsFor,
} from './engine.ts';
import { NO_MODS, dayAt } from './fixtures.test.ts';
import { sensiblePlan } from './sensible.ts';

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

for (const chemistry of [true, false]) {
  const label = chemistry ? 'chemistry on' : 'chemistry off';
  void test(`balance report: ${DAYS} days of real content, ${label}`, () => {
    const perfect: number[] = [];
    const greedy: number[] = [];
    const times: number[] = [];
    const tries: number[] = [];
    const stars = [0, 0, 0, 0];
    const sensible: number[] = [];
    const sensibleStars = [0, 0, 0, 0];
    let passed = 0;
    let worstDay = '';
    // Chemistry in play.
    let daysWithRules = 0;
    let rulesFrozen = 0;
    let perfectNeedsRules = 0;
    let perfectPlanHits = 0;
    let perfectPlanPlus = 0;
    let perfectPlanMinus = 0;
    let greedyPlanHits = 0;
    const rows: string[] = [];
    for (let offset = 0; offset < DAYS; offset++) {
      const day = dayAt(offset);
      const start = performance.now();
      const r = generateReport(day, NO_MODS, CONTENT, { chemistry });
      const ms = performance.now() - start;
      if (times.every((t) => t < ms)) worstDay = day;
      const p = r.puzzle;
      perfect.push(r.stats.perfectShare);
      greedy.push(r.stats.greedyShare);
      times.push(ms);
      tries.push(r.tries);
      const s = starsFor(r.stats.greedyScore, r.stats.perfectScore);
      stars[s] = (stars[s] ?? 0) + 1;
      if (r.passed) passed++;
      const blind = scoreShift(p, sensiblePlan(p));
      sensible.push(blind.score / p.perfectScore);
      sensibleStars[blind.stars] = (sensibleStars[blind.stars] ?? 0) + 1;
      assert.ok(blind.score <= p.perfectScore, `${day}: the sensible player beat perfect`);
      const doubles = p.jobs.filter((j) => !j.team && j.slots === 2).length;

      const best = scoreShift(p, solvePlan(p.workers, p.walkIns, p.jobs, p.chemistry).plan);
      assert.equal(best.score, p.perfectScore, `${day}: the perfect plan replays to ${best.score}`);
      const bestHits = best.jobs.flatMap((j) => j.chemistry);
      const greedyHits = scoreShift(p, greedyPlay(p.workers, p.walkIns, p.jobs, p.chemistry).plan).jobs.flatMap((j) => j.chemistry);
      const withoutRules = solvePerfect(p.workers, p.walkIns, p.jobs, []);
      if (p.chemistry.length > 0) daysWithRules++;
      rulesFrozen += p.chemistry.length;
      if (withoutRules !== p.perfectScore) perfectNeedsRules++;
      if (bestHits.length > 0) perfectPlanHits++;
      if (bestHits.some((h) => h.bonus > 0)) perfectPlanPlus++;
      if (bestHits.some((h) => h.bonus < 0)) perfectPlanMinus++;
      if (greedyHits.length > 0) greedyPlanHits++;
      if (!chemistry) assert.deepEqual(p.chemistry, []);

      rows.push(
        `${day}  posts ${p.jobs.length} (${doubles} x2)  perfect ${p.perfectScore}/${r.stats.totalPay} ` +
          `${pct(r.stats.perfectShare)}  greedy ${r.stats.greedyScore} ${pct(r.stats.greedyShare)} (${s}*)  ` +
          `sensible ${blind.score} ${pct(blind.score / p.perfectScore)} (${blind.stars}*)  ` +
          `${r.passed ? `pass at try ${r.salt + 1}` : `FAIL (closest: try ${r.salt + 1})`}  ${ms.toFixed(1)} ms` +
          (chemistry ? `  rules ${p.chemistry.length}, best plan ${bestHits.map((h) => (h.bonus > 0 ? `+${h.bonus}` : `${h.bonus}`)).join(' ') || '-'}` : '')
      );
      assert.ok(p.perfectScore > 0 && r.stats.greedyScore <= p.perfectScore);
      // Chemistry can lift a post above its pay, but never a day above pay plus every bonus.
      assert.ok(withoutRules <= r.stats.totalPay);
      if (r.passed) {
        assert.ok(r.stats.perfectShare >= MIN_PERFECT_SHARE);
        assert.ok(r.stats.greedyShare >= MIN_GREEDY_SHARE && r.stats.greedyShare <= MAX_GREEDY_SHARE);
      }
    }
    const avgStars = sensibleStars.reduce((sum, count, k) => sum + count * k, 0) / DAYS;
    console.log(`\n=== Balance: real content, ${DAYS} days from ${dayAt(0)}, no modifiers, ${label} ===`);
    for (const row of rows) console.log(row);
    const summary = [
      `perfect share of total pay: median ${pct(median(perfect))}, avg ${pct(avg(perfect))}, range ${range(perfect)}`,
      `greedy share of perfect:    median ${pct(median(greedy))}, avg ${pct(avg(greedy))}, range ${range(greedy)}`,
      `greedy stars: 3* ${stars[3]}, 2* ${stars[2]}, 1* ${stars[1]}, 0* ${stars[0]}`,
      `sensible player (no luck, no hidden traits): share of perfect median ${pct(median(sensible))}, ` +
        `avg ${pct(avg(sensible))}, range ${range(sensible)}; stars 3* ${sensibleStars[3]}, 2* ${sensibleStars[2]}, ` +
        `1* ${sensibleStars[1]}, 0* ${sensibleStars[0]}, average ${avgStars.toFixed(2)}`,
      `gate pass rate ${passed}/${DAYS} (${pct(passed / DAYS)}), tries median ${median(tries)}, ` +
        `avg ${avg(tries).toFixed(1)}, max ${Math.max(...tries)} of ${MAX_GENERATION_TRIES}`,
      `ms per day (all tries): median ${median(times).toFixed(1)}, avg ${avg(times).toFixed(1)}, ` +
        `worst ${Math.max(...times).toFixed(1)} on ${worstDay}`,
    ];
    if (chemistry) {
      summary.push(
        `chemistry: ${daysWithRules}/${DAYS} days carry a rule (avg ${(rulesFrozen / DAYS).toFixed(1)} rules a day); ` +
          `the perfect score needs a bonus on ${perfectNeedsRules} days; the solver's perfect plan has a hit on ` +
          `${perfectPlanHits} days (a bonus on ${perfectPlanPlus}, a penalty on ${perfectPlanMinus}); ` +
          `the greedy plan has a hit on ${greedyPlanHits} days`
      );
    }
    console.log(summary.join('\n'));
    assert.ok(Math.max(...times) < 2000, `a day took ${Math.max(...times)} ms`);
    assert.equal(passed, DAYS, `${DAYS - passed} of ${DAYS} days missed the quality gate`);
    // S1: the star thresholds are tuned so the sensible player averages about 2 stars.
    assert.ok(avgStars >= 1.75 && avgStars <= 2.25, `the sensible player averages ${avgStars} stars`);
    if (chemistry) assert.ok(daysWithRules >= DAYS / 2, `only ${daysWithRules} days carry a chemistry rule`);
  });
}

void test('worst case: every one of the tries generated and solved stays under 2 s (chemistry on and off)', () => {
  // A day that never passes the gate runs all MAX_GENERATION_TRIES tries.
  // Time that directly: every salt of 20 days (the heaviest hand known, 2026-12-24, is among them), no early stop.
  for (const chemistry of [true, false]) {
    let worst = 0;
    let worstDay = '';
    for (let offset = 0; offset < 20; offset++) {
      const day = dayAt(offset);
      const start = performance.now();
      for (let salt = 0; salt < MAX_GENERATION_TRIES; salt++) generateCandidate(day, salt, NO_MODS, CONTENT, { chemistry });
      const ms = performance.now() - start;
      if (ms > worst) {
        worst = ms;
        worstDay = day;
      }
    }
    console.log(
      `all ${MAX_GENERATION_TRIES} tries of one day, chemistry ${chemistry ? 'on' : 'off'}: worst ${worst.toFixed(1)} ms on ${worstDay}`
    );
    assert.ok(worst < 2000, `all tries of a day took ${worst} ms`);
  }
});
