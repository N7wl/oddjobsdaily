/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIT_SELECTOR, MIN_FIT, fitScale } from './fitText.ts';

void test('text that fits keeps its size', () => {
  assert.deepEqual(fitScale(52, 40), { scale: 1, wrap: false });
  assert.deepEqual(fitScale(52, 52), { scale: 1, wrap: false });
  // sub-pixel rounding is not overflow
  assert.deepEqual(fitScale(52, 52.4), { scale: 1, wrap: false });
});

void test('text a little too wide shrinks just enough, rounded down', () => {
  // 52 px of room for 60 px of text: 52 / 60 = 0.866...
  assert.deepEqual(fitScale(52, 60), { scale: 0.86, wrap: false });
  const { scale } = fitScale(52, 61);
  assert.ok(61 * scale <= 52, 'the shrunk text fits');
});

void test('padding and borders do not shrink with the text', () => {
  // 6 px of padding: 46 px of room for 54 px of text
  assert.deepEqual(fitScale(52, 60, 6), { scale: 0.85, wrap: false });
  assert.ok(fitScale(52, 60, 6).scale < fitScale(52, 60).scale);
});

void test('text far too wide stops at the smallest size and wraps', () => {
  assert.deepEqual(fitScale(52, 100), { scale: MIN_FIT, wrap: true });
  // a box with no room at all
  assert.deepEqual(fitScale(4, 40, 6), { scale: MIN_FIT, wrap: true });
});

void test('the smallest size is still readable at the 12 px label size', () => {
  assert.ok(12 * MIN_FIT >= 8.5);
});

void test('the fitter covers the fixed-size boxes the layout relies on', () => {
  for (const cls of [
    '.post-pay',
    '.post-facts',
    '.post-left',
    '.stamp',
    '.rate-chip',
    '.pick-ribbon',
    '.badge-name',
    '.badge-skills',
    '.badge-line',
    '.tcard-name',
    '.tcard-band',
    '.cvcard-name',
    '.cvcard-stats small',
    '.clock-card',
    '.clock-hour',
    '.game-name',
    '.earned-count',
    '.pace-label',
    '.report-money',
    '.need-count',
    '.skill-label',
    '.send-btn',
  ]) {
    assert.ok(FIT_SELECTOR.split(',').includes(cls), cls);
  }
});
