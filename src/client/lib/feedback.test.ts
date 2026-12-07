/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rating, ShiftJob } from '../../shared/types';
import {
  cardsFor,
  countValue,
  minusPace,
  paceFraction,
  paceLabel,
  paceOf,
  plusMoney,
  toneFor,
  withheld,
} from './feedback.ts';
import type { ReturnedJob } from './shiftState.ts';

const job = (id: string, arrives: number, pay: number): ShiftJob => ({
  id,
  title: `Job ${id}`,
  client: 'Client',
  blurb: 'Blurb',
  why: 'Why',
  tags: ['food'],
  needs: { muscle: 3 },
  teamMax: 1,
  duration: 1,
  pay,
  lines: { great: 'g', ok: 'o', messy: 'm', disaster: 'd', missed: 'x' },
  arrives,
  patience: 2,
});

const PCT: Record<Rating, number> = { great: 1, ok: 0.6, messy: 0.3, disaster: 0, missed: 0 };

const report = (id: string, arrives: number, pay: number, rating: Rating, backAt: number): ReturnedJob => ({
  job: job(id, arrives, pay),
  result: {
    jobId: id,
    workerIds: rating === 'missed' ? [] : ['pip'],
    hour: rating === 'missed' ? null : arrives,
    rating,
    earned: Math.round(pay * PCT[rating]),
    line: `${id} line`,
  },
  backAt,
});

void test('toneFor gives each rating its flash, disaster and missed share red', () => {
  assert.equal(toneFor('great'), 'great');
  assert.equal(toneFor('ok'), 'ok');
  assert.equal(toneFor('messy'), 'messy');
  assert.equal(toneFor('disaster'), 'bad');
  assert.equal(toneFor('missed'), 'bad');
});

void test('cardsFor keeps only the newest hour, teams before missed jobs, in arrival order', () => {
  const reports = [
    report('late', 3, 40, 'great', 4),
    report('gone', 1, 50, 'missed', 4),
    report('early', 2, 30, 'ok', 4),
    report('old', 1, 60, 'great', 3),
  ];
  assert.deepEqual(
    cardsFor(reports, 4).map((r) => r.job.id),
    ['early', 'late', 'gone']
  );
  assert.deepEqual(cardsFor(reports, 5), []);
});

void test('paceOf counts only finished jobs, full pay against earned', () => {
  const reports = [report('a', 0, 30, 'great', 1), report('b', 0, 100, 'ok', 2), report('c', 1, 80, 'missed', 3)];
  assert.deepEqual(paceOf(reports), { earned: 90, possible: 210 });
  assert.deepEqual(paceOf([]), { earned: 0, possible: 0 });
});

void test('the pace meter starts empty and labels plainly', () => {
  assert.equal(paceFraction({ earned: 0, possible: 0 }), 0);
  assert.equal(paceLabel({ earned: 0, possible: 0 }), 'No jobs over yet');
  assert.equal(paceLabel({ earned: 74, possible: 210 }), '$74 of $210 so far');
  assert.equal(paceFraction({ earned: 50, possible: 200 }), 0.25);
  assert.equal(paceFraction({ earned: 300, possible: 200 }), 1);
});

void test('cards not shown yet hold back their pay and earnings', () => {
  const cards = [report('a', 0, 30, 'great', 2), report('b', 1, 60, 'messy', 2), report('c', 1, 40, 'missed', 2)];
  assert.deepEqual(withheld(cards, 0), { earned: 18, possible: 100 });
  assert.deepEqual(withheld(cards, 2), { earned: 0, possible: 0 });
  assert.deepEqual(minusPace({ earned: 90, possible: 210 }, withheld(cards, 0)), { earned: 72, possible: 110 });
});

void test('plusMoney always signs the amount', () => {
  assert.equal(plusMoney(30), '+$30');
  assert.equal(plusMoney(0), '+$0');
});

void test('countValue eases from start to end in whole dollars', () => {
  assert.equal(countValue(0, 120, 0), 0);
  assert.equal(countValue(0, 120, 1), 120);
  assert.equal(countValue(0, 120, 2), 120);
  const mid = countValue(0, 120, 0.5);
  assert.ok(mid > 60 && mid < 120, `ease-out passes halfway early, got ${mid}`);
  assert.equal(Number.isInteger(countValue(10, 47, 0.37)), true);
  assert.equal(countValue(50, 50, 0.4), 50);
});
