// Dealing: no normal post repeats within its gap (3 days when the pool has
// 52+ posts, else 2: repeatGapFor) and no team post within
// TEAM_REPEAT_GAP_DAYS (separate decks, replayed from DEAL_EPOCH).
// Checked over 60 days for the dealt hands and the generated puzzles.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CONTENT } from './content/index.ts';
import {
  DEAL_EPOCH,
  REPEAT_GAP_DAYS,
  SMALL_POOL_REPEAT_GAP_DAYS,
  BIG_REPEAT_GAP_DAYS,
  TEAM_REPEAT_GAP_DAYS,
  dealHand,
  generatePuzzle,
  repeatGapFor,
} from './engine.ts';
import { NO_MODS, post } from './fixtures.test.ts';

const DAYS = 60;
const DAY_MS = 86_400_000;
const dayFrom = (start: string, offset: number): string =>
  new Date(Date.parse(`${start}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);

const assertNoRepeats = (label: string, idsByDay: string[][], days: string[], gap: number): void => {
  for (let d = 0; d < idsByDay.length; d++) {
    const today = idsByDay[d] ?? [];
    assert.equal(new Set(today).size, today.length, `${label} ${days[d]}: dealt twice in a day`);
    for (let k = 1; k <= gap && d + k < idsByDay.length; k++) {
      const later = new Set(idsByDay[d + k]);
      const again = today.filter((id) => later.has(id));
      assert.deepEqual(again, [], `${label}: ${again.join(', ')} on ${days[d]} and again on ${days[d + k]}`);
    }
  }
};

const REAL_GAP = repeatGapFor(CONTENT.posts.length);

void test('repeatGapFor: 3 days from 52 normal posts up, else 2', () => {
  assert.equal(REPEAT_GAP_DAYS, 3);
  assert.equal(SMALL_POOL_REPEAT_GAP_DAYS, 2);
  assert.deepEqual([45, 51, 52, 60].map(repeatGapFor), [2, 2, 3, 3]);
});

void test(`generated puzzles: no normal post repeats within ${REAL_GAP} days, no team post within ${TEAM_REPEAT_GAP_DAYS}`, () => {
  const days = Array.from({ length: DAYS }, (_, i) => dayFrom('2026-12-07', i));
  const puzzles = days.map((day) => generatePuzzle(day, NO_MODS));
  assertNoRepeats('normal', puzzles.map((p) => p.jobs.filter((j) => !j.team).map((j) => j.id)), days, REAL_GAP);
  assertNoRepeats('team', puzzles.map((p) => p.jobs.filter((j) => j.team).map((j) => j.id)), days, TEAM_REPEAT_GAP_DAYS);
  const big = puzzles.map((p) => p.jobs.filter((j) => j.tier === 'big').map((j) => j.id));
  for (const ids of big) assert.equal(ids.length, 1, 'exactly one Big Tech post a shift');
  assertNoRepeats('big tech', big, days, BIG_REPEAT_GAP_DAYS);
  // Over 60 days every Big Tech post comes up.
  assert.equal(new Set(big.flat()).size, CONTENT.bigPosts?.length);
});

void test('dealt hands: 13 normal posts and 1 team post a day, no repeats within the gaps', () => {
  const days = Array.from({ length: DAYS }, (_, i) => dayFrom(DEAL_EPOCH, i));
  const hands = days.map((day) => dealHand(day, CONTENT.posts, CONTENT.teamPosts, CONTENT.bigPosts));
  for (const h of hands) {
    assert.equal(h.posts.length, 13);
    assert.equal(h.teamPosts.length, 1);
    assert.equal(h.bigPosts.length, 1);
    assert.ok(h.bigPosts.every((p) => p.tier === 'big') && [...h.posts, ...h.teamPosts].every((p) => p.tier === 'normal'));
    assert.ok(h.posts.every((p) => !p.team) && h.teamPosts.every((p) => p.team));
  }
  assertNoRepeats('normal hands', hands.map((h) => h.posts.map((p) => p.id)), days, REAL_GAP);
  assertNoRepeats('team hands', hands.map((h) => h.teamPosts.map((p) => p.id)), days, TEAM_REPEAT_GAP_DAYS);
  assertNoRepeats('big tech hands', hands.map((h) => h.bigPosts.map((p) => p.id)), days, BIG_REPEAT_GAP_DAYS);
  // The Big Tech deck is its own: dealing it changes nothing about the other two.
  const without = days.map((day) => dealHand(day, CONTENT.posts, CONTENT.teamPosts));
  assert.deepEqual(
    hands.map((h) => [...h.posts, ...h.teamPosts].map((p) => p.id)),
    without.map((h) => [...h.posts, ...h.teamPosts].map((p) => p.id))
  );
  assert.ok(without.every((h) => h.bigPosts.length === 0));
});

void test('pools of 45 (gap 2) and 52 (gap 3) normal posts never repeat within their gap', () => {
  const teams = Array.from({ length: 6 }, (_, i) => post(`t${i}`, { muscle: 9 }, { team: true }));
  const days = Array.from({ length: DAYS }, (_, i) => dayFrom(DEAL_EPOCH, i));
  for (const [size, gap] of [[45, 2], [52, 3], [60, 3]] as const) {
    const pool = Array.from({ length: size }, (_, i) => post(`n${String(i).padStart(2, '0')}`, { muscle: 3 }));
    assert.equal(repeatGapFor(pool.length), gap);
    const hands = days.map((day) => dealHand(day, pool, teams));
    assertNoRepeats(`${size}-pool`, hands.map((h) => h.posts.map((p) => p.id)), days, gap);
    assertNoRepeats('6 team posts', hands.map((h) => h.teamPosts.map((p) => p.id)), days, TEAM_REPEAT_GAP_DAYS);
  }
});

void test('dealing is deterministic and ignores pool order', () => {
  const ids = (day: string, reverse: boolean): string[] => {
    const posts = reverse ? [...CONTENT.posts].reverse() : CONTENT.posts;
    const h = dealHand(day, posts, CONTENT.teamPosts);
    return [...h.posts, ...h.teamPosts].map((p) => p.id);
  };
  assert.deepEqual(ids('2026-12-20', false), ids('2026-12-20', false));
  assert.deepEqual(ids('2026-12-20', true).sort(), ids('2026-12-20', false).sort());
});

void test('every post gets dealt: the decks cycle through the whole pool', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const h = dealHand(dayFrom(DEAL_EPOCH, i), CONTENT.posts, CONTENT.teamPosts);
    for (const p of [...h.posts, ...h.teamPosts]) seen.add(p.id);
  }
  assert.equal(seen.size, CONTENT.posts.length + CONTENT.teamPosts.length);
});

void test('a pool too small for the gap still deals a full hand', () => {
  const tiny = Array.from({ length: 13 }, (_, i) => post(`tiny-${i}`, { muscle: 3 }));
  const team = [post('only-team', { muscle: 9 }, { team: true })];
  for (let i = 0; i < 5; i++) {
    const h = dealHand(dayFrom(DEAL_EPOCH, i), tiny, team);
    assert.equal(h.posts.length, 13);
    assert.equal(h.teamPosts.length, 1);
  }
});
