// v4 engine rules (docs/RECRUITER_SPEC.md R1-R6, W1-W3, S1-S2), public API.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gradeFor } from './career.ts';
import { GAME_NAME } from './config.ts';
import { CONTENT } from './content/index.ts';
import {
  GENERATED_SKILL_SUM,
  SKILL_BUILDS,
  LAUNCH_DAY,
  FIRST_HOUR_POSTS,
  LAST_ARRIVAL_HOUR,
  allApplicants,
  arrivalCounts,
  applicantStates,
  buildShareText,
  canAssign,
  computeModifiers,
  dayString,
  earnedFor,
  effectiveSkill,
  fitFor,
  outcomeFor,
  rollFor,
  rollSeedFor,
  solvePlan,
  effectiveSkills,
  generatePuzzle,
  generatePuzzleFrom,
  hourLabel,
  resultsUpTo,
  scoreShift,
  shiftNumberFor,
  solvePerfect,
  starsFor,
  teamKey,
  teamLabel,
  visibleSkills,
} from './engine.ts';
import type { ContentPack } from './engine.ts';
import { NO_MODS, applicant, dayAt, must, post, puzzleOf, randomPlay, randomSmallPuzzle, rolled } from './fixtures.test.ts';
import type { ApplicantState, Assignment, Puzzle } from './types.ts';
import { mulberry32 } from './rng.ts';

const stateOf = (states: ApplicantState[], id: string): ApplicantState => must(states.find((s) => s.workerId === id));

const send = (jobId: string, workerIds: string[], hour: number): Assignment => ({ jobId, workerIds, hour });

// ---------------------------------------------------------------------------
// Days, labels
// ---------------------------------------------------------------------------

void test('dayString, shiftNumberFor, hourLabel', () => {
  assert.equal(dayString(new Date(Date.UTC(2026, 11, 7, 23, 59))), '2026-12-07');
  assert.equal(shiftNumberFor(LAUNCH_DAY), 1);
  assert.equal(shiftNumberFor('2026-12-08'), 2);
  assert.equal(shiftNumberFor('2027-01-07'), 32);
  assert.equal(shiftNumberFor('2026-12-06'), 0);
  assert.throws(() => shiftNumberFor('12/07/2026'));
  assert.deepEqual([0, 3, 4, 7, 8].map(hourLabel), ['9am', '12pm', '1pm', '4pm', '5pm']);
});

void test('teamKey sorts ids; teamLabel joins names', () => {
  assert.equal(teamKey(['b', 'a03', 'ada']), 'a03+ada+b');
  assert.equal(teamKey([]), '');
  assert.equal(teamLabel([]), '');
  assert.equal(teamLabel(['Pip']), 'Pip');
  assert.equal(teamLabel(['Pip', 'Kai']), 'Pip and Kai');
  assert.equal(teamLabel(['Pip', 'Kai', 'Bo']), 'Pip, Kai and Bo');
});

// ---------------------------------------------------------------------------
// R2-R4: skills, rating, pay, stars
// ---------------------------------------------------------------------------

void test('effective skill: base + trait (tag match) + status, never below 0; visible skills hide the trait', () => {
  const tagged = post('t', { muscle: 3 }, { tags: ['ai'] });
  const plain = post('p', { muscle: 3 }, { tags: ['office'] });
  const a = applicant('a', [3, 1, 2], 'ai', 2, 'firedUp');
  const b = applicant('b', [1, 1, 5], 'ai', -2, 'burntOut');
  assert.equal(effectiveSkill(a, tagged, 'muscle'), 6);
  assert.equal(effectiveSkill(a, plain, 'muscle'), 4);
  assert.equal(effectiveSkill(b, tagged, 'muscle'), 0);
  assert.equal(effectiveSkill(b, tagged, 'charm'), 2);
  assert.deepEqual(visibleSkills(a), { muscle: 4, brains: 2, charm: 3 });
  assert.deepEqual(visibleSkills(b), { muscle: 0, brains: 0, charm: 4 });
});

void test('effectiveSkills: one applicant or a combined team; throws on unknown ids', () => {
  const p = puzzleOf(
    [applicant('a', [3, 1, 2], 'ai', 2), applicant('b', [1, 4, 1], 'ai', -2)],
    [applicant('w', [2, 2, 2])],
    [post('t', { muscle: 9 }, { team: true, tags: ['ai'] })]
  );
  assert.deepEqual(effectiveSkills(p, ['a'], 't'), { muscle: 5, brains: 3, charm: 4 });
  assert.deepEqual(effectiveSkills(p, ['a', 'b', 'w', 'a'], 't'), { muscle: 7, brains: 7, charm: 6 });
  assert.deepEqual(effectiveSkills(p, [], 't'), { muscle: 0, brains: 0, charm: 0 });
  assert.throws(() => effectiveSkills(p, ['zz'], 't'));
  assert.throws(() => effectiveSkills(p, ['a'], 'nope'));
});

void test('fit: round(100 * sum of min(skill, need) / sum of needs) over the needed skills', () => {
  const one = post('p', { muscle: 4 });
  assert.equal(fitFor({ muscle: 4, brains: 0, charm: 0 }, one), 100);
  assert.equal(fitFor({ muscle: 9, brains: 0, charm: 0 }, one), 100);
  assert.equal(fitFor({ muscle: 3, brains: 9, charm: 9 }, one), 75);
  assert.equal(fitFor({ muscle: 1, brains: 0, charm: 0 }, one), 25);
  assert.equal(fitFor({ muscle: 0, brains: 5, charm: 5 }, one), 0);
  const two = post('q', { muscle: 4, brains: 2 });
  // Skill above one need does not fill the gap in the other: (2 + 2) / 6.
  assert.equal(fitFor({ muscle: 2, brains: 5, charm: 0 }, two), 67);
  assert.equal(fitFor({ muscle: 4, brains: 1, charm: 0 }, two), 83);
  assert.equal(fitFor({ muscle: 4, brains: 2, charm: 0 }, two), 100);
  assert.equal(fitFor({ muscle: 1, brains: 1, charm: 1 }, post('n', {})), 100);
  // The engine's own skills go in: trait and status included, the team post combined.
  const tagged = post('r', { muscle: 4 }, { tags: ['legacy'] });
  const fan = applicant('fan', [2, 1, 1], 'legacy', 2);
  const tired = applicant('tired', [4, 1, 1], 'office', 2, 'burntOut');
  assert.equal(outcomeFor([fan], tagged).fit, 100);
  assert.equal(outcomeFor([tired], tagged).fit, 75);
  const team = post('t', { muscle: 9 }, { team: true });
  assert.equal(outcomeFor([applicant('a', [3, 1, 1]), applicant('b', [3, 1, 1]), applicant('c', [2, 1, 1])], team).fit, 89);
});

void test('roll: a whole number 0-99 from the post seed and the sorted ids; the same send always rolls the same', () => {
  const job = { ...post('p', { muscle: 4 }), roll: rollSeedFor('2026-12-09', 'p') };
  const once = rollFor(job, ['b', 'a', 'c']);
  assert.ok(Number.isInteger(once) && once >= 0 && once <= 99);
  assert.equal(rollFor(job, ['b', 'a', 'c']), once);
  assert.equal(rollFor(job, ['c', 'b', 'a']), once);
  assert.equal(rollFor({ ...job }, ['a', 'b', 'c']), once);
  // The seed is the day and the post: another day or another post rolls afresh.
  assert.equal(rollSeedFor('2026-12-09', 'p'), rollSeedFor('2026-12-09', 'p'));
  assert.notEqual(rollSeedFor('2026-12-09', 'p'), rollSeedFor('2026-12-10', 'p'));
  assert.notEqual(rollSeedFor('2026-12-09', 'p'), rollSeedFor('2026-12-09', 'q'));
  // Rolls spread evenly: about a quarter land below 25, about three quarters below 75.
  const rolls = Array.from({ length: 4000 }, (_, seed) => rollFor({ ...job, roll: seed }, ['a']));
  const below = (n: number): number => rolls.filter((r) => r < n).length / rolls.length;
  assert.ok(Math.abs(below(25) - 0.25) < 0.03, `below 25: ${below(25)}`);
  assert.ok(Math.abs(below(75) - 0.75) < 0.03, `below 75: ${below(75)}`);
  assert.equal(new Set(rolls).size, 100);
});

void test('outcome: the fit % is the chance; 100 always hires, 0 never, hired means roll < fit', () => {
  const sure = applicant('sure', [4, 1, 1]);
  const close = applicant('close', [3, 1, 1]);
  const none = applicant('none', [0, 5, 5]);
  let hires = 0;
  for (let seed = 0; seed < 4000; seed++) {
    const job = { ...post('p', { muscle: 4 }), roll: seed };
    assert.deepEqual(outcomeFor([sure], job), { fit: 100, roll: rollFor(job, ['sure']), rating: 'great', ghosted: false });
    assert.equal(outcomeFor([none], job).rating, 'rejected');
    const o = outcomeFor([close], job);
    assert.equal(o.fit, 75);
    assert.equal(o.rating, o.roll < 75 ? 'ok' : 'rejected');
    assert.deepEqual(outcomeFor([close], job), o);
    if (o.rating === 'ok') hires++;
  }
  assert.ok(Math.abs(hires / 4000 - 0.75) < 0.03, `hired ${hires} of 4000 at 75%`);
});

void test('pay: a hire pays the full fee whatever the roll, rejected and missed pay 0', () => {
  assert.equal(earnedFor(50, 'great'), 50);
  assert.equal(earnedFor(50, 'ok'), 50);
  assert.equal(earnedFor(25, 'ok'), 25);
  assert.equal(earnedFor(50, 'rejected'), 0);
  assert.equal(earnedFor(50, 'missed'), 0);
});

void test('the same send gives the same result on every scoring of the day', () => {
  for (let offset = 0; offset < 5; offset++) {
    const p = generatePuzzle(dayAt(offset), NO_MODS);
    assert.ok(p.jobs.every((j) => j.roll === rollSeedFor(p.day, j.id)));
    const plan = solvePlan(p.workers, p.walkIns, p.jobs, p.chemistry).plan;
    const first = scoreShift(p, plan);
    assert.deepEqual(scoreShift(p, [...plan].reverse()), first);
    assert.deepEqual(scoreShift(generatePuzzle(dayAt(offset), NO_MODS), plan), first);
    // The perfect plan replays to the perfect score.
    assert.equal(first.score, p.perfectScore);
    for (const job of first.jobs) {
      for (const o of job.outcomes) {
        assert.equal(o.rating !== 'rejected', o.roll < o.fit, `${job.jobId}: roll ${o.roll} against fit ${o.fit}`);
        assert.equal(o.rating === 'great', o.fit === 100);
      }
    }
  }
});

void test('stars at 90% / 70% / 50% of perfect', () => {
  assert.equal(starsFor(90, 100), 3);
  assert.equal(starsFor(89, 100), 2);
  assert.equal(starsFor(70, 100), 2);
  assert.equal(starsFor(69, 100), 1);
  assert.equal(starsFor(50, 100), 1);
  assert.equal(starsFor(49, 100), 0);
  assert.equal(starsFor(0, 0), 0);
});

// ---------------------------------------------------------------------------
// R3: normal posts, each applicant judged alone
// ---------------------------------------------------------------------------

void test('normal 2-slot post: each applicant judged alone, own pay and line', () => {
  const p = puzzleOf(
    [applicant('a', [4, 1, 1]), applicant('b', [3, 3, 1]), applicant('c', [1, 1, 5])],
    [],
    // b (75% fit) rolls a hire, c (25% fit) rolls a rejection.
    [
      rolled(post('p', { muscle: 4 }, { slots: 2, pay: 50 }), [
        [['b'], (roll) => roll < 75],
        [['c'], (roll) => roll >= 25],
      ]),
    ]
  );
  const r = scoreShift(p, [send('p', ['b', 'a'], 0)]);
  const job = must(r.jobs[0]);
  assert.deepEqual(
    job.outcomes.map((o) => [o.workerId, o.rating, o.earned, o.fit]),
    [
      ['b', 'ok', 50, 75],
      ['a', 'great', 50, 100],
    ]
  );
  assert.equal(job.earned, 100);
  assert.equal(r.score, 100);
  assert.equal(job.missedSlots, 0);
  assert.deepEqual(job.chemistry, []);
  assert.equal(must(job.outcomes[0]).line, 'B scraped p (B and A).');
  assert.equal(must(job.outcomes[1]).line, 'A aced p (B and A).');
  assert.equal(job.line, 'B scraped p (B and A).');

  const half = must(scoreShift(p, [send('p', ['c'], 0)]).jobs[0]);
  assert.equal(must(half.outcomes[0]).rating, 'rejected');
  assert.equal(must(half.outcomes[0]).fit, 25);
  assert.equal(must(half.outcomes[0]).line, 'C flopped (c).');
  assert.equal(half.missedSlots, 1);
  assert.equal(half.earned, 0);
});

void test('missed post: no outcomes, every slot missed, the missed line', () => {
  const p = puzzleOf([applicant('a', [4, 1, 1])], [], [post('p', { muscle: 4 }, { slots: 2 })]);
  const job = must(scoreShift(p, []).jobs[0]);
  assert.deepEqual(job, {
    jobId: 'p',
    workerIds: [],
    hour: null,
    outcomes: [],
    missedSlots: 2,
    chemistry: [],
    earned: 0,
    line: 'Nobody took p.',
  });
});

// ---------------------------------------------------------------------------
// R4: the team post, all or nothing
// ---------------------------------------------------------------------------

void test('team post: combined skill, one rating, pay once on the first outcome', () => {
  // d, b and c together cover 8 of 9 (89% fit) and roll a hire.
  const team = rolled(post('t', { muscle: 9 }, { team: true, pay: 100, duration: 2 }), [[['d', 'b', 'c'], (roll) => roll < 89]]);
  const lobby = [applicant('a', [3, 1, 1]), applicant('b', [3, 1, 1]), applicant('c', [3, 1, 1]), applicant('d', [2, 1, 1])];
  const p = puzzleOf(lobby, [], [team]);
  const great = must(scoreShift(p, [send('t', ['a', 'b', 'c'], 0)]).jobs[0]);
  assert.deepEqual(great.outcomes.map((o) => [o.rating, o.earned]), [['great', 100], ['great', 0], ['great', 0]]);
  assert.equal(great.earned, 100);
  assert.equal(great.line, 'A aced t (A, B and C).');
  assert.ok(great.outcomes.every((o) => o.line === great.line));

  const ok = must(scoreShift(p, [send('t', ['d', 'b', 'c'], 0)]).jobs[0]);
  assert.deepEqual(ok.outcomes.map((o) => [o.rating, o.earned, o.fit]), [['ok', 100, 89], ['ok', 0, 89], ['ok', 0, 89]]);
  assert.equal(new Set(ok.outcomes.map((o) => o.roll)).size, 1);
  assert.equal(ok.earned, 100);
  assert.equal(ok.line, 'D scraped t (D, B and C).');
});

void test('team post rejected: everyone comes back with their own feedback line', () => {
  // 7 of 9 (78% fit), and the roll misses.
  const team = rolled(post('t', { muscle: 9 }, { team: true, pay: 100, duration: 2 }), [[['a', 'b', 'c'], (roll) => roll >= 78]]);
  const p = puzzleOf([applicant('a', [2, 1, 1]), applicant('b', [3, 1, 1]), applicant('c', [2, 1, 1])], [], [team]);
  const plays = [send('t', ['a', 'b', 'c'], 0)];
  const job = must(scoreShift(p, plays).jobs[0]);
  assert.deepEqual(job.outcomes.map((o) => o.rating), ['rejected', 'rejected', 'rejected']);
  assert.deepEqual(job.outcomes.map((o) => o.line), ['A flopped (a).', 'B flopped (b).', 'C flopped (c).']);
  assert.equal(job.earned, 0);
  const back = applicantStates(p, plays, 2);
  assert.ok(back.every((s) => s.where === 'lobby' && s.traitKnown && s.freeAt === 2));
});

// ---------------------------------------------------------------------------
// R5, R6, W1-W3: interviews, hires, returns, walk-ins
// ---------------------------------------------------------------------------

/** a (Code 5) gets hired anywhere Code is needed; z (all 1s) is always rejected. */
const walkInPuzzle = (): Puzzle =>
  puzzleOf(
    [applicant('a', [5, 1, 1]), applicant('b', [5, 1, 1]), applicant('z', [1, 1, 1])],
    [applicant('w1', [4, 1, 1]), applicant('w2', [4, 1, 1]), applicant('w3', [4, 1, 1])],
    [
      post('p1', { muscle: 3 }, { arrives: 0, duration: 1 }),
      post('p2', { muscle: 3 }, { arrives: 0, duration: 1 }),
      post('p3', { muscle: 3 }, { arrives: 0, duration: 3 }),
      post('p4', { muscle: 3 }, { arrives: 1, duration: 1 }),
      post('late', { muscle: 3 }, { arrives: 6, patience: 2, duration: 1 }),
      post('later', { muscle: 3 }, { arrives: 6, patience: 2, duration: 2 }),
    ]
  );

void test('W1: 9am lobby, the rest queued in order', () => {
  const p = walkInPuzzle();
  assert.deepEqual(allApplicants(p).map((w) => w.id), ['a', 'b', 'z', 'w1', 'w2', 'w3']);
  const s = applicantStates(p, [], 0);
  assert.deepEqual(s.map((x) => x.where), ['lobby', 'lobby', 'lobby', 'queued', 'queued', 'queued']);
  assert.deepEqual(s.map((x) => x.freeAt), [0, 0, 0, null, null, null]);
  assert.ok(s.every((x) => !x.traitKnown));
});

void test('R5/R6/W2: a hire is in interview, then leaves and pulls the next walk-in at the end hour', () => {
  const p = walkInPuzzle();
  const plays = [send('p1', ['a'], 0)];
  const at0 = applicantStates(p, plays, 0);
  assert.deepEqual(stateOf(at0, 'a'), { workerId: 'a', where: 'interview', traitKnown: false, freeAt: 1 });
  const at1 = applicantStates(p, plays, 1);
  assert.deepEqual(stateOf(at1, 'a'), { workerId: 'a', where: 'hired', traitKnown: false, freeAt: null });
  assert.deepEqual(stateOf(at1, 'w1'), { workerId: 'w1', where: 'lobby', traitKnown: false, freeAt: 1 });
  assert.equal(stateOf(at1, 'w2').where, 'queued');
  // The walk-in can be sent the hour it arrives.
  assert.ok(canAssign(p, plays, send('p4', ['w1'], 1)));
});

void test('R6: a rejected applicant comes back at the end hour, trait known only from then', () => {
  const p = walkInPuzzle();
  const plays = [send('p3', ['z'], 0)];
  for (const hour of [0, 1, 2]) {
    assert.deepEqual(stateOf(applicantStates(p, plays, hour), 'z'), {
      workerId: 'z',
      where: 'interview',
      traitKnown: false,
      freeAt: 3,
    });
  }
  assert.deepEqual(stateOf(applicantStates(p, plays, 3), 'z'), { workerId: 'z', where: 'lobby', traitKnown: true, freeAt: 3 });
  // Nobody walks in for a rejection.
  assert.equal(stateOf(applicantStates(p, plays, 7), 'w1').where, 'queued');
  assert.equal(must(must(scoreShift(p, plays).jobs[2]).outcomes[0]).rating, 'rejected');
});

void test('W2: hires ending at the same hour each pull a walk-in, whatever the send order', () => {
  const p = walkInPuzzle();
  for (const plays of [
    [send('p1', ['a'], 0), send('p2', ['b'], 0)],
    [send('p2', ['b'], 0), send('p1', ['a'], 0)],
  ]) {
    const s = applicantStates(p, plays, 1);
    assert.deepEqual(['w1', 'w2', 'w3'].map((id) => stateOf(s, id).where), ['lobby', 'lobby', 'queued']);
    assert.deepEqual(['w1', 'w2'].map((id) => stateOf(s, id).freeAt), [1, 1]);
  }
});

void test('W2: an earlier-ending hire gets the earlier walk-in even when sent later', () => {
  const p = walkInPuzzle();
  // a sent at 0 for 3 hours (ends 3); b sent at 1 for 1 hour (ends 2).
  const plays = [send('p3', ['a'], 0), send('p4', ['b'], 1)];
  assert.deepEqual(stateOf(applicantStates(p, plays, 2), 'w1'), { workerId: 'w1', where: 'lobby', traitKnown: false, freeAt: 2 });
  assert.equal(stateOf(applicantStates(p, plays, 2), 'w2').where, 'queued');
  assert.deepEqual(stateOf(applicantStates(p, plays, 3), 'w2'), { workerId: 'w2', where: 'lobby', traitKnown: false, freeAt: 3 });
});

void test('W2/W3: more same-hour hires than walk-ins left: the queue runs out', () => {
  // Same-hour pulls go in post order, then workerIds order; all of them
  // arrive at that hour, so only the count shows.
  const p = puzzleOf(
    [applicant('a', [5, 1, 1]), applicant('b', [5, 1, 1]), applicant('c', [5, 1, 1])],
    [applicant('w1', [4, 1, 1])],
    [post('p1', { muscle: 3 }, { slots: 2 }), post('p2', { muscle: 3 })]
  );
  const s = applicantStates(p, [send('p2', ['c'], 0), send('p1', ['b', 'a'], 0)], 1);
  assert.equal(stateOf(s, 'w1').where, 'lobby');
  assert.deepEqual(['a', 'b', 'c'].map((id) => stateOf(s, id).where), ['hired', 'hired', 'hired']);
});

void test('W2/W3: hires ending at 5pm bring nobody; an empty queue brings nobody', () => {
  const p = walkInPuzzle();
  // late: arrives 6, duration 1 -> sent at 7 ends at 8 (5pm).
  const at8 = applicantStates(p, [send('late', ['a'], 7)], 8);
  assert.equal(stateOf(at8, 'a').where, 'hired');
  assert.equal(stateOf(at8, 'w1').where, 'queued');
  // Sent at 6 ends at 7: still pulls.
  assert.equal(stateOf(applicantStates(p, [send('late', ['a'], 6)], 7), 'w1').where, 'lobby');
  // Queue of 3, four hires: the fourth brings nobody.
  const plays = [
    send('p1', ['a'], 0),
    send('p2', ['b'], 0),
    send('p4', ['w1'], 1),
    send('late', ['w2'], 6),
    send('later', ['w3'], 6),
  ];
  const s = applicantStates(p, plays, 7);
  assert.deepEqual(s.map((x) => x.where), ['hired', 'hired', 'lobby', 'hired', 'hired', 'interview']);
  assert.equal(scoreShift(p, plays).score, 200);
});

void test('applicantStates includes sends made at that hour; ignores later and illegal sends', () => {
  const p = walkInPuzzle();
  assert.equal(stateOf(applicantStates(p, [send('p1', ['a'], 0)], 0), 'a').where, 'interview');
  assert.equal(stateOf(applicantStates(p, [send('p4', ['a'], 1)], 0), 'a').where, 'lobby');
  assert.equal(stateOf(applicantStates(p, [send('p1', ['w1'], 0)], 0), 'w1').where, 'queued');
});

void test('resultsUpTo: a post shows when its interview ends; unsent posts once expired', () => {
  const p = walkInPuzzle();
  const plays = [send('p3', ['a'], 0), send('p1', ['b'], 0)];
  assert.deepEqual(resultsUpTo(p, plays, 0), []);
  // p1 ended at 1; p2 (window 0-1) not yet expired.
  assert.deepEqual(resultsUpTo(p, plays, 1).map((r) => r.jobId), ['p1']);
  // At 2: p2 expired unsent (missed), p4 (window 1-2) still open.
  const at2 = resultsUpTo(p, plays, 2);
  assert.deepEqual(at2.map((r) => [r.jobId, r.outcomes.length]), [['p1', 1], ['p2', 0]]);
  assert.deepEqual(resultsUpTo(p, plays, 3).map((r) => r.jobId), ['p1', 'p2', 'p3', 'p4']);
  // Everything by 5pm; a send running past 5pm only shows on the result screen.
  const lateSend = [...plays, send('later', ['w1'], 7)];
  assert.deepEqual(resultsUpTo(p, lateSend, 8).map((r) => r.jobId), ['p1', 'p2', 'p3', 'p4', 'late']);
  assert.deepEqual(resultsUpTo(p, lateSend, 9).map((r) => r.jobId), ['p1', 'p2', 'p3', 'p4', 'late', 'later']);
  // Results match scoreShift.
  const full = scoreShift(p, lateSend);
  for (const r of resultsUpTo(p, lateSend, 10)) assert.deepEqual(r, full.jobs.find((j) => j.jobId === r.jobId));
});

// ---------------------------------------------------------------------------
// canAssign and scoreShift legality
// ---------------------------------------------------------------------------

void test('canAssign: windows, one send per post', () => {
  const p = walkInPuzzle();
  assert.ok(canAssign(p, [], send('p1', ['a'], 0)));
  assert.ok(canAssign(p, [], send('p1', ['a'], 1)));
  assert.ok(!canAssign(p, [], send('p1', ['a'], 2)));
  assert.ok(!canAssign(p, [], send('p4', ['a'], 0)));
  assert.ok(!canAssign(p, [send('p1', ['a'], 0)], send('p1', ['b'], 1)));
  assert.ok(!canAssign(p, [], send('nope', ['a'], 0)));
  assert.ok(!canAssign(p, [], send('p1', ['a'], 8)));
  assert.ok(!canAssign(p, [], send('p1', ['a'], -1)));
  assert.ok(!canAssign(p, [], send('p1', ['a'], 0.5)));
});

void test('canAssign: rejects queued, hired and busy applicants', () => {
  const p = walkInPuzzle();
  assert.ok(!canAssign(p, [], send('p1', ['w1'], 0)), 'queued');
  assert.ok(!canAssign(p, [send('p1', ['a'], 0)], send('p2', ['a'], 0)), 'busy, same hour');
  assert.ok(!canAssign(p, [send('p3', ['z'], 0)], send('p4', ['z'], 1)), 'busy in a 3-hour interview');
  assert.ok(!canAssign(p, [send('p1', ['a'], 0)], send('p4', ['a'], 1)), 'hired');
  assert.ok(!canAssign(p, [send('p1', ['a'], 0)], send('p2', ['w1'], 0)), 'walk-in not there yet');
  assert.ok(canAssign(p, [send('p1', ['a'], 0)], send('p4', ['w1'], 1)), 'walk-in arrived');
  assert.ok(!canAssign(p, [send('p1', ['a'], 0)], send('p4', ['w2'], 1)), 'second in queue still waiting');
  assert.ok(!canAssign(p, [], send('p1', ['ghost'], 0)), 'unknown');
});

void test('canAssign: slot counts; team post exactly 3', () => {
  const p = puzzleOf(
    [applicant('a', [5, 1, 1]), applicant('b', [5, 1, 1]), applicant('c', [5, 1, 1]), applicant('d', [5, 1, 1])],
    [],
    [post('one', { muscle: 3 }), post('two', { muscle: 3 }, { slots: 2 }), post('t', { muscle: 9 }, { team: true })]
  );
  assert.ok(!canAssign(p, [], send('one', [], 0)));
  assert.ok(!canAssign(p, [], send('one', ['a', 'b'], 0)), 'over-filled 1-slot post');
  assert.ok(canAssign(p, [], send('two', ['a'], 0)));
  assert.ok(canAssign(p, [], send('two', ['a', 'b'], 0)));
  assert.ok(!canAssign(p, [], send('two', ['a', 'b', 'c'], 0)), 'over-filled 2-slot post');
  assert.ok(!canAssign(p, [], send('two', ['a', 'a'], 0)), 'duplicate');
  assert.ok(!canAssign(p, [], send('t', ['a', 'b'], 0)), 'team of 2');
  assert.ok(!canAssign(p, [], send('t', ['a', 'b', 'c', 'd'], 0)), 'team of 4');
  assert.ok(canAssign(p, [], send('t', ['a', 'b', 'c'], 0)));
});

void test('canAssign: false when current is itself illegal; order of current does not matter', () => {
  const p = walkInPuzzle();
  assert.ok(!canAssign(p, [send('p1', ['w1'], 0)], send('p2', ['a'], 0)));
  assert.ok(canAssign(p, [send('p4', ['w1'], 1), send('p1', ['a'], 0)], send('p2', ['b'], 0)));
});

void test('scoreShift throws on every kind of illegal input', () => {
  const p = walkInPuzzle();
  const bad: Assignment[][] = [
    [send('nope', ['a'], 0)],
    [send('p1', ['ghost'], 0)],
    [send('p1', ['a'], 8)],
    [send('p1', ['a'], 1.5)],
    [send('p4', ['a'], 0)],
    [send('p1', ['a'], 0), send('p1', ['b'], 1)],
    [send('p1', ['a', 'b'], 0)],
    [send('p1', [], 0)],
    [send('p1', ['w1'], 0)],
    [send('p3', ['z'], 0), send('p4', ['z'], 1)],
    [send('p1', ['a'], 0), send('p4', ['a'], 1)],
    [send('p1', ['a'], 0), send('p2', ['a'], 0)],
  ];
  for (const plays of bad) assert.throws(() => scoreShift(p, plays), /Illegal assignment/, JSON.stringify(plays));
  const junk: Assignment[] = JSON.parse('[{ "jobId": "p1", "workerIds": "a", "hour": 0 }]');
  assert.throws(() => scoreShift(p, junk), /Illegal assignment/);
});

void test('scoreShift: perfect score and stars carried through; jobs in puzzle order', () => {
  const p = walkInPuzzle();
  const r = scoreShift(p, [send('p2', ['a'], 0)]);
  assert.equal(r.perfectScore, p.perfectScore);
  assert.deepEqual(r.jobs.map((j) => j.jobId), p.jobs.map((j) => j.id));
  assert.equal(r.stars, starsFor(r.score, p.perfectScore));
});

// ---------------------------------------------------------------------------
// S1: score never beats perfect
// ---------------------------------------------------------------------------

void test('S1: random legal plays never beat the perfect score (small random puzzles)', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const p = randomSmallPuzzle(seed);
    for (let k = 0; k < 10; k++) {
      const r = scoreShift(p, randomPlay(p, seed * 100 + k));
      assert.ok(r.score <= p.perfectScore, `seed ${seed}: ${r.score} > ${p.perfectScore}`);
    }
  }
});

void test('S1: random legal plays never beat the perfect score (generated days)', () => {
  for (let d = 0; d < 5; d++) {
    const p = generatePuzzle(dayAt(d), NO_MODS);
    for (let k = 0; k < 40; k++) {
      const plays = randomPlay(p, d * 1000 + k);
      const r = scoreShift(p, plays);
      assert.ok(r.score <= p.perfectScore, `${p.day}: ${r.score} > ${p.perfectScore}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

void test('generation is deterministic per day and differs between days', () => {
  const a = generatePuzzle('2026-12-20', NO_MODS);
  assert.deepEqual(generatePuzzle('2026-12-20', NO_MODS), a);
  assert.deepEqual(generatePuzzleFrom('2026-12-20', NO_MODS, CONTENT), a);
  const b = generatePuzzle('2026-12-21', NO_MODS);
  assert.notDeepEqual(b.jobs.map((j) => j.id), a.jobs.map((j) => j.id));
  assert.notDeepEqual(b.walkIns.map((w) => w.name), a.walkIns.map((w) => w.name));
});

void test('generation shape: 3 regulars + a01-a02 in the lobby, a03-a12 queued, 12-14 posts, 1 team post', () => {
  const regularIds = CONTENT.regulars.map((r) => r.id);
  for (let d = 0; d < 20; d++) {
    const p = generatePuzzle(dayAt(d), NO_MODS);
    assert.equal(p.shiftNumber, d + 1);
    assert.deepEqual(p.workers.map((w) => w.id), [...regularIds, 'a01', 'a02']);
    assert.deepEqual(p.walkIns.map((w) => w.id), ['a03', 'a04', 'a05', 'a06', 'a07', 'a08', 'a09', 'a10', 'a11', 'a12']);
    assert.deepEqual(allApplicants(p).map((w) => w.regular), [true, true, true, ...Array<boolean>(12).fill(false)]);
    assert.ok(p.jobs.length >= 12 && p.jobs.length <= 14, `${p.jobs.length} posts`);
    assert.equal(p.jobs.filter((j) => j.team).length, 1);
    // Exactly one Big Tech post a shift: one opening, judged alone like a normal post.
    const big = p.jobs.filter((j) => j.tier === 'big');
    assert.equal(big.length, 1);
    assert.ok(big.every((j) => !j.team && j.slots === 1));
    assert.equal(new Set(p.jobs.map((j) => j.id)).size, p.jobs.length);
    const byHour = new Map<number, number>();
    for (const j of p.jobs) byHour.set(j.arrives, (byHour.get(j.arrives) ?? 0) + 1);
    // Exactly 2 at 9am, then 1 or 2 each hour until the posts run out, never 3.
    assert.equal(byHour.get(0), 2, '2 posts at 9am');
    const last = Math.max(...byHour.keys());
    assert.ok(last <= 6, `a post opens at hour ${last}`);
    for (let hour = 1; hour <= last; hour++) {
      const n = byHour.get(hour) ?? 0;
      assert.ok(n === 1 || n === 2, `${n} posts at hour ${hour}`);
    }
    for (const j of p.jobs) assert.ok(j.patience === 1 || j.patience === 2);
    assert.deepEqual(p.jobs.map((j) => j.arrives), [...p.jobs].map((j) => j.arrives).sort((x, y) => x - y));
    assert.equal(p.perfectScore, solvePerfect(p.workers, p.walkIns, p.jobs, p.chemistry));
  }
});

void test('generated applicants: a character with their own skills, trait and CV line; names unique, the 12 share no trait', () => {
  const traitIds = new Set(CONTENT.traits.map((t) => t.id));
  for (let d = 0; d < 20; d++) {
    const p = generatePuzzle(dayAt(d), NO_MODS);
    const people = allApplicants(p);
    assert.equal(new Set(people.map((w) => w.name)).size, 15, 'a name repeats');
    // The 12 dealt share no trait among themselves, and at most one shares a regular's.
    const dealt = people.filter((w) => !w.regular);
    assert.equal(dealt.length, 12);
    assert.equal(new Set(dealt.map((w) => w.quirk.id)).size, 12, 'two generated applicants share a trait');
    const regularTraits = new Set(people.filter((w) => w.regular).map((w) => w.quirk.id));
    assert.ok(dealt.filter((w) => regularTraits.has(w.quirk.id)).length <= 1, "two walk-ins share a regular's trait");
    assert.ok(new Set(people.map((w) => w.quirk.id)).size >= 14, 'fewer than 14 different traits in a day');
    for (const w of people.filter((x) => !x.regular)) {
      const s = w.skills;
      assert.equal(s.muscle + s.brains + s.charm, GENERATED_SKILL_SUM);
      for (const v of [s.muscle, s.brains, s.charm]) assert.ok(v >= 1 && v <= 5);
      const cast = (['muscle', 'brains', 'charm'] as const).flatMap((k) => CONTENT.characters[k]);
      const character = must(cast.find((c) => c.name === w.name));
      assert.equal(w.role, character.role);
      assert.equal(w.about, character.about);
      // The character's own skills, stage and age, the same every day.
      assert.deepEqual(w.skills, character.skills);
      assert.equal(w.stage, character.stage);
      assert.equal(w.age, character.age);
      assert.ok(SKILL_BUILDS.some((b) => b.muscle === s.muscle && b.brains === s.brains && b.charm === s.charm));
      assert.ok(traitIds.has(w.quirk.id));
      const trait = must(CONTENT.traits.find((t) => t.id === w.quirk.id));
      assert.ok(trait.feedback.includes(w.quirk.feedback));
      // The character's own trait and one of their own CV lines.
      assert.equal(w.quirk.id, character.traitId, `${w.name}: trait`);
      assert.deepEqual(w.quirk, { id: trait.id, text: trait.text, tag: trait.tag, mod: trait.mod, feedback: w.quirk.feedback });
      assert.ok(character.bios.includes(w.bio), `${w.name}: CV line is not their own: "${w.bio}"`);
      const top = Math.max(s.muscle, s.brains, s.charm);
      const tops = (['muscle', 'brains', 'charm'] as const).filter((k) => s[k] === top);
      assert.ok(tops.some((k) => CONTENT.characters[k].includes(character)), `${w.id}: character not from a top skill`);
      assert.equal(w.status, 'normal');
    }
  }
});

void test('a character is the same person every day, and the whole cast gets dealt', () => {
  const cast = (['muscle', 'brains', 'charm'] as const).flatMap((k) => CONTENT.characters[k]);
  const traitOf = new Map<string, string>();
  const linesOf = new Map<string, Set<string>>();
  const dealtDays = new Map<string, number>();
  const days = 120;
  for (let d = 0; d < days; d++) {
    const people = allApplicants(generatePuzzle(dayAt(d), NO_MODS));
    for (const w of people.filter((x) => !x.regular)) {
      assert.equal(traitOf.get(w.name) ?? w.quirk.id, w.quirk.id, `${w.name} changed trait`);
      traitOf.set(w.name, w.quirk.id);
      linesOf.set(w.name, (linesOf.get(w.name) ?? new Set<string>()).add(w.bio));
      dealtDays.set(w.name, (dealtDays.get(w.name) ?? 0) + 1);
    }
  }
  // Nobody is left out, including the three who share a regular's trait.
  assert.deepEqual([...traitOf.keys()].sort(), cast.map((c) => c.name).sort());
  // The CV line varies by day: most characters have shown at least two of their three.
  const varied = [...linesOf.values()].filter((lines) => lines.size >= 2).length;
  assert.ok(varied >= cast.length - 4, `only ${varied} characters showed more than one CV line`);
  // Nobody is a fixture or a rarity, the three who share a regular's trait
  // included: 12 of 42 a day is 34 days of 120 each, give or take.
  for (const c of cast) {
    const n = dealtDays.get(c.name) ?? 0;
    assert.ok(n >= 15 && n <= 60, `${c.name} was dealt on ${n} of ${days} days`);
  }
});

void test('regulars: fixed trait, CV line rotates by day, modifiers only touch regulars', () => {
  const reg = must(CONTENT.regulars[0]);
  const bios = [0, 1, 2, 3].map((d) => must(generatePuzzle(dayAt(d), NO_MODS).workers[0]).bio);
  assert.deepEqual(bios, [0, 1, 2, 3].map((d) => reg.bios[d % reg.bios.length]));
  const mods = { burntOutId: must(CONTENT.regulars[0]).id, firedUpId: must(CONTENT.regulars[2]).id };
  const p = generatePuzzle(dayAt(3), mods);
  assert.deepEqual(p.workers.map((w) => w.status), ['burntOut', 'normal', 'firedUp', 'normal', 'normal']);
  assert.equal(must(p.workers[0]).quirk.id, reg.traitId);
  assert.ok(p.walkIns.every((w) => w.status === 'normal'));
});

void test('generation does not mutate the content pack; small packs throw', () => {
  const before = JSON.stringify(CONTENT);
  generatePuzzle('2026-12-25', NO_MODS);
  assert.equal(JSON.stringify(CONTENT), before);
  const cut = (patch: Partial<ContentPack>): ContentPack => ({ ...CONTENT, ...patch });
  assert.throws(() => generatePuzzleFrom('2026-12-25', NO_MODS, cut({ regulars: CONTENT.regulars.slice(0, 2) })));
  assert.throws(() => generatePuzzleFrom('2026-12-25', NO_MODS, cut({ teamPosts: [] })));
  // A pack without Big Tech posts still deals a full shift, with none in it.
  for (const pack of [cut({ bigPosts: [] })]) {
    const plain = generatePuzzleFrom('2026-12-25', NO_MODS, pack);
    assert.ok(plain.jobs.length >= 12 && plain.jobs.length <= 14);
    assert.equal(plain.jobs.filter((j) => j.tier === 'big').length, 0);
  }
  assert.throws(() => generatePuzzleFrom('2026-12-25', NO_MODS, cut({ posts: CONTENT.posts.slice(0, 10) })));
  const fewCharacters = {
    muscle: CONTENT.characters.muscle.slice(0, 4),
    brains: CONTENT.characters.brains.slice(0, 4),
    charm: CONTENT.characters.charm.slice(0, 3),
  };
  assert.throws(() => generatePuzzleFrom('2026-12-25', NO_MODS, cut({ characters: fewCharacters })));
});

void test('a cast that holds only two traits still generates: traits repeat only when they must', () => {
  const [first, second] = [must(CONTENT.traits[0]).id, must(CONTENT.traits[1]).id];
  const squeeze = (list: typeof CONTENT.characters.muscle) => list.map((c, i) => ({ ...c, traitId: i % 2 === 0 ? first : second }));
  const characters = {
    muscle: squeeze(CONTENT.characters.muscle),
    brains: squeeze(CONTENT.characters.brains),
    charm: squeeze(CONTENT.characters.charm),
  };
  const p = generatePuzzleFrom('2026-12-25', NO_MODS, { ...CONTENT, characters });
  const dealt = allApplicants(p).filter((w) => !w.regular);
  assert.equal(dealt.length, 12);
  assert.deepEqual([...new Set(dealt.map((w) => w.quirk.id))].sort(), [first, second].sort());
  // The first two dealt still differ: the deal avoids a repeat while it can.
  assert.notEqual(must(dealt[0]).quirk.id, must(dealt[1]).quirk.id);
});

void test('a character with a trait that does not exist throws', () => {
  const broken = { ...CONTENT.characters, muscle: CONTENT.characters.muscle.map((c) => ({ ...c, traitId: 'no-such-trait' })) };
  assert.throws(() => {
    for (let d = 0; d < 5; d++) generatePuzzleFrom(dayAt(d), NO_MODS, { ...CONTENT, characters: broken });
  }, /unknown trait/);
});

// ---------------------------------------------------------------------------
// Community modifiers
// ---------------------------------------------------------------------------

void test('computeModifiers: most used burnt out, least used fired up, ties to the lowest id', () => {
  assert.deepEqual(computeModifiers(['ada', 'bao', 'cy'], { ada: 5, bao: 2, cy: 9 }), { burntOutId: 'cy', firedUpId: 'bao' });
  assert.deepEqual(computeModifiers(['cy', 'bao', 'ada'], { ada: 4, bao: 4, cy: 1 }), { burntOutId: 'ada', firedUpId: 'cy' });
  assert.deepEqual(computeModifiers(['ada', 'bao', 'cy'], { ada: 3, bao: 3, cy: 3 }), { burntOutId: null, firedUpId: null });
  assert.deepEqual(computeModifiers(['ada', 'bao', 'cy'], {}), { burntOutId: null, firedUpId: null });
  // Ids not listed are ignored (walk-ins never get modifiers).
  assert.deepEqual(computeModifiers(['ada', 'bao'], { ada: 1, bao: 0, a01: 99 }), { burntOutId: 'ada', firedUpId: 'bao' });
});

// ---------------------------------------------------------------------------
// Share text
// ---------------------------------------------------------------------------

void test('buildShareText: one square per slot in arrival order, the team post one square, no names', () => {
  const p = puzzleOf(
    [applicant('a', [5, 1, 1]), applicant('b', [3, 1, 1]), applicant('c', [1, 1, 1]), applicant('d', [4, 1, 1]), applicant('e', [5, 1, 1])],
    [],
    [
      post('two', { muscle: 4 }, { slots: 2, arrives: 0 }),
      post('one', { muscle: 4 }, { arrives: 0 }),
      post('team', { muscle: 9 }, { team: true, arrives: 1, duration: 2 }),
      post('gone', { muscle: 4 }, { arrives: 2, slots: 2 }),
      post('solo', { muscle: 4 }, { arrives: 2 }),
    ],
    '2026-12-09'
  );
  const result = scoreShift(p, [
    send('two', ['a', 'b'], 0),
    send('one', ['c'], 0),
    send('team', ['d', 'e', 'c'], 1),
  ]);
  const text = buildShareText({ ...p, shiftNumber: 3 }, result, 'Senior Recruiter');
  assert.equal(
    text,
    [
      `${GAME_NAME} #3 · ${result.score}/${p.perfectScore} ${'★'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}` +
        ` · Grade ${gradeFor(result.score, p.perfectScore).grade} · Senior Recruiter`,
      '9am 🟩🟨🟥',
      '10am 🟩',
      '11am ⬛⬛⬛',
    ].join('\n')
  );
  assert.ok(text.startsWith('Recruiting Heaven #3 · '));
  for (const name of ['B', 'two', 'team']) assert.ok(!text.includes(` ${name} `));
  // Without a rank the first line still carries the grade.
  assert.ok(must(buildShareText(p, result).split(String.fromCharCode(10))[0]).endsWith(`Grade ${gradeFor(result.score, p.perfectScore).grade}`));
});

void test('buildShareText: a 2-slot post with one sent shows the rating then a missed square', () => {
  const p = puzzleOf([applicant('a', [5, 1, 1]), applicant('b', [4, 1, 1])], [], [post('two', { muscle: 5 }, { slots: 2 })]);
  const result = scoreShift(p, [send('two', ['b'], 0)]);
  assert.equal(must(buildShareText(p, result).split('\n')[1]), '9am 🟨⬛');
});

void test('arrivalCounts: 2 at 9am, then 1 or 2 an hour until the posts run out, all by 3pm', () => {
  for (let seed = 1; seed <= 400; seed++) {
    for (const total of [12, 13, 14]) {
      const counts = arrivalCounts(mulberry32(seed), total);
      assert.equal(counts.length, LAST_ARRIVAL_HOUR + 1);
      assert.equal(counts[0], FIRST_HOUR_POSTS);
      assert.equal(counts.reduce((a, b) => a + b, 0), total);
      const last = counts.findLastIndex((n) => n > 0);
      counts.forEach((n, hour) => {
        if (hour === 0) return;
        if (hour <= last) assert.ok(n === 1 || n === 2, `seed ${seed}: ${n} posts at hour ${hour}`);
        else assert.equal(n, 0);
      });
    }
  }
  // 14 posts fill every hour with 2; fewer leave room for single hours.
  assert.deepEqual(arrivalCounts(mulberry32(7), 14), [2, 2, 2, 2, 2, 2, 2]);
  const seen = new Set<string>();
  for (let seed = 1; seed <= 50; seed++) seen.add(arrivalCounts(mulberry32(seed), 12).join(''));
  assert.ok(seen.size > 3, 'the hours vary by day');
  assert.throws(() => arrivalCounts(mulberry32(1), 15));
});
