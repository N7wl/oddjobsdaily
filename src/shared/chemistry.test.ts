// Chemistry (docs/RECRUITER_SPEC.md C1, S1): scoring, the frozen rule list and
// the flag, and the exact solver with rules (positive, negative, the 0 floor)
// against two independent reference solvers. Nothing here edits config.ts:
// rules are passed in, and generation takes { chemistry: true | false }.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CHEMISTRY_ENABLED } from './config.ts';
import { CONTENT } from './content/index.ts';
import {
  allApplicants,
  applicantStates,
  chemistryHits,
  generatePuzzle,
  generatePuzzleFrom,
  greedyPlay,
  resultsUpTo,
  scoreShift,
  solvePerfect,
  solvePlan,
} from './engine.ts';
import {
  NO_MODS,
  applicant,
  bruteForceBest,
  dayAt,
  exhaustiveBest,
  must,
  post,
  puzzleOf,
  randomChemistryPuzzle,
  randomMidPuzzle,
  rolled,
  randomPlay,
  rule,
  withTrait,
} from './fixtures.test.ts';
import type { Assignment, ChemistryRule, Puzzle, ShiftJob, ShiftWorker } from './types.ts';

const send = (jobId: string, workerIds: string[], hour: number): Assignment => ({ jobId, workerIds, hour });

/** Posts carry the tag 'office' and applicants the tag 'startup', so traits never change a skill here. */
const person = (id: string, skills: [number, number, number], traitId: string): ShiftWorker =>
  withTrait(applicant(id, skills), traitId);

const DAY = '2026-12-07';
const withRules = (workers: ShiftWorker[], walkIns: ShiftWorker[], jobs: ShiftJob[], rules: ChemistryRule[]): Puzzle =>
  puzzleOf(workers, walkIns, jobs, DAY, rules);

// ---------------------------------------------------------------------------
// C1: scoring
// ---------------------------------------------------------------------------

void test('C1: a rule whose two traits meet in one send adds its bonus to the post, not to the applicants', () => {
  const p = withRules(
    [person('a', [4, 1, 1], 'ta'), person('b', [3, 1, 1], 'tb'), person('c', [4, 1, 1], 'tc')],
    [],
    // b (75% fit) rolls a hire.
    [rolled(post('p', { muscle: 4 }, { slots: 2, pay: 40 }), [[['b'], (roll) => roll < 75]])],
    [rule('duo', 'ta', 'tb', 20)]
  );
  // Sent b first: the hit still lists [trait a, trait b] and names them in that order.
  const r = scoreShift(p, [send('p', ['b', 'a'], 0)]);
  const job = must(r.jobs[0]);
  assert.deepEqual(job.chemistry, [{ ruleId: 'duo', workerIds: ['a', 'b'], bonus: 20, line: 'A and B: duo.' }]);
  assert.deepEqual(
    job.outcomes.map((o) => [o.workerId, o.rating, o.earned]),
    [
      ['b', 'ok', 40],
      ['a', 'great', 40],
    ]
  );
  assert.equal(job.earned, 100);
  assert.equal(r.score, 100);
  // The rule is written (ta, tb); a rule written the other way round names them the other way round.
  const flipped = withRules(p.workers, [], p.jobs, [rule('duo', 'tb', 'ta', 20)]);
  assert.deepEqual(must(scoreShift(flipped, [send('p', ['b', 'a'], 0)]).jobs[0]).chemistry, [
    { ruleId: 'duo', workerIds: ['b', 'a'], bonus: 20, line: 'B and A: duo.' },
  ]);
  // Other pairs, and anyone sent alone, trigger nothing.
  assert.deepEqual(must(scoreShift(p, [send('p', ['a', 'c'], 0)]).jobs[0]).chemistry, []);
  assert.deepEqual(must(scoreShift(p, [send('p', ['a'], 0)]).jobs[0]).chemistry, []);
  assert.equal(scoreShift(p, [send('p', ['a'], 0)]).score, 40);
});

void test('C1: {a} and {b} are replaced everywhere in the line', () => {
  const x = person('x', [1, 1, 1], 'ta');
  const y = person('y', [1, 1, 1], 'tb');
  const hits = chemistryHits([{ id: 'r', a: 'tb', b: 'ta', bonus: 10, line: '{a} met {b}. {b} left. {a} stayed.' }], [x, y]);
  assert.deepEqual(hits, [{ ruleId: 'r', workerIds: ['y', 'x'], bonus: 10, line: 'Y met X. X left. Y stayed.' }]);
});

void test('C1: a negative bonus lowers the post, and a post never earns less than 0', () => {
  const workers = [person('a', [4, 1, 1], 'ta'), person('b', [3, 1, 1], 'tb'), person('c', [1, 1, 1], 'tb')];
  // b (75% fit) rolls a hire on both posts.
  const jobs = [
    rolled(post('p', { muscle: 4 }, { slots: 2, pay: 20 }), [[['b'], (roll) => roll < 75]]),
    rolled(post('q', { muscle: 4 }, { slots: 2, pay: 20 }), [[['b'], (roll) => roll < 75]]),
  ];
  const p = withRules(workers, [], jobs, [rule('clash', 'ta', 'tb', -10)]);
  // a great 20 + b hired 20 - 10 = 30.
  const r = scoreShift(p, [send('p', ['a', 'b'], 0)]);
  assert.equal(must(r.jobs[0]).earned, 30);
  assert.deepEqual(must(r.jobs[0]).chemistry.map((h) => h.bonus), [-10]);
  // A bigger penalty than the pay: 20 + 20 - 60 floors at 0, the hit is still listed.
  const harsh = withRules(workers, [], jobs, [rule('clash', 'ta', 'tb', -60)]);
  const floored = scoreShift(harsh, [send('p', ['a', 'b'], 0)]);
  assert.equal(must(floored.jobs[0]).earned, 0);
  assert.equal(floored.score, 0);
  assert.deepEqual(must(floored.jobs[0]).chemistry.map((h) => [h.ruleId, h.bonus]), [['clash', -60]]);
  assert.deepEqual(must(floored.jobs[0]).outcomes.map((o) => o.earned), [20, 20]);
  // The floor is per post: another post's pay is not eaten.
  const both = scoreShift(harsh, [send('p', ['a', 'c'], 0), send('q', ['b'], 0)]);
  assert.deepEqual(both.jobs.map((j) => j.earned), [0, 20]);
  assert.equal(both.score, 20);
});

void test('C1: the bonus counts whatever the ratings; two rejected applicants earn just the bonus and come back', () => {
  const p = withRules(
    [person('a', [1, 1, 1], 'ta'), person('b', [1, 1, 1], 'tb')],
    [],
    [post('p', { muscle: 5 }, { slots: 2, pay: 40, duration: 2 }), post('late', { muscle: 1 }, { slots: 2, arrives: 2, pay: 20 })],
    [rule('duo', 'ta', 'tb', 10)]
  );
  const plays = [send('p', ['a', 'b'], 0)];
  const r = scoreShift(p, plays);
  assert.deepEqual(must(r.jobs[0]).outcomes.map((o) => o.rating), ['rejected', 'rejected']);
  assert.equal(must(r.jobs[0]).earned, 10);
  assert.deepEqual(applicantStates(p, plays, 2).map((s) => [s.where, s.traitKnown]), [
    ['lobby', true],
    ['lobby', true],
  ]);
  // Back in the lobby they can be sent again, and the rule fires again on another post.
  const again = scoreShift(p, [...plays, send('late', ['a', 'b'], 2)]);
  assert.deepEqual(again.jobs.map((j) => j.earned), [10, 50]);
  assert.equal(p.perfectScore, 60);
});

void test('C1: the team post checks all three pairs; each pair counts once per rule', () => {
  const a = person('a', [4, 1, 1], 'ta');
  const b = person('b', [3, 1, 1], 'tb');
  const c = person('c', [3, 1, 1], 'tc');
  const b2 = person('d', [3, 1, 1], 'tb');
  const team = post('t', { muscle: 10 }, { team: true, pay: 100, duration: 2 });
  const rules = [rule('ab', 'ta', 'tb', 10), rule('cb', 'tc', 'tb', -10), rule('ac', 'ta', 'tc', 20), rule('ab2', 'tb', 'ta', 10)];
  const p = withRules([a, b, c, b2], [], [team], rules);
  const r = must(scoreShift(p, [send('t', ['a', 'b', 'c'], 0)]).jobs[0]);
  // Pair order (a-b, a-c, b-c), then rule order.
  assert.deepEqual(
    r.chemistry.map((h) => [h.ruleId, h.workerIds, h.bonus]),
    [
      ['ab', ['a', 'b'], 10],
      ['ab2', ['b', 'a'], 10],
      ['ac', ['a', 'c'], 20],
      ['cb', ['c', 'b'], -10],
    ]
  );
  assert.equal(r.earned, 130);
  assert.deepEqual(r.outcomes.map((o) => o.earned), [100, 0, 0]);
  // Two applicants share trait tb: the rule fires once for each pair with a.
  const twice = must(scoreShift(p, [send('t', ['b', 'a', 'd'], 0)]).jobs[0]);
  assert.deepEqual(
    twice.chemistry.map((h) => [h.ruleId, h.workerIds]),
    [
      ['ab', ['a', 'b']],
      ['ab2', ['b', 'a']],
      ['ab', ['a', 'd']],
      ['ab2', ['d', 'a']],
    ]
  );
  assert.equal(twice.earned, 140);
});

void test('C1: a rejected team earns the bonus only; a hired team with a big penalty floors at 0', () => {
  const weak = [person('a', [1, 1, 1], 'ta'), person('b', [1, 1, 1], 'tb'), person('c', [1, 1, 1], 'tc')];
  const team = post('t', { muscle: 10 }, { team: true, pay: 100, duration: 2 });
  const lucky = withRules(weak, [], [team], [rule('ab', 'ta', 'tb', 20)]);
  const r = must(scoreShift(lucky, [send('t', ['a', 'b', 'c'], 0)]).jobs[0]);
  assert.deepEqual(r.outcomes.map((o) => o.rating), ['rejected', 'rejected', 'rejected']);
  assert.equal(r.earned, 20);
  assert.equal(lucky.perfectScore, 20);
  const strong = [person('a', [4, 1, 1], 'ta'), person('b', [3, 1, 1], 'tb'), person('c', [3, 1, 1], 'tc')];
  const sour = withRules(strong, [], [team], [rule('ab', 'ta', 'tb', -60), rule('bc', 'tb', 'tc', -60)]);
  assert.equal(must(scoreShift(sour, [send('t', ['a', 'b', 'c'], 0)]).jobs[0]).earned, 0);
});

void test('C1: only the rules frozen in the puzzle count (an empty list means no chemistry)', () => {
  const workers = [person('a', [4, 1, 1], 'ta'), person('b', [4, 1, 1], 'tb')];
  const jobs = [post('p', { muscle: 4 }, { slots: 2, pay: 40 })];
  const off = withRules(workers, [], jobs, []);
  const on = withRules(workers, [], jobs, [rule('duo', 'ta', 'tb', 20)]);
  const plays = [send('p', ['a', 'b'], 0)];
  assert.deepEqual(must(scoreShift(off, plays).jobs[0]).chemistry, []);
  assert.equal(scoreShift(off, plays).score, 80);
  assert.equal(off.perfectScore, 80);
  assert.equal(scoreShift(on, plays).score, 100);
  assert.equal(on.perfectScore, 100);
  // Rules about traits nobody has do nothing.
  const other = withRules(workers, [], jobs, [rule('x', 'ta', 'tz', 20)]);
  assert.equal(scoreShift(other, plays).score, 80);
});

void test('C1: report cards (resultsUpTo) carry the hits once the interview has ended', () => {
  const p = withRules(
    [person('a', [4, 1, 1], 'ta'), person('b', [4, 1, 1], 'tb')],
    [],
    [post('p', { muscle: 4 }, { slots: 2, pay: 40, duration: 2 })],
    [rule('duo', 'ta', 'tb', 20)]
  );
  const plays = [send('p', ['a', 'b'], 0)];
  assert.deepEqual(resultsUpTo(p, plays, 1), []);
  const card = must(resultsUpTo(p, plays, 2)[0]);
  assert.equal(card.earned, 100);
  assert.deepEqual(card.chemistry.map((h) => h.ruleId), ['duo']);
  assert.deepEqual(card, must(scoreShift(p, plays).jobs[0]));
});

// ---------------------------------------------------------------------------
// S1: the exact solver with rules
// ---------------------------------------------------------------------------

void test('solver: sends a second applicant who gets rejected when that earns a bonus', () => {
  const workers = [person('a', [4, 1, 1], 'ta'), person('b', [1, 1, 1], 'tb')];
  const jobs = [post('p', { muscle: 4 }, { slots: 2, pay: 40 })];
  const p = withRules(workers, [], jobs, [rule('duo', 'ta', 'tb', 20)]);
  assert.equal(p.perfectScore, 60);
  const { plan } = solvePlan(p.workers, p.walkIns, p.jobs, p.chemistry);
  assert.deepEqual(plan, [send('p', ['a', 'b'], 0)]);
  assert.equal(greedyPlay(p.workers, p.walkIns, p.jobs, p.chemistry).score, 60);
  // Without the rule the rejected applicant stays home.
  assert.deepEqual(solvePlan(workers, [], jobs, []).plan, [send('p', ['a'], 0)]);
});

void test('solver: the rejected partner is only sent along when it does not cost more later', () => {
  const workers = [person('a', [4, 1, 1], 'ta'), person('b', [1, 1, 4], 'tb')];
  const rules = [rule('duo', 'ta', 'tb', 20)];
  const later = post('q', { charm: 4 }, { arrives: 1, patience: 1, pay: 40 });
  // p takes 2 hours: b would still be away when q opens. 40 + 40 beats 60.
  const slow = withRules(workers, [], [post('p', { muscle: 4 }, { slots: 2, pay: 40, duration: 2 }), later], rules);
  assert.equal(slow.perfectScore, 80);
  // p takes 1 hour: b is back in time. 60 + 40.
  const quick = withRules(workers, [], [post('p', { muscle: 4 }, { slots: 2, pay: 40, duration: 1 }), later], rules);
  assert.equal(quick.perfectScore, 100);
  assert.equal(bruteForceBest(slow), 80);
  assert.equal(bruteForceBest(quick), 100);
});

void test('solver: avoids a negative pair when that is better, takes it when it still pays more', () => {
  const rules = [rule('clash', 'ta', 'tb', -20)];
  // Cheap post: a great 20 + b ok 12 - 20 = 12, a alone 20.
  const cheap = withRules(
    [person('a', [4, 1, 1], 'ta'), person('b', [3, 1, 1], 'tb')],
    [],
    [post('p', { muscle: 4 }, { slots: 2, pay: 20 })],
    rules
  );
  assert.equal(cheap.perfectScore, 20);
  assert.deepEqual(solvePlan(cheap.workers, [], cheap.jobs, cheap.chemistry).plan, [send('p', ['a'], 0)]);
  // Rich post: 40 + 40 - 20 = 60 beats 40.
  const rich = withRules(
    [person('a', [4, 1, 1], 'ta'), person('b', [4, 1, 1], 'tb')],
    [],
    [post('p', { muscle: 4 }, { slots: 2, pay: 40 })],
    rules
  );
  assert.equal(rich.perfectScore, 60);
  // A third applicant without the clash: pair a with c instead (80), b stays home.
  const spare = withRules([...rich.workers, person('c', [4, 1, 1], 'tc')], [], rich.jobs, rules);
  assert.equal(spare.perfectScore, 80);
  // Two posts: splitting the clashing pair keeps both pays whole.
  const split = withRules(
    rich.workers,
    [],
    [post('p', { muscle: 4 }, { slots: 2, pay: 40 }), post('q', { muscle: 4 }, { slots: 2, pay: 30 })],
    rules
  );
  assert.equal(split.perfectScore, 70);
});

void test('solver: a pair that pays nothing together is still sent when their walk-ins are worth more', () => {
  // Both hired on p for 20 + 20 - 40 = 0, but each hire brings a walk-in worth 60 later.
  const p = withRules(
    [person('a', [3, 1, 1], 'ta'), person('b', [3, 1, 1], 'tb')],
    [person('w', [1, 1, 5], 'tc'), person('v', [1, 1, 5], 'td')],
    [post('p', { muscle: 3 }, { slots: 2, pay: 20 }), post('late', { charm: 5 }, { slots: 2, arrives: 2, pay: 60 })],
    [rule('clash', 'ta', 'tb', -40)]
  );
  assert.equal(p.perfectScore, 120);
  assert.equal(bruteForceBest(p), 120);
});

void test('solver: two rejected applicants are sent for a bonus and still hired later', () => {
  const p = withRules(
    [person('a', [1, 1, 4], 'ta'), person('b', [1, 1, 4], 'tb')],
    [],
    [post('idle', { muscle: 5 }, { slots: 2, pay: 40 }), post('real', { charm: 4 }, { slots: 2, arrives: 1, pay: 30 })],
    [rule('duo', 'ta', 'tb', 10)]
  );
  // 10 on the first post (both rejected), then 30 + 30 + 10 on the second.
  assert.equal(p.perfectScore, 80);
  const { plan, score } = solvePlan(p.workers, p.walkIns, p.jobs, p.chemistry);
  assert.equal(scoreShift(p, plan).score, score);
  assert.equal(plan.length, 2);
});

void test('solver with rules equals the brute force on small random puzzles (positive, negative, the 0 floor)', () => {
  let withHits = 0;
  let positive = 0;
  let negative = 0;
  let floored = 0;
  let rejectedForBonus = 0;
  let rulesMatter = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const p = randomChemistryPuzzle(seed);
    const brute = bruteForceBest(p);
    assert.equal(p.perfectScore, brute, `seed ${seed}: solver ${p.perfectScore}, brute force ${brute}`);
    const { plan, score } = solvePlan(p.workers, p.walkIns, p.jobs, p.chemistry);
    const replay = scoreShift(p, plan);
    assert.equal(replay.score, score, `seed ${seed}: the plan replays to ${replay.score}, not ${score}`);
    const hits = replay.jobs.flatMap((j) => j.chemistry);
    if (hits.length > 0) withHits++;
    if (hits.some((h) => h.bonus > 0)) positive++;
    if (hits.some((h) => h.bonus < 0)) negative++;
    if (replay.jobs.some((j) => j.chemistry.some((h) => h.bonus > 0) && j.outcomes.some((o) => o.rating === 'rejected'))) {
      rejectedForBonus++;
    }
    if (solvePerfect(p.workers, p.walkIns, p.jobs, []) !== p.perfectScore) rulesMatter++;
    // The 0 floor in play: some random legal play has a post whose pay plus bonuses is below 0.
    for (let k = 0; k < 4; k++) {
      const r = scoreShift(p, randomPlay(p, seed * 10 + k));
      assert.ok(r.score <= p.perfectScore, `seed ${seed}: play ${r.score} > perfect ${p.perfectScore}`);
      for (const job of r.jobs) {
        let raw = 0;
        for (const o of job.outcomes) raw += o.earned;
        for (const h of job.chemistry) raw += h.bonus;
        assert.equal(job.earned, Math.max(0, raw), `seed ${seed}: post ${job.jobId}`);
        if (raw < 0) floored++;
      }
    }
  }
  console.log(
    `chemistry brute force: 250 cases, rules change the perfect score in ${rulesMatter}, perfect plan has a hit in ` +
      `${withHits} (positive ${positive}, negative ${negative}, a rejected applicant sent for a bonus ${rejectedForBonus}), ` +
      `0 floor hit in ${floored} random plays`
  );
  assert.ok(rulesMatter >= 50, `rules only matter in ${rulesMatter} cases`);
  assert.ok(positive >= 40 && negative >= 5 && rejectedForBonus >= 10 && floored >= 10);
});

void test('the two reference solvers agree with each other and with the solver on small puzzles', () => {
  for (let seed = 251; seed <= 330; seed++) {
    const p = randomChemistryPuzzle(seed);
    const brute = bruteForceBest(p);
    assert.equal(exhaustiveBest(p), brute, `seed ${seed}: the reference solvers disagree`);
    assert.equal(p.perfectScore, brute, `seed ${seed}`);
  }
});

void test('solver with rules equals the exhaustive reference on mid-size random puzzles', () => {
  let rulesMatter = 0;
  let withHits = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const p = randomMidPuzzle(seed);
    const best = exhaustiveBest(p);
    assert.equal(p.perfectScore, best, `seed ${seed}: solver ${p.perfectScore}, exhaustive ${best}`);
    const { plan, score } = solvePlan(p.workers, p.walkIns, p.jobs, p.chemistry);
    const replay = scoreShift(p, plan);
    assert.equal(replay.score, score, `seed ${seed}`);
    if (replay.jobs.some((j) => j.chemistry.length > 0)) withHits++;
    if (solvePerfect(p.workers, p.walkIns, p.jobs, []) !== p.perfectScore) rulesMatter++;
    const greedy = greedyPlay(p.workers, p.walkIns, p.jobs, p.chemistry);
    assert.equal(scoreShift(p, greedy.plan).score, greedy.score, `seed ${seed}: greedy`);
    assert.ok(greedy.score <= score, `seed ${seed}: greedy ${greedy.score} > perfect ${score}`);
    for (let k = 0; k < 10; k++) {
      const r = scoreShift(p, randomPlay(p, seed * 100 + k));
      assert.ok(r.score <= p.perfectScore, `seed ${seed}: play ${r.score} > perfect ${p.perfectScore}`);
    }
  }
  console.log(`chemistry mid-size: 40 cases, rules change the perfect score in ${rulesMatter}, perfect plan has a hit in ${withHits}`);
  assert.ok(rulesMatter >= 10, `rules only matter in ${rulesMatter} cases`);
});

void test('greedy with rules: legal plans, the score scoreShift gives, never above perfect', () => {
  for (let seed = 1; seed <= 250; seed++) {
    const p = randomChemistryPuzzle(seed);
    const greedy = greedyPlay(p.workers, p.walkIns, p.jobs, p.chemistry);
    assert.equal(scoreShift(p, greedy.plan).score, greedy.score, `seed ${seed}`);
    assert.ok(greedy.score <= p.perfectScore, `seed ${seed}: greedy ${greedy.score} > ${p.perfectScore}`);
  }
});

// ---------------------------------------------------------------------------
// The flag: generation freezes the rules, everything else reads the puzzle
// ---------------------------------------------------------------------------

void test('generation: chemistry on freezes the rules whose two traits are both in the day; off freezes none', () => {
  let daysWithRules = 0;
  for (let d = 0; d < 12; d++) {
    const day = dayAt(d);
    const on = generatePuzzleFrom(day, NO_MODS, CONTENT, { chemistry: true });
    const off = generatePuzzleFrom(day, NO_MODS, CONTENT, { chemistry: false });
    assert.deepEqual(off.chemistry, []);
    assert.equal(off.perfectScore, solvePerfect(off.workers, off.walkIns, off.jobs, []));
    assert.equal(on.perfectScore, solvePerfect(on.workers, on.walkIns, on.jobs, on.chemistry));
    const traits = new Set(allApplicants(on).map((w) => w.quirk.id));
    const expected = CONTENT.chemistry.filter((c) => traits.has(c.a) && traits.has(c.b));
    assert.deepEqual(on.chemistry, expected, `${day}: frozen rules`);
    for (const frozen of on.chemistry) {
      assert.ok(!CONTENT.chemistry.includes(frozen), 'frozen rules are copies, not the content objects');
    }
    if (on.chemistry.length > 0) daysWithRules++;
    // Deterministic in (day, mods, content, options).
    assert.deepEqual(generatePuzzleFrom(day, NO_MODS, CONTENT, { chemistry: true }), on);
  }
  assert.ok(daysWithRules >= 6, `only ${daysWithRules} of 12 days carry a rule`);
});

void test('generation: generatePuzzle follows CHEMISTRY_ENABLED', () => {
  for (let d = 0; d < 3; d++) {
    const day = dayAt(d);
    assert.deepEqual(generatePuzzle(day, NO_MODS), generatePuzzleFrom(day, NO_MODS, CONTENT, { chemistry: CHEMISTRY_ENABLED }));
  }
});

void test('a frozen puzzle scores by its own rules: plays never beat its perfectScore, with chemistry on and off', () => {
  for (const chemistry of [true, false]) {
    for (let d = 0; d < 6; d++) {
      const p = generatePuzzleFrom(dayAt(d), NO_MODS, CONTENT, { chemistry });
      const { plan, score } = solvePlan(p.workers, p.walkIns, p.jobs, p.chemistry);
      assert.equal(score, p.perfectScore);
      const best = scoreShift(p, plan);
      assert.equal(best.score, p.perfectScore, `${p.day}: the perfect plan replays to ${best.score}`);
      assert.equal(best.stars, 3);
      if (!chemistry) assert.ok(best.jobs.every((j) => j.chemistry.length === 0));
      for (let k = 0; k < 30; k++) {
        const r = scoreShift(p, randomPlay(p, d * 1000 + k));
        assert.ok(r.score <= p.perfectScore, `${p.day} chemistry ${chemistry}: ${r.score} > ${p.perfectScore}`);
        if (!chemistry) assert.ok(r.jobs.every((j) => j.chemistry.length === 0));
      }
    }
  }
});

void test('a puzzle that went through JSON (the server freezes it that way) scores the same', () => {
  const p = generatePuzzleFrom(dayAt(1), NO_MODS, CONTENT, { chemistry: true });
  const stored: unknown = JSON.parse(JSON.stringify(p));
  assert.deepEqual(stored, p);
});
