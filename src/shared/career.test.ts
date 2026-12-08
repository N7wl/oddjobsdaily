import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_CAREER,
  GRADES,
  RANKS,
  addShift,
  beatPercent,
  careerFrom,
  gradeFor,
  hiresIn,
  rankBefore,
  rankIndexFor,
  rankTitleFor,
} from './career.ts';
import { generatePuzzle, scoreShift } from './engine.ts';
import { sensiblePlan } from './sensible.ts';
import type { Outcome, ShiftResult } from './types.ts';

const outcome = (rating: Outcome['rating']): Outcome => ({
  workerId: 'w',
  rating,
  earned: rating === 'rejected' ? 0 : 40,
  line: '',
  fit: 50,
  roll: 10,
  ghosted: false,
});

const shift = (score: number, ratings: Outcome['rating'][] = []): ShiftResult => ({
  score,
  perfectScore: 700,
  stars: 1,
  jobs: [
    {
      jobId: 'j',
      workerIds: [],
      hour: 0,
      outcomes: ratings.map(outcome),
      missedSlots: 0,
      chemistry: [],
      earned: score,
      line: '',
    },
  ],
});

void test('ranks: seven titles in order, thresholds rising from 0', () => {
  assert.deepEqual(
    RANKS.map((r) => r.title),
    [
      'Junior Recruiter',
      'Recruiter',
      'Senior Recruiter',
      'Lead Recruiter',
      'Talent Partner',
      'Head of People',
      'Chief Vibes Officer',
    ]
  );
  assert.equal(RANKS[0]?.minFees, 0);
  for (let i = 1; i < RANKS.length; i++) {
    assert.ok((RANKS[i]?.minFees ?? 0) > (RANKS[i - 1]?.minFees ?? 0));
  }
  assert.equal(rankTitleFor(0), 'Junior Recruiter');
  assert.equal(rankTitleFor(249), 'Junior Recruiter');
  assert.equal(rankTitleFor(250), 'Recruiter');
  assert.equal(rankTitleFor(1_000_000), 'Chief Vibes Officer');
});

void test('ranks: a normal first shift ($300-500) already makes Recruiter', () => {
  for (const fees of [300, 400, 500]) assert.equal(rankIndexFor(fees), 1);
});

void test('ranks: the top takes about a month of daily play for the sensible player', () => {
  const noMods = { burntOutId: null, firedUpId: null };
  let fees = 0;
  let days = 0;
  while (rankIndexFor(fees) < RANKS.length - 1 && days < 90) {
    const day = new Date(Date.UTC(2026, 11, 1 + days)).toISOString().slice(0, 10);
    const p = generatePuzzle(day, noMods);
    fees += scoreShift(p, sensiblePlan(p)).score;
    days++;
  }
  assert.ok(days >= 21 && days <= 40, `top rank after ${days} days`);
});

void test('career: no record is Junior Recruiter with zero, progress towards Recruiter', () => {
  const c = careerFrom(EMPTY_CAREER);
  assert.equal(c.title, 'Junior Recruiter');
  assert.equal(c.fees, 0);
  assert.equal(c.nextTitle, 'Recruiter');
  assert.equal(c.nextAt, 250);
  assert.equal(c.progress, 0);
  const top = careerFrom({ ...EMPTY_CAREER, fees: 20000 });
  assert.equal(top.nextTitle, null);
  assert.equal(top.progress, 1);
});

void test('once per day: only today counts, and only once', () => {
  const today = '2026-12-09';
  const first = addShift(EMPTY_CAREER, today, today, shift(420, ['great', 'ok', 'rejected']));
  assert.ok(first);
  assert.deepEqual(first, { fees: 420, hires: 2, shifts: 1, lastDay: today, lastFees: 420 });
  // A repeated play (or the same day under another version) adds nothing.
  assert.equal(addShift(first, today, today, shift(600)), null);
  // An archive shift adds nothing.
  assert.equal(addShift(first, '2026-12-01', today, shift(600)), null);
  // The next day counts again.
  const second = addShift(first, '2026-12-10', '2026-12-10', shift(500));
  assert.equal(second?.fees, 920);
  assert.equal(second?.shifts, 2);
});

void test('promotion: rankBefore takes away the last day counted', () => {
  const today = '2026-12-09';
  const after = addShift(EMPTY_CAREER, today, today, shift(420));
  assert.ok(after);
  const c = careerFrom(after);
  assert.equal(rankBefore(c, today), 0);
  assert.equal(c.rank, 1);
  assert.equal(rankBefore(c, '2026-12-01'), null);
});

void test('hires: a hired team counts each person', () => {
  assert.equal(hiresIn(shift(0, ['great', 'great', 'great'])), 3);
  assert.equal(hiresIn(shift(0, ['rejected'])), 0);
});

void test('grade: S to D from the share of perfect', () => {
  assert.equal(gradeFor(700, 700).grade, 'S');
  assert.equal(gradeFor(665, 700).grade, 'S');
  assert.equal(gradeFor(664, 700).grade, 'A');
  assert.equal(gradeFor(560, 700).grade, 'A');
  assert.equal(gradeFor(455, 700).grade, 'B');
  assert.equal(gradeFor(315, 700).grade, 'C');
  assert.equal(gradeFor(314, 700).grade, 'D');
  assert.equal(gradeFor(0, 0).grade, 'D');
  for (const g of GRADES) assert.ok(g.verdict.length > 0 && g.verdict.length <= 80, g.verdict);
});

void test('beatPercent: share of the other players with a lower score', () => {
  assert.equal(beatPercent({}, 400), null);
  assert.equal(beatPercent({ '400': 1 }, 400), null);
  assert.equal(beatPercent({ '300': 3, '400': 1 }, 400), 100);
  assert.equal(beatPercent({ '300': 1, '400': 2, '500': 1 }, 400), 33);
  assert.equal(beatPercent({ '500': 4, '400': 1 }, 400), 0);
});
