// No job repeats within REPEAT_GAP_DAYS days (dealt from per-kind shuffled
// decks, replayed from DEAL_EPOCH). Checked over 60 days on the real content
// and on the fixture pool, for the dealt hands and the generated puzzles.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { JOBS, WORKERS } from './content/index.ts';
import { DEAL_EPOCH, REPEAT_GAP_DAYS, dealHand, generatePuzzleFrom } from './engine.ts';
import { FIXTURE_POOL, NO_MODS, job } from './fixtures.test.ts';
import type { JobDef } from './types.ts';

const DAYS = 60;
const DAY_MS = 86_400_000;
const dayFrom = (start: string, offset: number): string =>
  new Date(Date.parse(`${start}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);

const handIds = (day: string, pool: JobDef[]): string[] => {
  const hand = dealHand(day, pool);
  return [...hand.solos, ...hand.crews].map((j) => j.id);
};

const assertNoRepeats = (label: string, idsByDay: string[][], days: string[]): void => {
  for (let d = 0; d < idsByDay.length; d++) {
    const today = idsByDay[d] ?? [];
    assert.equal(new Set(today).size, today.length, `${label} ${days[d]}: a job is dealt twice`);
    for (let k = 1; k <= REPEAT_GAP_DAYS && d + k < idsByDay.length; k++) {
      const later = new Set(idsByDay[d + k]);
      const again = today.filter((id) => later.has(id));
      assert.deepEqual(again, [], `${label}: ${again.join(', ')} on ${days[d]} and again on ${days[d + k]}`);
    }
  }
};

void test(`no job repeats within ${REPEAT_GAP_DAYS} days over ${DAYS} days of real puzzles`, () => {
  const days = Array.from({ length: DAYS }, (_, i) => dayFrom('2026-12-07', i));
  const ids = days.map((day) => generatePuzzleFrom(day, NO_MODS, WORKERS, JOBS).jobs.map((j) => j.id));
  assertNoRepeats('real content', ids, days);
  for (const list of ids) assert.ok(list.length >= 12 && list.length <= 14, `${list.length} jobs`);
});

void test(`dealt hands never repeat within ${REPEAT_GAP_DAYS} days (real content and fixture pool)`, () => {
  const days = Array.from({ length: DAYS }, (_, i) => dayFrom(DEAL_EPOCH, i));
  assertNoRepeats('real hands', days.map((day) => handIds(day, JOBS)), days);
  assertNoRepeats('fixture hands', days.map((day) => handIds(day, FIXTURE_POOL)), days);
});

void test('dealing is deterministic and ignores pool order', () => {
  const day = '2026-12-20';
  assert.deepEqual(handIds(day, JOBS), handIds(day, JOBS));
  assert.deepEqual(handIds(day, [...JOBS].reverse()).sort(), handIds(day, JOBS).sort());
});

void test('every job is dealt: the decks cycle through the whole pool', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) for (const id of handIds(dayFrom(DEAL_EPOCH, i), JOBS)) seen.add(id);
  assert.equal(seen.size, JOBS.length);
});

void test('a pool too small for the gap still deals a full shift', () => {
  const tiny = Array.from({ length: 12 }, (_, i) => job(`tiny-${String(i)}`, ['food'], { muscle: 3 }, 1, 20));
  for (let i = 0; i < 5; i++) {
    const hand = dealHand(dayFrom(DEAL_EPOCH, i), tiny);
    assert.equal(hand.solos.length + hand.crews.length, 12);
  }
});
