import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NEAR_POINTS, inGreen, restX, rollPath } from './roll.ts';

void test('the ball rests in green exactly when the engine hired (roll < fit), for every fit and roll', () => {
  for (let fit = 0; fit <= 100; fit++) {
    for (let roll = 0; roll <= 99; roll++) {
      assert.equal(
        inGreen(restX(roll), fit),
        roll < fit,
        `fit ${fit}, roll ${roll}`
      );
    }
  }
});

void test('the path ends on the resting spot, stays inside the field and slows down', () => {
  for (const [fit, roll] of [
    [75, 12],
    [75, 74],
    [75, 75],
    [33, 90],
    [100, 99],
    [0, 0],
  ] as const) {
    const path = rollPath(fit, roll, `p:${fit}:${roll}`);
    assert.equal(path.rest.x, restX(roll));
    assert.ok(path.rest.y >= 0.2 && path.rest.y <= 0.8);
    assert.deepEqual(path.at(1), path.rest);
    assert.deepEqual(path.at(2), path.rest);
    let early = 0;
    let late = 0;
    for (let i = 0; i < 200; i++) {
      const a = path.at(i / 200);
      const b = path.at((i + 1) / 200);
      assert.ok(
        a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1,
        `outside the field at ${i}`
      );
      const step = Math.hypot(b.x - a.x, b.y - a.y);
      if (i < 20) early += step;
      if (i >= 180) late += step;
    }
    assert.ok(
      late < early / 20,
      `fit ${fit} roll ${roll}: the last tenth moves ${late}, the first ${early}`
    );
  }
});

void test('the same roll always takes the same path; a near miss crosses the edge of green at the end', () => {
  const a = rollPath(60, 61, 'post:w1');
  const b = rollPath(60, 61, 'post:w1');
  assert.deepEqual(
    [a.at(0.3), a.at(0.8), a.rest],
    [b.at(0.3), b.at(0.8), b.rest]
  );
  // Rejected by a point: the ball was in green shortly before it stopped just outside.
  assert.equal(a.near, true);
  assert.equal(inGreen(a.rest.x, 60), false);
  assert.equal(inGreen(a.at(0.6).x, 60), true);
  // Hired by a point: it was outside green shortly before it stopped just inside.
  const lucky = rollPath(60, 59, 'post:w1');
  assert.equal(inGreen(lucky.rest.x, 60), true);
  assert.equal(inGreen(lucky.at(0.6).x, 60), false);
  // Far from the edge is not a near miss; 0% and 100% never are.
  assert.equal(rollPath(60, 60 + NEAR_POINTS + 1, 'k').near, false);
  assert.equal(rollPath(100, 99, 'k').near, false);
  assert.equal(rollPath(0, 0, 'k').near, false);
});
