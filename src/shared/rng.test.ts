import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  hashString,
  mulberry32,
  randomInt,
  shuffled,
  weightedIndex,
} from './rng.ts';

void test('hashString is a stable unsigned 32-bit hash', () => {
  assert.equal(hashString('2026-12-07:0'), hashString('2026-12-07:0'));
  assert.notEqual(hashString('2026-12-07:0'), hashString('2026-12-07:1'));
  assert.notEqual(hashString('2026-12-07:0'), hashString('2026-12-08:0'));
  for (const text of ['', 'a', '2026-12-07:39', 'x'.repeat(200)]) {
    const h = hashString(text);
    assert.ok(Number.isInteger(h) && h >= 0 && h <= 0xffffffff);
  }
});

void test('mulberry32 is deterministic and stays in [0, 1)', () => {
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  const c = mulberry32(12346);
  let differs = false;
  for (let i = 0; i < 1000; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
    if (x !== c()) differs = true;
  }
  assert.ok(differs);
});

void test('randomInt covers the whole range', () => {
  const rng = mulberry32(7);
  const seen = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const n = randomInt(rng, 6);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 6);
    seen.add(n);
  }
  assert.equal(seen.size, 6);
});

void test('shuffled returns a permutation and leaves the input alone', () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = shuffled(mulberry32(99), input);
  assert.deepEqual(input, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...out].sort((x, y) => x - y), input);
  assert.deepEqual(out, shuffled(mulberry32(99), input));
  assert.deepEqual(shuffled(mulberry32(1), []), []);
});

void test('weightedIndex follows the weights', () => {
  const rng = mulberry32(2026);
  const counts = [0, 0, 0];
  for (let i = 0; i < 4000; i++) {
    const index = weightedIndex(rng, [1, 2, 1]);
    counts[index] = (counts[index] ?? 0) + 1;
  }
  assert.ok(Math.abs((counts[0] ?? 0) / 4000 - 0.25) < 0.04);
  assert.ok(Math.abs((counts[1] ?? 0) / 4000 - 0.5) < 0.04);
  assert.ok(Math.abs((counts[2] ?? 0) / 4000 - 0.25) < 0.04);
  assert.equal(weightedIndex(rng, []), 0);
  assert.equal(weightedIndex(rng, [0, 0]), 0);
  assert.equal(weightedIndex(rng, [0, 5, 0]), 1);
});
