/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SKILLS, SKILL_LABEL, SKILL_SHORT, needList } from './format.ts';

void test('players read Strength, Intelligence and Charm; the keys stay muscle, brains, charm', () => {
  assert.deepEqual(SKILLS, ['muscle', 'brains', 'charm']);
  assert.deepEqual(SKILL_LABEL, { muscle: 'STRENGTH', brains: 'INTELLIGENCE', charm: 'CHARM' });
  // The picker's narrow slots are all short, never a mix of short and full.
  assert.deepEqual(SKILL_SHORT, { muscle: 'STR', brains: 'INT', charm: 'CHA' });
});

void test('needs list in STRENGTH, INTELLIGENCE, CHARM order', () => {
  assert.deepEqual(needList({ charm: 3, brains: 7 }), [
    { skill: 'brains', need: 7 },
    { skill: 'charm', need: 3 },
  ]);
});
