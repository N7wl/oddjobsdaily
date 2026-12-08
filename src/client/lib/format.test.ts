/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChemistryHit, JobDef } from '../../shared/types.ts';
import {
  RATING_LABEL,
  SKILLS,
  backLabel,
  chemistryText,
  fillLine,
  hourLabel,
  leftLabel,
  lengthLabel,
  mutualConnections,
  needClue,
  needLevel,
  needList,
  payLabel,
  payShort,
  signedMoney,
  skillInitial,
  slotsLabel,
  traitEffect,
} from './format.ts';

type PostShape = Pick<JobDef, 'slots' | 'team' | 'pay' | 'duration'>;
const solo: PostShape = { slots: 1, team: false, pay: 40, duration: 1 };
const pair: PostShape = { slots: 2, team: false, pay: 30, duration: 2 };
const team: PostShape = { slots: 3, team: true, pay: 100, duration: 3 };

void test('skills keep their code keys and show as Code, Logic, Nepo', () => {
  assert.deepEqual(SKILLS, ['muscle', 'brains', 'charm']);
  assert.deepEqual(SKILLS.map(skillInitial), ['C', 'L', 'N']);
});

void test('needs list in Code, Logic, Nepo order', () => {
  assert.deepEqual(needList({ charm: 3, brains: 7 }), [
    { skill: 'brains', need: 7 },
    { skill: 'charm', need: 3 },
  ]);
});

void test('a need shows as a clue in three levels, never as its number', () => {
  // One person: normal posts ask for 2 to 6.
  assert.deepEqual([2, 3, 4, 5, 6].map((n) => needLevel(n, false)), ['some', 'some', 'solid', 'heavy', 'heavy']);
  // The team post asks three people for 9 to 13 between them.
  assert.deepEqual([9, 10, 11, 12, 13].map((n) => needLevel(n, true)), ['some', 'solid', 'solid', 'heavy', 'heavy']);
  assert.equal(needClue('muscle', 4, false), 'Code: solid');
  assert.equal(needClue('charm', 12, true), 'Nepo: heavy');
  for (let n = 0; n <= 15; n++) {
    assert.doesNotMatch(needClue('brains', n, false) + needClue('brains', n, true), /\d/);
  }
});

void test('ratings read as hiring outcomes', () => {
  assert.deepEqual(RATING_LABEL, { great: 'HIRED', ok: 'HIRED', rejected: 'REJECTED', missed: 'MISSED' });
});

void test('openings, pay and interview length', () => {
  assert.equal(slotsLabel(solo), '1 opening');
  assert.equal(slotsLabel(pair), '2 openings');
  assert.equal(slotsLabel(team), 'Team of 3');
  assert.equal(payLabel(solo), '$40 per hire');
  assert.equal(payLabel(team), '$100 for the team');
  assert.equal(payShort(solo), '$40');
  assert.equal(payShort(pair), '$30 each');
  assert.equal(payShort(team), '$100 team');
  assert.equal(lengthLabel(pair), '2 hr interview');
});

void test('time left and time back', () => {
  assert.equal(leftLabel(2), 'closes in 2 hr');
  assert.equal(leftLabel(1), 'last call');
  assert.equal(hourLabel(0), '9am');
  assert.equal(hourLabel(3), '12pm');
  assert.equal(hourLabel(8), '5pm');
  assert.equal(backLabel(2, 8), 'back at 11am');
  assert.equal(backLabel(8, 8), 'back at 5pm');
  assert.equal(backLabel(9, 8), 'back after closing');
});

void test('a trait names its tag by the on-screen label and its modifier', () => {
  assert.equal(traitEffect('meetings', -2), 'Lots of meetings -2');
  assert.equal(traitEffect('ai', 2), 'AI-first +2');
});

void test('lines get their names and a chemistry line its bonus', () => {
  assert.equal(fillLine('{worker} and {worker} left.', { worker: 'Kai' }), 'Kai and Kai left.');
  assert.equal(signedMoney(10), '+$10');
  assert.equal(signedMoney(-10), '-$10');
  const names: Record<string, string> = { a1: 'Ana', b2: 'Bo' };
  const hit: ChemistryHit = { ruleId: 'r', workerIds: ['a1', 'b2'], bonus: -10, line: '{a} and {b} argued.' };
  assert.equal(
    chemistryText(hit, (id) => names[id]),
    'Ana and Bo argued. (-$10)'
  );
  // a line the engine already filled is left alone
  assert.equal(
    chemistryText({ ...hit, bonus: 20, line: 'Ana and Bo clicked.' }, () => undefined),
    'Ana and Bo clicked. (+$20)'
  );
});

void test('the Nepo number reads as mutual connections, 2 up to 500+', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(mutualConnections),
    [
      '2 mutual connections',
      '12 mutual connections',
      '48 mutual connections',
      '150 mutual connections',
      '500+ mutual connections',
    ]
  );
  // burnt out below 1 or fired up above 5: the nearest end of the scale
  assert.equal(mutualConnections(0), '2 mutual connections');
  assert.equal(mutualConnections(6), '500+ mutual connections');
});
