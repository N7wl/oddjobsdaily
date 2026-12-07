/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rating, ShiftJob } from '../../shared/types';
import {
  REPORT_CARD_MAX_MS,
  REPORT_CARD_MIN_MS,
  cardMoney,
  cardMoneyText,
  cardsFor,
  countValue,
  minusPace,
  paceFraction,
  paceLabel,
  paceOf,
  pacePercent,
  paceValueText,
  plusMoney,
  reportCardMs,
  toneFor,
  withheld,
  wordCount,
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
  assert.equal(paceValueText({ earned: 0, possible: 0 }), 'No jobs over yet');
  assert.equal(paceFraction({ earned: 50, possible: 200 }), 0.25);
  assert.equal(paceFraction({ earned: 300, possible: 200 }), 1);
});

void test('the pace label shows a percent, the value text keeps the exact amounts', () => {
  assert.equal(paceLabel({ earned: 149, possible: 400 }), '37% of the pay so far');
  assert.equal(paceValueText({ earned: 149, possible: 400 }), '$149 of $400 so far, 37%');
  assert.equal(paceLabel({ earned: 0, possible: 90 }), '0% of the pay so far');
  assert.equal(paceLabel({ earned: 90, possible: 90 }), '100% of the pay so far');
});

void test('pacePercent rounds down, so 100% means every dollar', () => {
  assert.equal(pacePercent({ earned: 0, possible: 0 }), 0);
  assert.equal(pacePercent({ earned: 29, possible: 100 }), 29);
  assert.equal(pacePercent({ earned: 57, possible: 100 }), 57);
  assert.equal(pacePercent({ earned: 399, possible: 400 }), 99);
  assert.equal(pacePercent({ earned: 1, possible: 400 }), 0);
  assert.equal(pacePercent({ earned: 500, possible: 400 }), 100);
});

void test('cards not shown yet hold back their pay and earnings', () => {
  const cards = [report('a', 0, 30, 'great', 2), report('b', 1, 60, 'messy', 2), report('c', 1, 40, 'missed', 2)];
  assert.deepEqual(withheld(cards, 0), { earned: 18, possible: 100 });
  assert.deepEqual(withheld(cards, 2), { earned: 0, possible: 0 });
  assert.deepEqual(minusPace({ earned: 90, possible: 210 }, withheld(cards, 0)), { earned: 72, possible: 110 });
});

void test('report cards show the full pay beside what was earned, except for great', () => {
  assert.deepEqual(cardMoney(27, 90, 'messy'), { earned: '+$27', of: 'of $90' });
  assert.equal(cardMoneyText(cardMoney(27, 90, 'messy')), '+$27 of $90');
  assert.equal(cardMoneyText(cardMoney(54, 90, 'ok')), '+$54 of $90');
  assert.equal(cardMoneyText(cardMoney(90, 90, 'great')), '+$90');
  assert.equal(cardMoney(90, 90, 'great').of, null);
  assert.equal(cardMoneyText(cardMoney(0, 90, 'missed')), '+$0 of $90');
  assert.equal(cardMoneyText(cardMoney(0, 90, 'disaster')), '+$0 of $90');
});

void test('moves on report cards: mogged is great, announced shows only what it earned', () => {
  assert.equal(cardMoneyText(cardMoney(90, 90, 'great', 'mog')), '+$90');
  assert.equal(cardMoneyText(cardMoney(180, 90, 'great', 'announce')), '+$180');
  assert.equal(cardMoneyText(cardMoney(0, 90, 'ok', 'announce')), '+$0');
  assert.equal(cardMoneyText(cardMoney(0, 90, 'disaster', 'announce')), '+$0');
});

void test('pace counts an announced job at double pay, so earned never passes possible', () => {
  const great = report('a', 0, 90, 'great', 1);
  const announced: ReturnedJob = { ...great, result: { ...great.result, earned: 180, move: 'announce' } };
  const flop = report('b', 0, 50, 'ok', 1);
  const flopped: ReturnedJob = { ...flop, result: { ...flop.result, earned: 0, move: 'announce' } };
  const mogged: ReturnedJob = { ...great, result: { ...great.result, move: 'mog' } };
  assert.deepEqual(paceOf([announced, flopped]), { earned: 180, possible: 280 });
  assert.deepEqual(paceOf([mogged]), { earned: 90, possible: 90 });
  assert.equal(pacePercent(paceOf([announced])), 100);
});

void test('wordCount counts words across any spacing', () => {
  assert.equal(wordCount('Haul the piano'), 3);
  assert.equal(wordCount('  two   words\n'), 2);
  assert.equal(wordCount(''), 0);
});

void test('reportCardMs is 1.5 s plus 250 ms a word, from 3.5 s to 8 s', () => {
  // 3 + 6 words: 1500 + 9 * 250 = 3750.
  assert.equal(reportCardMs('Haul the piano', 'It went up the stairs fine.'), 3750);
  // Short text is held for the minimum.
  assert.equal(reportCardMs('Dog walk', 'Done.'), REPORT_CARD_MIN_MS);
  assert.equal(REPORT_CARD_MIN_MS, 3500);
  // 8 words exactly reaches the minimum: 1500 + 8 * 250 = 3500.
  assert.equal(reportCardMs('one two three', 'four five six seven eight'), 3500);
  // 26 words reaches the maximum exactly; more is capped.
  const many = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
  assert.equal(reportCardMs(many(4), many(22)), 8000);
  assert.equal(reportCardMs(many(10), many(60)), REPORT_CARD_MAX_MS);
  assert.equal(REPORT_CARD_MAX_MS, 8000);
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
