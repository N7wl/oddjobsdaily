// Exact solver (S1): equal to an independent brute force on small random
// puzzles, its plan is legal and scores exactly perfect, at least the greedy
// player, fast on dense days.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { greedyPlan, greedyScore, maxPayOf, scoreShift, solvePerfect, solvePlan } from './engine.ts';
import { applicant, bruteForceBest, post, puzzleOf, randomSmallPuzzle } from './fixtures.test.ts';
import { mulberry32, randomInt } from './rng.ts';
import type { ShiftJob, ShiftWorker, Tag } from './types.ts';

void test('solvePerfect equals an independent brute force on small random puzzles (walk-ins, team post, rejections)', () => {
  let nonTrivial = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const p = randomSmallPuzzle(seed);
    const brute = bruteForceBest(p);
    assert.equal(p.perfectScore, brute, `seed ${seed}: solver ${p.perfectScore}, brute force ${brute}`);
    if (brute > 0) nonTrivial++;
  }
  assert.ok(nonTrivial >= 200, `only ${nonTrivial} cases score anything`);
});

void test('the solver plan is legal and scores exactly perfect', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const p = randomSmallPuzzle(seed);
    const { score, plan } = solvePlan(p.workers, p.walkIns, p.jobs);
    assert.equal(scoreShift(p, plan).score, score, `seed ${seed}`);
  }
});

void test('a walk-in only reachable through an early hire is used', () => {
  // Only the walk-in can do the late post; it only comes if someone is hired.
  const p = puzzleOf(
    [applicant('a', [3, 1, 1])],
    [applicant('w', [1, 1, 5])],
    [post('early', { muscle: 3 }, { pay: 20 }), post('late', { charm: 5 }, { arrives: 3, pay: 60 })]
  );
  assert.equal(p.perfectScore, 80);
});

void test('keeping a strong applicant for later can beat hiring them now', () => {
  const p = puzzleOf(
    [applicant('a', [5, 1, 1])],
    [],
    [post('cheap', { muscle: 3 }, { pay: 20 }), post('rich', { muscle: 5 }, { arrives: 2, pay: 60 })]
  );
  assert.equal(p.perfectScore, 60);
  assert.equal(greedyScore(p.workers, p.walkIns, p.jobs), 20);
});

void test('hires ending at 5pm pull nobody, in the solver too', () => {
  const p = puzzleOf(
    [applicant('a', [3, 1, 1])],
    [applicant('w', [3, 1, 1])],
    [post('x', { muscle: 3 }, { arrives: 6, patience: 2, duration: 2 }), post('y', { muscle: 3 }, { arrives: 7, patience: 1 })]
  );
  // Sent at 6 for 2 hours, a ends at 8: w never comes, so y is missed.
  assert.equal(p.perfectScore, 40);
});

void test('greedy plans are legal, score what scoreShift says, never beat perfect', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const p = randomSmallPuzzle(seed);
    const plan = greedyPlan(p.workers, p.walkIns, p.jobs);
    const g = scoreShift(p, plan).score;
    assert.equal(greedyScore(p.workers, p.walkIns, p.jobs), g, `seed ${seed}`);
    assert.ok(g <= p.perfectScore, `seed ${seed}: greedy ${g} > ${p.perfectScore}`);
    let total = 0;
    for (const job of p.jobs) total += maxPayOf(job);
    assert.ok(p.perfectScore <= total);
  }
});

/** A dense full-size day: 5 in the lobby, 10 walk-ins, 14 posts, slots 2 where possible. */
const denseDay = (seed: number): { workers: ShiftWorker[]; walkIns: ShiftWorker[]; jobs: ShiftJob[] } => {
  const rng = mulberry32(seed);
  const tags: Tag[] = ['startup', 'legacy', 'meetings', 'office', 'remote', 'ai', 'oncall', 'clients'];
  const builds: [number, number, number][] = [[3, 3, 3], [4, 3, 2], [2, 4, 3], [3, 2, 4], [5, 2, 2], [2, 5, 2], [2, 2, 5]];
  const person = (id: string): ShiftWorker =>
    applicant(id, builds[randomInt(rng, builds.length)] ?? [3, 3, 3], tags[randomInt(rng, 8)] ?? 'ai', rng() < 0.5 ? 2 : -2);
  const workers = Array.from({ length: 5 }, (_, i) => person(`l${i}`));
  const walkIns = Array.from({ length: 10 }, (_, i) => person(`w${i}`));
  const arrivals = [0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6];
  const jobs = arrivals.map((arrives, j) =>
    post(
      `p${j}`,
      j === 5 ? { muscle: 9 } : { muscle: 2 + randomInt(rng, 2) },
      { arrives, patience: 2, team: j === 5, slots: j === 5 ? 3 : 2, duration: j === 5 ? 2 : 1, pay: j === 5 ? 100 : 40, tags: [tags[j % 8] ?? 'ai'] }
    )
  );
  return { workers, walkIns, jobs };
};

void test('solvePerfect is fast on dense worst cases (every post 2 slots, easy needs)', () => {
  let worst = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const { workers, walkIns, jobs } = denseDay(seed);
    const start = performance.now();
    const { score, plan } = solvePlan(workers, walkIns, jobs);
    worst = Math.max(worst, performance.now() - start);
    assert.equal(scoreShift(puzzleOf(workers, walkIns, jobs), plan).score, score);
    assert.ok(score >= greedyScore(workers, walkIns, jobs));
  }
  console.log(`dense worst case solve: ${worst.toFixed(1)} ms`);
  assert.ok(worst < 1000, `a dense solve took ${worst} ms`);
});

void test('solvePerfect: empty inputs and limits', () => {
  assert.equal(solvePerfect([], [], []), 0);
  assert.equal(solvePerfect([applicant('a', [1, 1, 1])], [], [post('p', { muscle: 5 })]), 0);
  const many = Array.from({ length: 21 }, (_, i) => applicant(`x${i}`, [1, 1, 1]));
  assert.throws(() => solvePerfect(many, [], [post('p', { muscle: 3 })]));
});
