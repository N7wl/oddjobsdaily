import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRADES } from './career.ts';
import { OPENING_PROMPTS, REVIEW_LINES, TEASERS } from './content/voice.ts';
import { generatePuzzle, scoreShift } from './engine.ts';
import { countdownLabel, msToNextShift } from './countdown.ts';
import {
  dailyHeadline,
  funStat,
  highlightsOf,
  openingPrompt,
  reviewLine,
} from './payoff.ts';
import type { CommunityStats, Puzzle, ShiftResult } from './types.ts';

const DAY = '2026-12-09';
const puzzle: Puzzle = generatePuzzle(DAY, {
  burntOutId: null,
  firedUpId: null,
});
const big = puzzle.jobs.find((j) => j.tier === 'big');

void test('at least 4 review lines a grade, 10 opening prompts, and a line for every grade', () => {
  for (const g of GRADES) {
    assert.ok(REVIEW_LINES[g.grade].length >= 4, `grade ${g.grade}`);
    assert.ok(reviewLine(g.grade, DAY).length > 0);
    assert.equal(
      reviewLine(g.grade, DAY),
      reviewLine(g.grade, DAY),
      'same day, same line'
    );
  }
  assert.ok(OPENING_PROMPTS.length >= 10);
  assert.ok(TEASERS.length >= 3);
});

void test('opening prompt and headline fill every placeholder and change with the day', () => {
  const seen = new Set<string>();
  for (let d = 1; d <= 20; d++) {
    const day = `2026-11-${String(d).padStart(2, '0')}`;
    const p = generatePuzzle(day, { burntOutId: null, firedUpId: null });
    const prompt = openingPrompt(p);
    assert.doesNotMatch(prompt, /\{[a-z]+\}/, prompt);
    seen.add(prompt);
    const head = dailyHeadline(p);
    assert.doesNotMatch(head.teaser, /\{[a-z]+\}/, head.teaser);
  }
  assert.ok(seen.size >= 5, 'prompts vary by day');
  assert.equal(dailyHeadline(puzzle).company, big?.client ?? null);
});

void test('the headline and prompt never name an applicant', () => {
  const names = [...puzzle.workers, ...puzzle.walkIns].map((w) => w.name);
  const text = `${dailyHeadline(puzzle).teaser} ${openingPrompt(puzzle)}`;
  for (const n of names) assert.ok(!new RegExp(`\b${n}\b`).test(text), n);
});

/** A result built by hand around the Big Tech post. */
const withJobs = (jobs: ShiftResult['jobs']): ShiftResult => ({
  score: 0,
  perfectScore: 100,
  stars: 0,
  jobs,
});

void test('highlights: Big Tech hire wins hire of the day; worst miss is the highest non-ghosted fit; ghosted card', () => {
  assert.ok(big);
  const normal = puzzle.jobs.filter((j) => !j.team && j.tier !== 'big');
  const [a, b, c] = puzzle.workers;
  const [j1, j2] = normal;
  assert.ok(a && b && c && j1 && j2);
  const out = (
    id: string,
    rating: 'great' | 'ok' | 'rejected',
    earned: number,
    fit: number,
    ghosted = false
  ) => ({
    workerId: id,
    rating,
    earned,
    line: '',
    fit,
    roll: 50,
    ghosted,
  });
  const jr = (jobId: string, outcomes: ReturnType<typeof out>[]) => ({
    jobId,
    workerIds: outcomes.map((o) => o.workerId),
    hour: 0,
    outcomes,
    missedSlots: 0,
    chemistry: [],
    earned: outcomes.reduce((s, o) => s + o.earned, 0),
    line: '',
  });
  const res = withJobs([
    jr(j1.id, [out(a.id, 'ok', 500, 80)]),
    jr(big.id, [out(b.id, 'ok', 200, 60)]),
    jr(j2.id, [out(c.id, 'rejected', 0, 20, true)]),
  ]);
  const hl = highlightsOf(puzzle, res);
  assert.equal(hl[0]?.kind, 'hire');
  assert.equal(hl[0]?.name, b.name, 'Big Tech hire beats a bigger fee');
  assert.equal(hl[0]?.bigTech, true);
  const ghost = hl.find((h) => h.kind === 'ghosted');
  assert.equal(ghost?.name, c.name);
  assert.equal(ghost?.heading, `Ghosted by ${j2.client}`);
  // Only a ghosted rejection: the worst miss is the best-paid empty post, if any.
  assert.ok(hl.length <= 3);

  const res2 = withJobs([
    jr(j1.id, [out(a.id, 'rejected', 0, 92)]),
    jr(j2.id, [out(c.id, 'rejected', 0, 70)]),
  ]);
  const miss = highlightsOf(puzzle, res2).find((h) => h.kind === 'miss');
  assert.equal(miss?.name, a.name);
  assert.equal(miss?.figure, '92% fit');
});

void test('highlights of a real scored shift are at most three, hire first', () => {
  const result = scoreShift(puzzle, []);
  const hl = highlightsOf(puzzle, result);
  assert.ok(hl.length <= 3);
  assert.ok(
    hl.every((h) => h.kind !== 'hire'),
    'nobody sent, nobody hired'
  );
  assert.equal(hl[0]?.name, 'Nobody sent');
});

void test('fun stat: most common choice on the Big Tech post, nothing without players', () => {
  assert.ok(big);
  const w = puzzle.workers[0];
  assert.ok(w);
  const stats: CommunityStats = {
    day: DAY,
    players: 10,
    avgScore: 0,
    scoreCounts: {},
    workerUse: {},
    tomorrow: { burntOutId: null, firedUpId: null },
    picks: { [big.id]: { [w.id]: 6, missed: 4 } },
  };
  assert.equal(
    funStat(puzzle, stats, 1),
    `60% of recruiters sent ${w.name} to ${big.client}.`
  );
  assert.equal(funStat(puzzle, null, 1), null);
  assert.equal(funStat(puzzle, { ...stats, players: 0 }, 1), null);
  assert.equal(funStat(puzzle, stats, 20), null);
});

void test('countdown to the next shift: next midnight UTC', () => {
  const at = Date.UTC(2026, 11, 9, 20, 0, 0);
  assert.equal(msToNextShift(at), 4 * 3600 * 1000);
  assert.equal(countdownLabel(msToNextShift(at)), '4h 00m 00s');
  assert.equal(countdownLabel(65_000), '1m 05s');
  assert.equal(msToNextShift(Date.UTC(2026, 11, 9)), 24 * 3600 * 1000);
});
