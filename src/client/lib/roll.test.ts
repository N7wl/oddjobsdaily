import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NEAR_POINTS, isNear, nearWords, rollHires, rollLine, rollRule } from './roll.ts';

void test('a roll hires exactly when it is under the fit, for every fit and roll', () => {
  for (let fit = 0; fit <= 100; fit++) {
    for (let roll = 0; roll <= 99; roll++) {
      assert.equal(rollHires(fit, roll), roll < fit, `fit ${fit}, roll ${roll}`);
    }
  }
  // 100% always hires and 0% never does.
  assert.equal(rollHires(100, 99), true);
  assert.equal(rollHires(0, 0), false);
});

void test('a near thing is a roll within NEAR_POINTS of the fit; never at 0% or 100%', () => {
  assert.equal(isNear(60, 61), true);
  assert.equal(isNear(60, 59), true);
  assert.equal(isNear(60, 60 + NEAR_POINTS + 1), false);
  assert.equal(isNear(60, 60 - NEAR_POINTS - 2), false);
  assert.equal(isNear(100, 99), false);
  assert.equal(isNear(0, 0), false);
});

void test('the roll line states the roll and the rule; the near words match the result', () => {
  assert.equal(rollLine(43, 94), 'Rolled 94. Under 43 hires.');
  assert.equal(rollLine(0, 12), 'Rolled 12. Nothing hires at 0%.');
  assert.equal(rollLine(100, 99), 'Rolled 99. Every roll hires at 100%.');
  assert.equal(rollRule(1), 'Under 1 hires.');
  assert.equal(nearWords(60, 61), 'So close.');
  assert.equal(nearWords(60, 59), 'Just made it.');
  assert.equal(nearWords(60, 5), null);
  assert.equal(nearWords(100, 99), null);
  for (let fit = 1; fit < 100; fit++) {
    for (let roll = 0; roll <= 99; roll++) {
      const words = nearWords(fit, roll);
      if (words !== null) assert.equal(words === 'Just made it.', roll < fit, `fit ${fit}, roll ${roll}`);
    }
  }
});
