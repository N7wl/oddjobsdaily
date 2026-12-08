/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resultsUpTo } from '../../shared/engine.ts';
import type { Assignment } from '../../shared/types.ts';
import {
  REPORT_CARD_MAX_MS,
  REPORT_CARD_MIN_MS,
  cardMoney,
  cardMoneyText,
  cardsFor,
  countValue,
  hired,
  minusPace,
  paceFraction,
  paceLabel,
  paceOf,
  pacePercent,
  paceValueText,
  plusMoney,
  reportCardMs,
  reportsOf,
  toneFor,
  withheld,
  wordCount,
} from './feedback.ts';
import { crowdLine } from './liveHour.ts';
import { NINE_AM, testPuzzle } from './testShift.ts';

const puzzle = testPuzzle();
const reportsAt = (moves: Assignment[], hour: number) =>
  reportsOf(puzzle.jobs, resultsUpTo(puzzle, moves, hour));

void test('a report card stays up 1.5 s plus 250 ms a word, within 3.5 s to 8 s', () => {
  assert.equal(wordCount('  two   words '), 2);
  assert.equal(reportCardMs('Short', 'Line.'), REPORT_CARD_MIN_MS);
  assert.equal(reportCardMs('A five word job title', 'And a line of seven more words.'), 1500 + 250 * 12);
  const long = Array.from({ length: 60 }, () => 'word').join(' ');
  assert.equal(reportCardMs('Title', long), REPORT_CARD_MAX_MS);
});

void test('tones: hired great, hired just, and red for rejected or missed', () => {
  assert.equal(toneFor('great'), 'great');
  assert.equal(toneFor('ok'), 'ok');
  assert.equal(toneFor('rejected'), 'bad');
  assert.equal(toneFor('missed'), 'bad');
  assert.equal(hired('great'), true);
  assert.equal(hired('ok'), true);
  assert.equal(hired('rejected'), false);
  assert.equal(hired('missed'), false);
});

void test('nothing is reported while interviews run', () => {
  assert.deepEqual(reportsAt(NINE_AM, 0), []);
  assert.deepEqual(cardsFor(reportsAt(NINE_AM, 0), 0, []), []);
});

void test('one card per applicant on a normal post, with walk-ins on the hire cards', () => {
  const cards = cardsFor(reportsAt(NINE_AM, 1), 1, ['q1', 'q2']);
  assert.deepEqual(
    cards.map((c) => [c.key, c.kind, c.rating, c.shown, c.fee]),
    [
      ['p1:w1', 'applicant', 'great', 40, 40],
      ['p2:w3', 'applicant', 'great', 30, 30],
      ['p2:w4', 'applicant', 'rejected', 0, 30],
    ]
  );
  assert.deepEqual(
    cards.map((c) => c.walkInIds),
    [['q1'], ['q2'], []]
  );
  // only the rejected applicant's trait is revealed
  assert.deepEqual(
    cards.map((c) => c.revealedIds),
    [[], [], ['w4']]
  );
  assert.deepEqual(
    cards.map((c) => c.lastOfPost),
    [true, false, true]
  );
  assert.equal(cards[2]?.line, 'W4 came back.');
  assert.ok(cards.every((c) => c.at === 1));
});

void test('a post that closed with nobody sent gets a missed card, after the others', () => {
  const moves: Assignment[] = [...NINE_AM, { jobId: 'p1', workerIds: ['w2'], hour: 1 }];
  // p1 was sent at 9am already, so the second send is skipped by the engine
  const cards = cardsFor(reportsAt(moves, 2), 2, []);
  assert.deepEqual(
    cards.map((c) => [c.key, c.kind, c.rating]),
    [['p4:missed', 'missed', 'missed']]
  );
  // Nobody sent: the line blames the crowd that applied instead.
  const job = cards[0]?.job;
  assert.ok(job);
  assert.equal(cards[0]?.line, crowdLine(job));
  assert.equal(cards[0]?.possible, 50);
  assert.equal(cards[0]?.earned, 0);
});

void test('the team post is one card with one amount', () => {
  const moves: Assignment[] = [...NINE_AM, { jobId: 'p3', workerIds: ['w5', 'q1', 'q2'], hour: 1 }];
  // Code 4 + 4 + 3 = 11 against 9: all hired
  const cards = cardsFor(reportsAt(moves, 3), 3, ['q3']);
  assert.equal(cards.length, 1);
  const card = cards[0];
  assert.ok(card);
  assert.equal(card.kind, 'team');
  assert.equal(card.rating, 'great');
  assert.equal(card.shown, 100);
  assert.equal(card.earned, 100);
  assert.equal(card.possible, 100);
  assert.deepEqual(card.workerIds, ['w5', 'q1', 'q2']);
  assert.deepEqual(card.revealedIds, []);
  assert.deepEqual(card.walkInIds, ['q3']);
});

void test('a rejected team reveals all three traits and brings nobody', () => {
  const moves: Assignment[] = [...NINE_AM, { jobId: 'p3', workerIds: ['w2', 'w4', 'q2'], hour: 1 }];
  // Code 2 + 1 + 3 = 6 against 9: all rejected
  const card = cardsFor(reportsAt(moves, 3), 3, [])[0];
  assert.ok(card);
  assert.equal(card.rating, 'rejected');
  assert.equal(card.shown, 0);
  assert.deepEqual(card.revealedIds, ['w2', 'w4', 'q2']);
  assert.deepEqual(card.walkInIds, []);
});

void test('the cards of an hour add up to what the posts earned and could pay', () => {
  const reports = reportsAt(NINE_AM, 1);
  const cards = cardsFor(reports, 1, ['q1', 'q2']);
  const total = paceOf(reports);
  // p1: 40 of 40. p2: 30 of 60 (two openings, one rejection).
  assert.deepEqual(total, { earned: 70, possible: 100 });
  assert.deepEqual(withheld(cards, -1), total);
  assert.deepEqual(withheld(cards, 0), { earned: 30, possible: 60 });
  assert.deepEqual(withheld(cards, 2), { earned: 0, possible: 0 });
  assert.deepEqual(minusPace(total, withheld(cards, 0)), { earned: 40, possible: 40 });
});

void test('an opening left empty counts against the pace on the last card of its post', () => {
  const moves: Assignment[] = [{ jobId: 'p2', workerIds: ['w3'], hour: 0 }];
  const cards = cardsFor(reportsAt(moves, 1), 1, ['q1']);
  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.earned, 30);
  assert.equal(cards[0]?.possible, 60);
  assert.equal(cards[0]?.result.missedSlots, 1);
});

void test('pace meter: empty until a post is finished, then a rounded-down percent', () => {
  const none = { earned: 0, possible: 0 };
  assert.equal(paceFraction(none), 0);
  assert.equal(pacePercent(none), 0);
  assert.equal(paceLabel(none), 'No results yet');
  assert.equal(paceValueText(none), 'No results yet');
  const some = { earned: 29, possible: 100 };
  assert.equal(pacePercent(some), 29);
  assert.equal(paceLabel(some), '29% of the fees so far');
  assert.equal(paceValueText(some), '$29 of $100 so far, 29%');
  assert.equal(pacePercent({ earned: 199, possible: 200 }), 99);
  assert.equal(paceFraction({ earned: 50, possible: 200 }), 0.25);
  assert.equal(paceFraction({ earned: 300, possible: 200 }), 1);
});

void test('card money: the full fee shows alone, anything less shows what it was out of', () => {
  assert.equal(plusMoney(30), '+$30');
  assert.equal(plusMoney(0), '+$0');
  assert.equal(plusMoney(-10), '-$10');
  assert.deepEqual(cardMoney(40, 40, 'great'), { earned: '+$40', of: null });
  assert.deepEqual(cardMoney(40, 40, 'ok'), { earned: '+$40', of: null });
  assert.equal(cardMoneyText(cardMoney(0, 40, 'rejected')), '+$0 of $40');
  assert.equal(cardMoneyText(cardMoney(0, 60, 'missed')), '+$0 of $60');
  assert.equal(cardMoneyText(cardMoney(40, 40, 'great')), '+$40');
});

void test('the count-up eases out and lands exactly on the target', () => {
  assert.equal(countValue(0, 90, 0), 0);
  assert.equal(countValue(0, 90, 1), 90);
  assert.equal(countValue(0, 90, 2), 90);
  assert.equal(countValue(40, 40, 0.5), 40);
  const mid = countValue(0, 100, 0.5);
  assert.ok(mid > 50 && mid < 100, 'past half way at half time');
});
