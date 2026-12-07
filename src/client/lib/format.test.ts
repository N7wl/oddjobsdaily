/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SKILLS, SKILL_LABEL, SKILL_SHORT, SKILL_SLOT_LABEL, needList } from './format.ts';

void test('players read Intelligence for the brains skill; the key stays brains', () => {
  assert.deepEqual(SKILLS, ['muscle', 'brains', 'charm']);
  assert.deepEqual(SKILL_LABEL, { muscle: 'MUSCLE', brains: 'INTELLIGENCE', charm: 'CHARM' });
  assert.deepEqual(SKILL_SLOT_LABEL, { muscle: 'MUSCLE', brains: 'INT', charm: 'CHARM' });
  assert.deepEqual(SKILL_SHORT, { muscle: 'MUS', brains: 'INT', charm: 'CHM' });
});

void test('needs list in MUSCLE, INTELLIGENCE, CHARM order', () => {
  assert.deepEqual(needList({ charm: 3, brains: 7 }), [
    { skill: 'brains', need: 7 },
    { skill: 'charm', need: 3 },
  ]);
});
