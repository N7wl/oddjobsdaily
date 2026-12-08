import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readWant } from '../../shared/content/jargon.ts';
import { POSTS } from '../../shared/content/posts.ts';
import { SKILL_KEY, STAMP_KEY, TIP_TEXT, TOUR_TEXT } from './tutorial.ts';

void test('the skills key covers Code, Logic and Nepo, each with a phrase from a real post', () => {
  assert.deepEqual(
    SKILL_KEY.map((k) => k.skill),
    ['muscle', 'brains', 'charm']
  );
  const lines = POSTS.flatMap((post) => post.wants ?? []);
  for (const { skill, example } of SKILL_KEY) {
    assert.ok(
      lines.some((line) => line.includes(example)),
      `"${example}" is not in any post's "What they want"`
    );
    // The phrase alone reads as that skill and no other, by the game's own jargon rules.
    assert.deepEqual(readWant(example).skills, [skill], `"${example}" should point at ${skill} only`);
  }
});

void test('the tutorial copy stays short enough for its bubble', () => {
  for (const text of [...Object.values(TOUR_TEXT), ...Object.values(TIP_TEXT)]) {
    assert.ok(text.length <= 90, `too long: ${text}`);
  }
  assert.equal(STAMP_KEY.length, 4);
});
