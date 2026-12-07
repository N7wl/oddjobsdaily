import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  HOURS_PER_SHIFT,
  LAUNCH_DAY,
  MAX_ARRIVALS_PER_HOUR,
  MAX_GENERATION_TRIES,
  MAX_GREEDY_SHARE,
  MAX_JOBS_PER_SHIFT,
  MAX_TEAM_SIZE,
  MIN_GREEDY_SHARE,
  MIN_JOBS_PER_SHIFT,
  MIN_PERFECT_SHARE,
  buildShareText,
  canAssign,
  computeModifiers,
  dayString,
  earnedFor,
  effectiveSkill,
  gateStats,
  generateCandidate,
  generatePuzzle,
  generatePuzzleFrom,
  generateReport,
  greedyPlan,
  greedyScore,
  hourLabel,
  memberSkill,
  previewRating,
  qualityPenalty,
  ratingFor,
  scoreShift,
  shiftNumberFor,
  shortfall,
  solvePerfect,
  starsFor,
  teamKey,
  teamLabel,
  teamSkills,
  teamSkillsOf,
  workerFreeAt,
} from './engine.ts';
import {
  FIXTURE_POOL,
  NO_MODS,
  ROSTER,
  SKILL_LIST,
  TAG_LIST,
  combos,
  dayAt,
  job,
  must,
  staffed,
  timed,
  worker,
} from './fixtures.test.ts';
import { mulberry32, randomInt, shuffled } from './rng.ts';
import type { Rng } from './rng.ts';
import type {
  Assignment,
  DayModifiers,
  JobDef,
  Puzzle,
  ShiftJob,
  ShiftResult,
  ShiftWorker,
  Skill,
  WorkerStatus,
} from './types.ts';

// ---------------------------------------------------------------------------
// Hand-made fixtures for the rule tests
// ---------------------------------------------------------------------------
//   ada m5 b2 c2, animals +2
//   bob m2 b5 c2, tech -2
//   cy  m2 b2 c5, crowds +2
const ADA = worker('ada', [5, 2, 2], 'animals', 2);
const BOB = worker('bob', [2, 5, 2], 'tech', -2);
const CY = worker('cy', [2, 2, 5], 'crowds', 2);

//   x1 solo  animals muscle 4,  2h, pay 30, window hours 0-1
//   x2 pair  food    brains 7,  1h, pay 60, window hour 1
//   x4 solo  food    charm 3,   1h, pay 20, window hour 2
//   x3 trio  crowds  charm 10,  3h, pay 90, window hour 7 (runs past 5pm)
// ("solo", "pair", "trio" are the intended crew sizes; teamMax is not a limit.)
const X1 = timed(job('x1', ['animals'], { muscle: 4 }, 2, 30, 1), 0, 2);
const X2 = timed(job('x2', ['food'], { brains: 7 }, 1, 60, 2), 1, 1);
const X4 = timed(job('x4', ['food'], { charm: 3 }, 1, 20, 1), 2, 1);
const X3 = timed(job('x3', ['crowds'], { charm: 10 }, 3, 90, 3), 7, 1);

const puzzleOf = (workers: ShiftWorker[], jobs: ShiftJob[], day = '2026-12-09'): Puzzle => ({
  day,
  shiftNumber: shiftNumberFor(day),
  workers,
  jobs,
  perfectScore: solvePerfect(workers, jobs),
});

const rulePuzzle = (): Puzzle =>
  puzzleOf([staffed(ADA), staffed(BOB), staffed(CY)], [X1, X2, X4, X3]);

const at = (jobId: string, workerIds: string[], hour: number): Assignment => ({
  jobId,
  workerIds,
  hour,
});

// ---------------------------------------------------------------------------
// Independent brute force: decide job by job (not hour by hour), trying every
// team of every size (1 to all workers, or 1 to maxSize) at every legal hour,
// with team skill computed here. Unlike the solver it keeps every paying team,
// minimal or not, and merges no workers. Its only pruning is the plain bound
// "pay so far + best pay of every job left".
// ---------------------------------------------------------------------------

const bruteTeamPay = (team: readonly ShiftWorker[], def: JobDef): number => {
  let missing = 0;
  for (const skill of SKILL_LIST) {
    const need = def.needs[skill];
    if (need === undefined) continue;
    let sum = 0;
    for (const m of team) {
      const quirk = def.tags.includes(m.quirk.tag) ? m.quirk.mod : 0;
      const status = m.status === 'burntOut' ? -1 : m.status === 'firedUp' ? 1 : 0;
      sum += Math.max(0, m.skills[skill] + quirk + status);
    }
    missing += Math.max(0, need - sum);
  }
  return earnedFor(def.pay, ratingFor(missing));
};

const bruteForce = (
  workers: ShiftWorker[],
  jobs: ShiftJob[],
  maxSize: number = workers.length
): number => {
  const indexes = workers.map((_, w) => w);
  const options = jobs.map((def) => {
    const list: { team: number[]; gain: number }[] = [];
    for (let size = 1; size <= maxSize; size++) {
      for (const team of combos(indexes, size)) {
        const gain = bruteTeamPay(
          team.map((w) => must(workers[w])),
          def
        );
        // A team that earns nothing is never better than sending nobody.
        if (gain > 0) list.push({ team, gain });
      }
    }
    // Best pay first (stable), so good totals are found early.
    return list.sort((a, b) => b.gain - a.gain);
  });
  // suffixBest[i]: the most jobs i.. could pay if every one got its best team.
  const suffixBest: number[] = new Array<number>(jobs.length + 1).fill(0);
  for (let i = jobs.length - 1; i >= 0; i--) {
    suffixBest[i] = (suffixBest[i + 1] ?? 0) + (options[i]?.[0]?.gain ?? 0);
  }
  // busy[w]: bit h set while worker w is out at hour h.
  const busy = workers.map(() => 0);
  const hoursMask = (from: number, to: number): number =>
    ((1 << to) - 1) & ~((1 << from) - 1);
  let best = 0;
  const go = (index: number, value: number): void => {
    if (value > best) best = value;
    const def = jobs[index];
    if (def === undefined) return;
    if (value + (suffixBest[index] ?? 0) <= best) return;
    const last = Math.min(HOURS_PER_SHIFT - 1, def.arrives + def.patience - 1);
    for (const { team, gain } of options[index] ?? []) {
      // Sorted by pay: no later team of this job can beat the best either.
      if (value + gain + (suffixBest[index + 1] ?? 0) <= best) break;
      for (let hour = def.arrives; hour <= last; hour++) {
        const bits = hoursMask(hour, hour + def.duration);
        if (team.some((w) => ((busy[w] ?? 0) & bits) !== 0)) continue;
        for (const w of team) busy[w] = (busy[w] ?? 0) | bits;
        go(index + 1, value + gain);
        for (const w of team) busy[w] = (busy[w] ?? 0) & ~bits;
      }
    }
    go(index + 1, value);
  };
  go(0, 0);
  return best;
};

// Random small cases: any skills 1-5, any quirk and status, intended crew
// size 1-3 with crew-sized needs, durations 1-4, patience 1-3, arrivals 0-8. Sometimes a
// worker has an exact clone, to exercise the interchangeable-worker merge.
const STATUSES: WorkerStatus[] = ['normal', 'normal', 'burntOut', 'firedUp'];

const randomCase = (
  seed: number,
  workerCount: number,
  jobCount: number
): { workers: ShiftWorker[]; jobs: ShiftJob[] } => {
  const rng = mulberry32(seed);
  const pickOne = <T>(r: Rng, items: readonly T[]): T => must(items[randomInt(r, items.length)]);
  const workers: ShiftWorker[] = [];
  for (let w = 0; w < workerCount; w++) {
    const first = workers[0];
    if (w > 0 && first !== undefined && rng() < 0.25) {
      workers.push({ ...first, id: `clone${w}`, name: `Clone${w}` });
      continue;
    }
    const def = worker(
      `w${w}`,
      [1 + randomInt(rng, 5), 1 + randomInt(rng, 5), 1 + randomInt(rng, 5)],
      pickOne(rng, TAG_LIST),
      rng() < 0.5 ? 2 : -2
    );
    workers.push(staffed(def, pickOne(rng, STATUSES)));
  }
  const jobs: ShiftJob[] = [];
  for (let j = 0; j < jobCount; j++) {
    const teamMax = pickOne(rng, [1, 2, 3] as const);
    const [low, high] = teamMax === 1 ? [2, 6] : teamMax === 2 ? [4, 9] : [6, 13];
    const skills = shuffled(rng, SKILL_LIST);
    const needs: Partial<Record<Skill, number>> = {};
    needs[must(skills[0])] = low + randomInt(rng, high - low + 1);
    if (rng() < 0.4) needs[must(skills[1])] = low + randomInt(rng, high - low + 1);
    const def = job(
      `j${j}`,
      shuffled(rng, TAG_LIST).slice(0, 1 + randomInt(rng, 2)),
      needs,
      pickOne(rng, [1, 2, 3, 4] as const),
      10 * (2 + randomInt(rng, 11)),
      teamMax
    );
    jobs.push(timed(def, rng() < 0.05 ? 8 : randomInt(rng, 8), 1 + randomInt(rng, 3)));
  }
  jobs.sort((a, b) => a.arrives - b.arrives);
  return { workers, jobs };
};

const totalPay = (jobs: readonly JobDef[]): number => {
  let sum = 0;
  for (const j of jobs) sum += j.pay;
  return sum;
};

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

void test('dayString is the UTC date', () => {
  assert.equal(dayString(new Date('2026-12-07T00:00:00Z')), '2026-12-07');
  assert.equal(dayString(new Date('2026-12-07T23:59:59.999Z')), '2026-12-07');
  assert.equal(dayString(new Date('2026-12-08T01:30:00+05:00')), '2026-12-07');
  assert.equal(dayString(new Date(Date.UTC(2027, 0, 1))), '2027-01-01');
});

void test('shiftNumberFor counts whole UTC days from LAUNCH_DAY', () => {
  assert.equal(LAUNCH_DAY, '2026-12-07');
  assert.equal(shiftNumberFor('2026-12-07'), 1);
  assert.equal(shiftNumberFor('2026-12-08'), 2);
  assert.equal(shiftNumberFor('2027-01-01'), 26);
  assert.equal(shiftNumberFor('2027-12-07'), 366);
  assert.equal(shiftNumberFor('2026-12-06'), 0);
  assert.throws(() => shiftNumberFor('tomorrow'));
  assert.throws(() => shiftNumberFor('2026-12-7'));
});

void test('hourLabel', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map(hourLabel),
    ['9am', '10am', '11am', '12pm', '1pm', '2pm', '3pm', '4pm', '5pm']
  );
});

// ---------------------------------------------------------------------------
// Rule 8: skills, team skill, shortfall, rating, pay
// ---------------------------------------------------------------------------

void test('effectiveSkill = base + quirk (tag match) + status, unclamped', () => {
  assert.equal(effectiveSkill(staffed(ADA), X1, 'muscle'), 7);
  assert.equal(effectiveSkill(staffed(ADA), X2, 'muscle'), 5);
  // The quirk applies to every skill on a tagged job.
  assert.equal(effectiveSkill(staffed(ADA), X1, 'charm'), 4);
  assert.equal(effectiveSkill(staffed(ADA, 'burntOut'), X2, 'muscle'), 4);
  assert.equal(effectiveSkill(staffed(ADA, 'firedUp'), X1, 'muscle'), 8);
  const techJob = job('t', ['tech'], { muscle: 3 }, 1, 20);
  assert.equal(effectiveSkill(staffed(BOB, 'burntOut'), techJob, 'muscle'), -1);
  // A member never counts below 0.
  assert.equal(memberSkill(staffed(BOB, 'burntOut'), techJob, 'muscle'), 0);
  assert.equal(memberSkill(staffed(BOB), techJob, 'brains'), 3);
});

void test('team skill: sum of members with quirk, status and the 0 floor', () => {
  const techJob = job('t', ['tech'], { muscle: 6 }, 1, 50, 2);
  // ada 5 + bob max(0, 2 - 2 - 1) = 5 (not 4).
  assert.deepEqual(teamSkillsOf([staffed(ADA), staffed(BOB, 'burntOut')], techJob), {
    muscle: 5,
    brains: 2 + 2,
    charm: 2 + 0,
  });
  assert.equal(shortfall([staffed(ADA), staffed(BOB, 'burntOut')], techJob), 1);
  // A quirk on the job's tag counts for every member who has it.
  assert.deepEqual(teamSkillsOf([staffed(ADA), staffed(CY, 'firedUp')], X1), {
    muscle: 7 + 3,
    brains: 4 + 3,
    charm: 4 + 6,
  });
  // Empty team.
  assert.deepEqual(teamSkillsOf([], X1), { muscle: 0, brains: 0, charm: 0 });
  assert.equal(shortfall([], X1), 4);
});

void test('shortfall sums over needed skills only (surplus does not offset)', () => {
  const two = job('two', ['food'], { muscle: 6, charm: 6 }, 1, 60, 2);
  assert.equal(shortfall([staffed(ADA)], two), 1 + 4);
  assert.equal(shortfall([staffed(ADA), staffed(CY)], two), 0);
  assert.equal(shortfall([staffed(ADA), staffed(BOB)], two), 0 + 2);
  assert.equal(shortfall([staffed(BOB), staffed(CY)], two), 2 + 0);
  assert.equal(shortfall([staffed(BOB, 'burntOut'), staffed(CY)], two), 3 + 0);
});

void test('ratingFor and earnedFor, including rounding', () => {
  assert.equal(ratingFor(0), 'great');
  assert.equal(ratingFor(-3), 'great');
  assert.equal(ratingFor(1), 'ok');
  assert.equal(ratingFor(2), 'messy');
  assert.equal(ratingFor(3), 'disaster');
  assert.equal(ratingFor(9), 'disaster');
  for (const pay of [20, 30, 50, 80, 100, 120]) {
    assert.equal(earnedFor(pay, 'great'), pay);
    assert.equal(earnedFor(pay, 'ok'), (pay * 6) / 10);
    assert.equal(earnedFor(pay, 'messy'), (pay * 3) / 10);
    assert.equal(earnedFor(pay, 'disaster'), 0);
    assert.equal(earnedFor(pay, 'missed'), 0);
  }
  assert.equal(earnedFor(25, 'ok'), 15);
  assert.equal(earnedFor(25, 'messy'), 8);
  assert.equal(earnedFor(35, 'messy'), 11);
});

void test('teamKey and teamLabel', () => {
  assert.equal(teamKey(['pip']), 'pip');
  assert.equal(teamKey(['pip', 'bruno']), 'bruno+pip');
  assert.equal(teamKey(['pip', 'kai', 'bruno']), 'bruno+kai+pip');
  assert.equal(teamKey(['kai', 'bruno', 'pip']), teamKey(['bruno', 'pip', 'kai']));
  assert.equal(teamKey([]), '');
  assert.equal(teamLabel(['Pip']), 'Pip');
  assert.equal(teamLabel(['Big Bruno', 'Pip']), 'Big Bruno and Pip');
  assert.equal(teamLabel(['Big Bruno', 'Pip', 'Kai']), 'Big Bruno, Pip and Kai');
  assert.equal(teamLabel([]), '');
});

void test('teamSkills drives the need bars', () => {
  const puzzle = rulePuzzle();
  assert.deepEqual(teamSkills(puzzle, [], 'x2'), { muscle: 0, brains: 0, charm: 0 });
  assert.deepEqual(teamSkills(puzzle, ['bob'], 'x2'), { muscle: 2, brains: 5, charm: 2 });
  assert.deepEqual(teamSkills(puzzle, ['bob', 'ada'], 'x2'), {
    muscle: 7,
    brains: 7,
    charm: 4,
  });
  // Order does not matter; a repeated id counts once.
  assert.deepEqual(teamSkills(puzzle, ['ada', 'bob'], 'x2'), teamSkills(puzzle, ['bob', 'ada'], 'x2'));
  assert.deepEqual(teamSkills(puzzle, ['bob', 'bob'], 'x2'), teamSkills(puzzle, ['bob'], 'x2'));
  // Quirk: ada on the animals job.
  assert.equal(teamSkills(puzzle, ['ada'], 'x1').muscle, 7);
  assert.throws(() => teamSkills(puzzle, ['ghost'], 'x2'), /Unknown worker/);
  assert.throws(() => teamSkills(puzzle, ['ada'], 'nope'), /Unknown job/);
});

void test('previewRating rates a team (empty team by zero skill)', () => {
  const puzzle = rulePuzzle();
  assert.equal(previewRating(puzzle, ['ada'], 'x1'), 'great');
  assert.equal(previewRating(puzzle, ['bob'], 'x1'), 'messy');
  assert.equal(previewRating(puzzle, ['bob'], 'x2'), 'messy');
  assert.equal(previewRating(puzzle, ['bob', 'cy'], 'x2'), 'great');
  assert.equal(previewRating(puzzle, ['ada', 'cy'], 'x2'), 'disaster');
  assert.equal(previewRating(puzzle, ['cy', 'ada'], 'x3'), 'ok');
  assert.equal(previewRating(puzzle, ['cy', 'ada', 'bob'], 'x3'), 'great');
  assert.equal(previewRating(puzzle, [], 'x1'), 'disaster');
  const tiny = puzzleOf([staffed(ADA)], [timed(job('tiny', ['food'], { charm: 2 }, 1, 20), 0, 1)]);
  assert.equal(previewRating(tiny, [], 'tiny'), 'messy');
  assert.throws(() => previewRating(puzzle, ['nobody'], 'x1'));
  assert.throws(() => previewRating(puzzle, ['ada'], 'nope'));
});

// ---------------------------------------------------------------------------
// Rules 6-7: windows, teams and busy workers
// ---------------------------------------------------------------------------

void test('canAssign: window edges (rule 6)', () => {
  const puzzle = rulePuzzle();
  assert.equal(canAssign(puzzle, [], at('x1', ['ada'], 0)), true);
  assert.equal(canAssign(puzzle, [], at('x1', ['ada'], 1)), true);
  assert.equal(canAssign(puzzle, [], at('x1', ['ada'], 2)), false);
  assert.equal(canAssign(puzzle, [], at('x1', ['ada'], -1)), false);
  assert.equal(canAssign(puzzle, [], at('x2', ['bob', 'cy'], 0)), false);
  assert.equal(canAssign(puzzle, [], at('x2', ['bob', 'cy'], 1)), true);
  assert.equal(canAssign(puzzle, [], at('x2', ['bob', 'cy'], 2)), false);
  // A job may run past the end of the shift...
  assert.equal(canAssign(puzzle, [], at('x3', ['cy', 'ada', 'bob'], 7)), true);
  // ...but can never be assigned after hour 7.
  assert.equal(canAssign(puzzle, [], at('x3', ['cy'], 8)), false);
  assert.equal(canAssign(puzzle, [], at('x3', ['cy'], 6)), false);
});

void test('canAssign: team size, duplicates, unknown ids, double assignment', () => {
  const puzzle = rulePuzzle();
  // teamMax is not a limit (rule 7): any team of distinct free workers goes,
  // whatever it rates. An empty team never does.
  assert.equal(canAssign(puzzle, [], at('x1', ['ada', 'bob'], 0)), true);
  assert.equal(canAssign(puzzle, [], at('x1', ['cy', 'bob', 'ada'], 0)), true);
  assert.equal(canAssign(puzzle, [], at('x2', ['ada', 'bob', 'cy'], 1)), true);
  assert.equal(canAssign(puzzle, [], at('x2', [], 1)), false);
  assert.equal(canAssign(puzzle, [], at('x2', ['ada'], 1)), true);
  assert.equal(canAssign(puzzle, [], at('x3', ['ada', 'bob'], 7)), true);
  // Duplicate member.
  assert.equal(canAssign(puzzle, [], at('x2', ['bob', 'bob'], 1)), false);
  assert.equal(canAssign(puzzle, [], at('x3', ['cy', 'ada', 'cy'], 7)), false);
  // Unknown ids.
  assert.equal(canAssign(puzzle, [], at('nope', ['ada'], 0)), false);
  assert.equal(canAssign(puzzle, [], at('x1', ['nobody'], 0)), false);
  assert.equal(canAssign(puzzle, [], at('x2', ['bob', 'nobody'], 1)), false);
  // Non-integer hour.
  assert.equal(canAssign(puzzle, [], at('x1', ['ada'], 0.5)), false);
  assert.equal(canAssign(puzzle, [], at('x1', ['ada'], Number.NaN)), false);
  // Double assignment of a job.
  assert.equal(canAssign(puzzle, [at('x1', ['ada'], 0)], at('x1', ['bob'], 1)), false);
});

void test('canAssign: a whole five-worker shift can go to one solo job, six never', () => {
  assert.equal(MAX_TEAM_SIZE, 5);
  const five = ROSTER.slice(0, 5).map((def) => staffed(def));
  const ids = five.map((w) => w.id);
  const solo = timed(job('solo', ['food'], { muscle: 3 }, 2, 30, 1), 0, 2);
  const other = timed(job('other', ['food'], { charm: 3 }, 1, 20, 1), 1, 1);
  const puzzle = puzzleOf(five, [solo, other]);
  const all = at('solo', ids, 0);
  assert.equal(canAssign(puzzle, [], all), true);
  // Everyone is busy for hours 0-1, so nobody can take `other` at hour 1.
  for (const id of ids) {
    assert.equal(canAssign(puzzle, [all], at('other', [id], 1)), false);
    assert.equal(workerFreeAt(puzzle, [all], id), 2);
  }
  const result = scoreShift(puzzle, [all]);
  assert.equal(result.jobs[0]?.rating, 'great');
  assert.equal(result.jobs[0]?.line, 'Big Bruno, Kai, Gus, Nadia and Pip aced solo. Go Big Bruno!');
  // Six distinct workers exceed MAX_TEAM_SIZE (only possible off a real shift).
  const six = ROSTER.slice(0, 6).map((def) => staffed(def));
  const sixPuzzle = puzzleOf(six, [solo]);
  const sixIds = six.map((w) => w.id);
  assert.equal(canAssign(sixPuzzle, [], at('solo', sixIds, 0)), false);
  assert.equal(canAssign(sixPuzzle, [], at('solo', sixIds.slice(1), 0)), true);
  assert.throws(() => scoreShift(sixPuzzle, [at('solo', sixIds, 0)]), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, /1 to 5 workers/);
    assert.doesNotMatch(error.message, /teamMax/);
    return true;
  });
});

void test('canAssign: busy members (rule 7)', () => {
  const puzzle = rulePuzzle();
  const adaOnX1 = [at('x1', ['ada'], 0)];
  // ada is busy for hours 0-1, whatever her place in the team.
  assert.equal(canAssign(puzzle, adaOnX1, at('x2', ['ada', 'bob'], 1)), false);
  assert.equal(canAssign(puzzle, adaOnX1, at('x2', ['bob', 'ada'], 1)), false);
  assert.equal(canAssign(puzzle, adaOnX1, at('x2', ['bob', 'cy'], 1)), true);
  // Free again exactly at hour 2.
  assert.equal(canAssign(puzzle, adaOnX1, at('x4', ['ada'], 2)), true);
  // Overlap is checked both ways, whatever the order of `current`.
  const pairAt1 = [at('x2', ['bob', 'ada'], 1)];
  assert.equal(canAssign(puzzle, pairAt1, at('x1', ['ada'], 0)), false);
  assert.equal(canAssign(puzzle, pairAt1, at('x1', ['ada'], 1)), false);
  assert.equal(canAssign(puzzle, pairAt1, at('x4', ['bob'], 2)), true);
  // Started at hour 1, x1 keeps ada busy through hour 2.
  assert.equal(canAssign(puzzle, [at('x1', ['ada'], 1)], at('x4', ['ada'], 2)), false);
  // A team member busy on a long job.
  const late: Assignment[] = [at('x4', ['cy'], 2)];
  assert.equal(canAssign(puzzle, late, at('x3', ['bob', 'cy'], 7)), true);
});

void test('workerFreeAt: any assignment containing the worker', () => {
  const puzzle = rulePuzzle();
  assert.equal(workerFreeAt(puzzle, [], 'ada'), 0);
  const plan = [at('x2', ['bob', 'cy'], 1)];
  assert.equal(workerFreeAt(puzzle, plan, 'bob'), 2);
  assert.equal(workerFreeAt(puzzle, plan, 'cy'), 2);
  assert.equal(workerFreeAt(puzzle, plan, 'ada'), 0);
  assert.equal(
    workerFreeAt(puzzle, [at('x3', ['cy', 'ada', 'bob'], 7), at('x1', ['ada'], 0)], 'ada'),
    10
  );
  assert.equal(workerFreeAt(puzzle, [at('ghost', ['ada'], 3)], 'ada'), 0);
});

// ---------------------------------------------------------------------------
// scoreShift (rules 8-9, 13)
// ---------------------------------------------------------------------------

void test('scoreShift: full result with {worker} and {team}, any input order', () => {
  const puzzle = rulePuzzle();
  assert.equal(puzzle.perfectScore, 200);
  const assignments = [
    at('x3', ['cy', 'ada'], 7),
    at('x1', ['ada'], 0),
    at('x2', ['cy', 'bob'], 1),
  ];
  const expected: ShiftResult = {
    score: 144,
    perfectScore: 200,
    stars: 2,
    jobs: [
      {
        jobId: 'x1',
        workerIds: ['ada'],
        hour: 0,
        rating: 'great',
        earned: 30,
        line: 'Ada aced x1. Go Ada!',
      },
      {
        jobId: 'x2',
        workerIds: ['cy', 'bob'],
        hour: 1,
        rating: 'great',
        earned: 60,
        line: 'Cy and Bob aced x2. Go Cy!',
      },
      {
        jobId: 'x4',
        workerIds: [],
        hour: null,
        rating: 'missed',
        earned: 0,
        line: 'Nobody and Nobody never came for x4.',
      },
      {
        jobId: 'x3',
        workerIds: ['cy', 'ada'],
        hour: 7,
        rating: 'ok',
        earned: 54,
        line: 'Cy managed x3.',
      },
    ],
  };
  assert.deepEqual(scoreShift(puzzle, assignments), expected);
  assert.deepEqual(scoreShift(puzzle, [...assignments].reverse()), expected);
  // Input is not mutated.
  assert.deepEqual(assignments[0], at('x3', ['cy', 'ada'], 7));
});

void test('scoreShift: three-name team line, messy, disaster, empty, perfect', () => {
  const puzzle = rulePuzzle();
  const trio = scoreShift(puzzle, [at('x3', ['bob', 'cy', 'ada'], 7)]);
  assert.equal(trio.jobs[3]?.line, 'Bob, Cy and Ada aced x3. Go Bob!');
  assert.deepEqual(trio.jobs[3]?.workerIds, ['bob', 'cy', 'ada']);

  const messy = scoreShift(puzzle, [at('x2', ['bob'], 1)]);
  assert.equal(messy.jobs[1]?.rating, 'messy');
  assert.equal(messy.jobs[1]?.earned, 18);
  assert.equal(messy.jobs[1]?.line, 'Bob fumbled x2.');

  const disaster = scoreShift(puzzle, [at('x2', ['ada', 'cy'], 1)]);
  assert.equal(disaster.jobs[1]?.rating, 'disaster');
  assert.equal(disaster.jobs[1]?.earned, 0);
  assert.equal(disaster.jobs[1]?.line, 'Ada wrecked x2.');
  assert.equal(disaster.score, 0);

  const empty = scoreShift(puzzle, []);
  assert.equal(empty.score, 0);
  assert.equal(empty.stars, 0);
  assert.ok(empty.jobs.every((j) => j.rating === 'missed' && j.workerIds.length === 0));

  const perfect = scoreShift(puzzle, [
    at('x1', ['ada'], 0),
    at('x2', ['bob', 'cy'], 1),
    at('x4', ['cy'], 2),
    at('x3', ['ada', 'bob', 'cy'], 7),
  ]);
  assert.equal(perfect.score, 200);
  assert.equal(perfect.stars, 3);
});

void test('scoreShift throws on every kind of illegal input', () => {
  const puzzle = rulePuzzle();
  const bad: Assignment[][] = [
    [at('nope', ['ada'], 0)],
    [at('x1', ['nobody'], 0)],
    [at('x1', [], 0)],
    [at('x2', ['bob', 'bob'], 1)],
    [at('x3', ['ada', 'bob', 'cy', 'ada'], 7)],
    [at('x1', ['ada'], 0), at('x1', ['bob'], 1)],
    [at('x1', ['ada'], 0), at('x1', ['ada'], 0)],
    [at('x1', ['ada'], 2)],
    [at('x2', ['bob'], 0)],
    [at('x3', ['cy'], 8)],
    [at('x1', ['ada'], -1)],
    [at('x1', ['ada'], 0), at('x2', ['bob', 'ada'], 1)],
    [at('x2', ['ada', 'bob'], 1), at('x1', ['ada'], 0)],
    [at('x4', ['ada'], 2), at('x1', ['ada'], 1)],
    [at('x1', ['ada'], 0.5)],
    [at('x1', ['ada'], Number.NaN)],
    [at('x1', ['ada'], Number.POSITIVE_INFINITY)],
  ];
  for (const assignments of bad) {
    assert.throws(() => scoreShift(puzzle, assignments), Error, JSON.stringify(assignments));
  }
  // Error messages never mention teamMax (it is not a rule any more).
  for (const assignments of bad) {
    try {
      scoreShift(puzzle, assignments);
    } catch (error) {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, /teamMax/);
    }
  }
  // A crew bigger than the intended size is legal and scored normally.
  const big = scoreShift(puzzle, [at('x1', ['bob', 'ada', 'cy'], 0)]);
  assert.equal(big.jobs[0]?.rating, 'great');
  assert.equal(big.jobs[0]?.line, 'Bob, Ada and Cy aced x1. Go Bob!');
});

void test('stars thresholds (rule 9): 85%, 60%, 35%', () => {
  assert.equal(starsFor(100, 100), 3);
  assert.equal(starsFor(85, 100), 3);
  assert.equal(starsFor(84, 100), 2);
  assert.equal(starsFor(60, 100), 2);
  assert.equal(starsFor(59, 100), 1);
  assert.equal(starsFor(35, 100), 1);
  assert.equal(starsFor(34, 100), 0);
  assert.equal(starsFor(0, 100), 0);
  assert.equal(starsFor(0, 0), 0);
  assert.equal(starsFor(10, 0), 0);
  // 210: 85% is 178.5, 60% is 126, 35% is 73.5.
  assert.equal(starsFor(179, 210), 3);
  assert.equal(starsFor(178, 210), 2);
  assert.equal(starsFor(126, 210), 2);
  assert.equal(starsFor(125, 210), 1);
  assert.equal(starsFor(74, 210), 1);
  assert.equal(starsFor(73, 210), 0);
  // Exact boundaries where floating point would be at risk (20 * 0.85 etc).
  assert.equal(starsFor(17, 20), 3);
  assert.equal(starsFor(12, 20), 2);
  assert.equal(starsFor(7, 20), 1);
  assert.equal(starsFor(357, 420), 3);
  assert.equal(starsFor(356, 420), 2);
  assert.equal(starsFor(147, 420), 1);
  assert.equal(starsFor(146, 420), 0);
  // Every perfect score up to 2000: the first score at each line gets the
  // stars, one less does not. Lines worked out in whole numbers here.
  const ceilDiv = (a: number, b: number): number => Math.floor((a + b - 1) / b);
  for (let perfect = 1; perfect <= 2000; perfect++) {
    const lines: [number, 1 | 2 | 3][] = [
      [ceilDiv(perfect * 17, 20), 3],
      [ceilDiv(perfect * 3, 5), 2],
      [ceilDiv(perfect * 7, 20), 1],
    ];
    for (const [first, stars] of lines) {
      assert.ok(starsFor(first, perfect) >= stars, `${first}/${perfect}`);
      assert.ok(starsFor(first - 1, perfect) < stars, `${first - 1}/${perfect}`);
    }
    assert.equal(starsFor(perfect, perfect), 3);
  }
  const zero: Puzzle = { ...rulePuzzle(), perfectScore: 0 };
  assert.equal(scoreShift(zero, []).stars, 0);
});

// ---------------------------------------------------------------------------
// Greedy player
// ---------------------------------------------------------------------------

void test('greedy: smallest great team, roster order on ties', () => {
  const trio = [staffed(ADA), staffed(BOB), staffed(CY)];
  // No single worker is great on brains 7; ada+bob and bob+cy are. ada+bob
  // comes first in roster order.
  const pair = timed(job('pair', ['food'], { brains: 7 }, 1, 60, 3), 0, 1);
  assert.deepEqual(greedyPlan(trio, [pair]), [at('pair', ['ada', 'bob'], 0)]);
  // A single great worker beats any bigger team.
  const solo = timed(job('solo', ['food'], { brains: 5 }, 1, 60, 3), 0, 1);
  assert.deepEqual(greedyPlan(trio, [solo]), [at('solo', ['bob'], 0)]);
  assert.equal(greedyScore(trio, [solo]), 60);
});

void test('greedy: lowest shortfall otherwise (smaller team, then roster order)', () => {
  const trio = [staffed(ADA), staffed(BOB), staffed(CY)];
  // charm 8 (intended pair): no pair is great (ada+cy and bob+cy reach 7),
  // but all three reach 9, so the greedy player sends all three.
  const hard = timed(job('hard', ['food'], { charm: 8 }, 1, 50, 2), 0, 1);
  assert.deepEqual(greedyPlan(trio, [hard]), [at('hard', ['ada', 'bob', 'cy'], 0)]);
  assert.equal(greedyScore(trio, [hard]), 50);
  // On a tech job bob adds 0 charm: ada+cy and ada+bob+cy tie at shortfall
  // 1, so the pair goes.
  const techy = timed(job('techy', ['tech'], { charm: 8 }, 1, 50, 2), 0, 1);
  assert.deepEqual(greedyPlan(trio, [techy]), [at('techy', ['ada', 'cy'], 0)]);
  assert.equal(greedyScore(trio, [techy]), 30);
  // A solo job (intended crew 1) that no single worker does well still gets
  // the best team of any size.
  const soloJob = timed(job('lone', ['food'], { muscle: 6 }, 1, 40, 1), 0, 1);
  assert.deepEqual(greedyPlan(trio, [soloJob]), [at('lone', ['ada', 'bob'], 0)]);
  // Same size, same shortfall: roster order (ada+bob before ada+cy).
  const even = timed(job('even', ['food'], { muscle: 7 }, 1, 40, 1), 0, 1);
  assert.deepEqual(greedyPlan(trio, [even]), [at('even', ['ada', 'bob'], 0)]);
  // zed adds 0 muscle on water jobs: ada alone and ada+zed tie at shortfall
  // 2, so the smaller team goes.
  const zed = staffed(worker('zed', [1, 4, 4], 'water', -2));
  const wet = timed(job('wet', ['water'], { muscle: 7 }, 1, 50, 2), 0, 1);
  assert.deepEqual(greedyPlan([zed, staffed(ADA)], [wet]), [at('wet', ['ada'], 0)]);
});

void test('greedy: never sends a team that would earn 0; the job waits', () => {
  const pair = [staffed(ADA), staffed(CY)];
  // q takes cy at hour 0. p (charm 5) would be a disaster for ada alone, so
  // nobody goes; at hour 1 cy is back and does it great.
  const q = timed(job('q', ['food'], { charm: 3 }, 1, 30, 1), 0, 1);
  const p = timed(job('p', ['food'], { charm: 5 }, 1, 40, 1), 0, 2);
  assert.deepEqual(greedyPlan(pair, [q, p]), [at('q', ['cy'], 0), at('p', ['cy'], 1)]);
  assert.equal(greedyScore(pair, [q, p]), 70);
  // With no second chance, p is simply missed.
  const p1 = timed(job('p', ['food'], { charm: 5 }, 1, 40, 1), 0, 1);
  assert.deepEqual(greedyPlan(pair, [q, p1]), [at('q', ['cy'], 0)]);
  // Nobody can earn anything at all: no plan.
  const impossible = timed(job('imp', ['food'], { charm: 20 }, 1, 100, 3), 0, 2);
  assert.deepEqual(greedyPlan(pair, [impossible]), []);
});

void test('greedy: arrival order wins workers; busy workers wait', () => {
  const solo = [staffed(CY)];
  const first = timed(job('first', ['food'], { charm: 3 }, 2, 20, 1), 0, 1);
  const second = timed(job('second', ['food'], { charm: 3 }, 1, 60, 1), 0, 3);
  // first grabs cy for hours 0-1 even though second pays more; second is
  // done at hour 2.
  assert.deepEqual(greedyPlan(solo, [first, second]), [
    at('first', ['cy'], 0),
    at('second', ['cy'], 2),
  ]);
  // The solver does better by waiting.
  const late = timed(job('late', ['food'], { charm: 3 }, 1, 60, 1), 1, 1);
  assert.equal(greedyScore(solo, [first, late]), 20);
  assert.equal(solvePerfect(solo, [first, late]), 60);
});

void test('greedy plans are legal and score what scoreShift says', () => {
  let bigger = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const { workers, jobs } = randomCase(seed, 5, 12);
    const puzzle = puzzleOf(workers, jobs);
    const plan = greedyPlan(workers, jobs);
    const result = scoreShift(puzzle, plan);
    assert.equal(result.score, greedyScore(workers, jobs), `seed ${seed}`);
    for (const a of plan) {
      const def = must(jobs.find((j) => j.id === a.jobId));
      assert.ok(a.workerIds.length >= 1 && a.workerIds.length <= MAX_TEAM_SIZE);
      assert.ok(canAssign(puzzle, plan.filter((b) => b !== a), a), JSON.stringify(a));
      if (a.workerIds.length > def.teamMax) bigger++;
      assert.ok(must(result.jobs.find((r) => r.jobId === a.jobId)).earned > 0);
    }
  }
  // Teams bigger than the intended crew size do happen.
  assert.ok(bigger > 0);
});

// ---------------------------------------------------------------------------
// Solver
// ---------------------------------------------------------------------------

void test('solvePerfect: simple and team cases', () => {
  assert.equal(solvePerfect([], []), 0);
  assert.equal(solvePerfect([staffed(ADA)], []), 0);
  assert.equal(solvePerfect([], [X1]), 0);
  assert.equal(solvePerfect([staffed(ADA)], [X1]), 30);
  // One worker, two jobs in the same single hour: only the better one.
  const a = timed(job('a', ['food'], { muscle: 3 }, 1, 20), 0, 1);
  const b = timed(job('b', ['food'], { muscle: 3 }, 1, 40), 0, 1);
  assert.equal(solvePerfect([staffed(ADA)], [a, b]), 40);
  // Patience lets the second one wait.
  const b2 = timed(job('b', ['food'], { muscle: 3 }, 1, 40), 0, 2);
  assert.equal(solvePerfect([staffed(ADA)], [a, b2]), 60);
  // A job arriving at hour 7 with duration 3 still pays in full.
  assert.equal(solvePerfect([staffed(ADA), staffed(BOB), staffed(CY)], [X3]), 90);
  // A job arriving after the shift can never be done.
  const late = timed(job('late', ['food'], { muscle: 3 }, 1, 60), 8, 3);
  assert.equal(solvePerfect([staffed(ADA)], [late]), 0);
  // Only a pair can do x2 well.
  assert.equal(solvePerfect([staffed(BOB)], [X2]), 18);
  assert.equal(solvePerfect([staffed(BOB), staffed(CY)], [X2]), 60);
  // teamMax does not cap the team: charm 10 (intended pair) needs three,
  // and three may go.
  const uncapped = timed(job('cap', ['crowds'], { charm: 10 }, 1, 90, 2), 0, 1);
  assert.equal(solvePerfect([staffed(ADA), staffed(BOB), staffed(CY)], [uncapped]), 90);
  // A solo job done by a pair because no one can do it alone.
  const heavy = timed(job('heavy', ['food'], { muscle: 7 }, 1, 40, 1), 0, 1);
  assert.equal(solvePerfect([staffed(ADA), staffed(BOB)], [heavy]), 40);
  // Five workers, one job that needs all of them: muscle 5+4+5+(3+2 food)+1
  // = 20. The best four reach 19 (ok).
  const five = ROSTER.slice(0, 5).map((def) => staffed(def));
  const everyone = timed(job('all', ['food'], { muscle: 20 }, 1, 120, 3), 0, 1);
  assert.equal(solvePerfect(five, [everyone]), 120);
  assert.equal(bruteForce(five, [everyone], 4), 72);
});

void test('solvePerfect: leaving a useless member at home frees them', () => {
  // big (teamMax 3, charm 7): cy+bob is great, so is cy+bob+ada, but ada is
  // needed on muscle at the same hour. Only the minimal team reaches 130.
  const big = timed(job('big', ['food'], { charm: 7 }, 2, 80, 3), 0, 1);
  const lift = timed(job('lift', ['food'], { muscle: 5 }, 1, 50, 1), 0, 1);
  const trio = [staffed(ADA), staffed(BOB), staffed(CY)];
  assert.equal(solvePerfect(trio, [big, lift]), 130);
  assert.equal(bruteForce(trio, [big, lift]), 130);
});

void test('solvePerfect equals an independent brute force on small random cases', () => {
  let checked = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const { workers, jobs } = randomCase(seed, 3, 5 + (seed % 2));
    assert.equal(solvePerfect(workers, jobs), bruteForce(workers, jobs), `3w seed ${seed}`);
    checked++;
  }
  for (let seed = 500; seed < 800; seed++) {
    const { workers, jobs } = randomCase(seed, 4, 6 + (seed % 2));
    assert.equal(solvePerfect(workers, jobs), bruteForce(workers, jobs), `4w seed ${seed}`);
    checked++;
  }
  for (let seed = 900; seed < 920; seed++) {
    const { workers, jobs } = randomCase(seed, 2, 8);
    assert.equal(solvePerfect(workers, jobs), bruteForce(workers, jobs), `2w seed ${seed}`);
    checked++;
  }
  // Bigger: four workers and 8 jobs, five workers (a real shift, teams of
  // up to all five) and 5-7 jobs. Five workers and 7 jobs costs the brute
  // force about 0.3 s a case, so fewer of those. Also check that big teams
  // matter: capping teams at 1, or at 3, often scores less.
  let teamsMatter = 0;
  let bigTeamsMatter = 0;
  const bigger = [
    [4, 8, 2000, 100],
    [5, 5, 6000, 300],
    [5, 6, 4000, 200],
    [5, 7, 3000, 40],
  ] as const;
  for (const [workerCount, jobCount, firstSeed, cases] of bigger) {
    for (let seed = firstSeed; seed < firstSeed + cases; seed++) {
      const { workers, jobs } = randomCase(seed, workerCount, jobCount);
      const perfect = solvePerfect(workers, jobs);
      assert.equal(perfect, bruteForce(workers, jobs), `${workerCount}w seed ${seed}`);
      if (bruteForce(workers, jobs, 1) < perfect) teamsMatter++;
      if (workerCount === 5 && bruteForce(workers, jobs, 3) < perfect) bigTeamsMatter++;
      checked++;
    }
  }
  assert.ok(teamsMatter >= 150, `teams mattered in only ${teamsMatter} cases`);
  assert.ok(bigTeamsMatter >= 10, `teams of 4-5 mattered in only ${bigTeamsMatter} cases`);
  console.log(
    `solvePerfect matched brute force on ${checked} random cases ` +
      `(teams beat solo in ${teamsMatter}, teams of 4-5 beat teams of 3 in ${bigTeamsMatter})`
  );
});

void test('solvePerfect merges identical workers exactly', () => {
  const clone = (id: string, status: WorkerStatus = 'normal'): ShiftWorker => ({
    ...staffed(CY, status),
    id,
    name: id,
  });
  const workers = [clone('c1'), clone('c2'), staffed(ADA), clone('c3', 'firedUp')];
  for (let seed = 1; seed <= 30; seed++) {
    const { jobs } = randomCase(seed + 3000, 4, 7);
    assert.equal(solvePerfect(workers, jobs), bruteForce(workers, jobs), `seed ${seed}`);
  }
});

void test('solvePerfect >= greedy and <= total pay', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { workers, jobs } = randomCase(seed + 10_000, 5, 13);
    const perfect = solvePerfect(workers, jobs);
    const greedy = greedyScore(workers, jobs);
    assert.ok(perfect >= greedy, `seed ${seed}: ${perfect} < ${greedy}`);
    assert.ok(perfect <= totalPay(jobs), `seed ${seed}`);
  }
});

void test('solvePerfect is fast on dense worst cases', () => {
  let worst = 0;
  const time = (workers: ShiftWorker[], jobs: ShiftJob[]): void => {
    const start = performance.now();
    solvePerfect(workers, jobs);
    worst = Math.max(worst, performance.now() - start);
  };
  const solos = FIXTURE_POOL.filter((j) => j.teamMax === 1);
  const crews = FIXTURE_POOL.filter((j) => j.teamMax > 1);
  const allRounders = ['a', 'b', 'c', 'd', 'e'].map((id) =>
    staffed(worker(id, [3, 3, 3], 'food', 2), 'firedUp')
  );
  const five = ROSTER.slice(0, 5).map((def) => staffed(def, 'firedUp'));
  for (const count of [12, 14]) {
    const half = Math.ceil(count / 2);
    const mixed = [...solos.slice(0, half), ...crews.slice(0, count - half)];
    for (const patience of [2, 3]) {
      const dense = mixed.map((def, i) => timed(def, Math.min(6, Math.floor(i / 3)), patience));
      time(allRounders, dense);
      time(five, dense);
      const short = mixed.map((def, i) => timed({ ...def, duration: 1 }, i % 3, patience));
      time(five, short);
    }
    // Seven and eight workers (more than a shift has).
    const spread = mixed.map((def, i) => timed(def, Math.min(6, Math.floor(i / 2)), 2));
    time(ROSTER.slice(0, 8).map((def) => staffed(def)), spread);
  }
  console.log(`solvePerfect dense worst case: ${worst.toFixed(1)} ms`);
  assert.ok(worst < 500, `solver took ${worst} ms`);
});

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

void test('generation is deterministic', () => {
  const mods: DayModifiers = { burntOutId: 'gus', firedUpId: 'pip' };
  for (const offset of [0, 1, 17, 200]) {
    const day = dayAt(offset);
    assert.deepEqual(
      generatePuzzleFrom(day, NO_MODS, ROSTER, FIXTURE_POOL),
      generatePuzzleFrom(day, NO_MODS, ROSTER, FIXTURE_POOL)
    );
    assert.deepEqual(
      generatePuzzleFrom(day, mods, ROSTER, FIXTURE_POOL),
      generatePuzzleFrom(day, mods, ROSTER, FIXTURE_POOL)
    );
  }
});

void test('different days give different puzzles', () => {
  const seen = new Set<string>();
  for (let offset = 0; offset < 30; offset++) {
    const puzzle = generatePuzzleFrom(dayAt(offset), NO_MODS, ROSTER, FIXTURE_POOL);
    seen.add(
      JSON.stringify([
        puzzle.workers.map((w) => w.id),
        puzzle.jobs.map((j) => [j.id, j.arrives, j.patience]),
      ])
    );
  }
  assert.equal(seen.size, 30);
});

void test('generation does not mutate the roster or the job pool', () => {
  const rosterBefore = JSON.stringify(ROSTER);
  const poolBefore = JSON.stringify(FIXTURE_POOL);
  generatePuzzleFrom('2026-12-07', { burntOutId: 'bruno', firedUpId: 'tilly' }, ROSTER, FIXTURE_POOL);
  assert.equal(JSON.stringify(ROSTER), rosterBefore);
  assert.equal(JSON.stringify(FIXTURE_POOL), poolBefore);
});

void test('generation shape: counts, solo/team mix, arrivals, patience, durations', () => {
  const rosterOrder = ROSTER.map((w) => w.id);
  const poolIds = new Set(FIXTURE_POOL.map((j) => j.id));
  const jobCounts = new Set<number>();
  const patienceCounts = [0, 0, 0];
  const firstHourCounts = new Set<number>();
  const teamMaxCounts = [0, 0, 0, 0];
  for (let offset = 0; offset < 60; offset++) {
    const day = dayAt(offset);
    const puzzle = generatePuzzleFrom(day, NO_MODS, ROSTER, FIXTURE_POOL);
    assert.equal(puzzle.day, day);
    assert.equal(puzzle.shiftNumber, offset + 1);

    // Five distinct roster workers, in roster order.
    const ids = puzzle.workers.map((w) => w.id);
    assert.equal(ids.length, 5);
    assert.equal(new Set(ids).size, 5);
    assert.deepEqual(ids, rosterOrder.filter((id) => ids.includes(id)));
    assert.ok(puzzle.workers.every((w) => w.status === 'normal'));

    // 12-14 distinct jobs, ceil(n/2) solo.
    const n = puzzle.jobs.length;
    jobCounts.add(n);
    assert.ok(n >= MIN_JOBS_PER_SHIFT && n <= MAX_JOBS_PER_SHIFT, `${day}: ${n} jobs`);
    assert.equal(new Set(puzzle.jobs.map((j) => j.id)).size, n);
    const solo = puzzle.jobs.filter((j) => j.teamMax === 1).length;
    assert.equal(solo, Math.ceil(n / 2), day);
    for (const j of puzzle.jobs) teamMaxCounts[j.teamMax] = (teamMaxCounts[j.teamMax] ?? 0) + 1;

    // Arrivals: sorted, hours 0-6, <= 3 per hour, 2-3 at hour 0, none at 7.
    const perHour = new Array<number>(HOURS_PER_SHIFT).fill(0);
    let previous = 0;
    for (const j of puzzle.jobs) {
      assert.ok(poolIds.has(j.id));
      assert.ok(Number.isInteger(j.arrives) && j.arrives >= 0 && j.arrives <= 6);
      assert.ok(j.arrives >= previous, 'jobs sorted by arrival');
      previous = j.arrives;
      assert.ok(j.patience === 1 || j.patience === 2);
      assert.ok(j.duration >= 1 && j.duration <= 4);
      perHour[j.arrives] = (perHour[j.arrives] ?? 0) + 1;
      patienceCounts[j.patience] = (patienceCounts[j.patience] ?? 0) + 1;
    }
    const first = perHour[0] ?? 0;
    firstHourCounts.add(first);
    assert.ok(first === 2 || first === 3, `${day}: ${first} at 9am`);
    assert.equal(perHour[7], 0);
    assert.ok(perHour.every((count) => count <= MAX_ARRIVALS_PER_HOUR));

    assert.equal(puzzle.perfectScore, solvePerfect(puzzle.workers, puzzle.jobs));
  }
  // Every allowed variant shows up over 60 days.
  assert.deepEqual([...jobCounts].sort(), [12, 13, 14]);
  assert.deepEqual([...firstHourCounts].sort(), [2, 3]);
  assert.ok((patienceCounts[1] ?? 0) > 0);
  assert.ok((patienceCounts[2] ?? 0) > (patienceCounts[1] ?? 0));
  assert.ok((teamMaxCounts[2] ?? 0) > 0 && (teamMaxCounts[3] ?? 0) > 0);
});

void test('generation tops up from the other kind when the pool runs short', () => {
  const solos = FIXTURE_POOL.filter((j) => j.teamMax === 1);
  const crews = FIXTURE_POOL.filter((j) => j.teamMax > 1);
  const onlySolo = generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER, solos);
  assert.ok(onlySolo.jobs.every((j) => j.teamMax === 1));
  assert.ok(onlySolo.jobs.length >= MIN_JOBS_PER_SHIFT);
  const fewCrews = [...solos, ...crews.slice(0, 2)];
  for (let offset = 0; offset < 10; offset++) {
    const puzzle = generatePuzzleFrom(dayAt(offset), NO_MODS, ROSTER, fewCrews);
    assert.equal(puzzle.jobs.filter((j) => j.teamMax > 1).length, 2);
  }
  const fewSolos = [...solos.slice(0, 3), ...crews];
  const puzzle = generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER, fewSolos);
  assert.equal(puzzle.jobs.filter((j) => j.teamMax === 1).length, 3);
  assert.ok(puzzle.jobs.length >= MIN_JOBS_PER_SHIFT);
});

void test('modifier workers are always picked, with the right status', () => {
  const ids = ROSTER.map((w) => w.id);
  for (let offset = 0; offset < 30; offset++) {
    const burntOutId = must(ids[offset % ids.length]);
    const firedUpId = must(ids[(offset * 3 + 1) % ids.length]);
    if (burntOutId === firedUpId) continue;
    const puzzle = generatePuzzleFrom(dayAt(offset), { burntOutId, firedUpId }, ROSTER, FIXTURE_POOL);
    assert.equal(puzzle.workers.length, 5);
    for (const w of puzzle.workers) {
      const expected =
        w.id === burntOutId ? 'burntOut' : w.id === firedUpId ? 'firedUp' : 'normal';
      assert.equal(w.status, expected);
    }
    assert.ok(puzzle.workers.some((w) => w.id === burntOutId));
    assert.ok(puzzle.workers.some((w) => w.id === firedUpId));
    // Still in roster order.
    const order = puzzle.workers.map((w) => ids.indexOf(w.id));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
  }
  const unknown = generatePuzzleFrom(
    '2026-12-20',
    { burntOutId: 'ghost', firedUpId: 'phantom' },
    ROSTER,
    FIXTURE_POOL
  );
  assert.equal(unknown.workers.length, 5);
  assert.ok(unknown.workers.every((w) => w.status === 'normal'));
});

void test('quality gate holds (or the closest candidate is kept)', () => {
  let passed = 0;
  const days = 40;
  for (let offset = 0; offset < days; offset++) {
    const day = dayAt(offset);
    const report = generateReport(day, NO_MODS, ROSTER, FIXTURE_POOL);
    const { puzzle, stats } = report;
    assert.deepEqual(puzzle, generatePuzzleFrom(day, NO_MODS, ROSTER, FIXTURE_POOL));
    assert.deepEqual(stats, gateStats(puzzle.workers, puzzle.jobs, puzzle.perfectScore));
    if (report.passed) {
      passed++;
      assert.equal(stats.penalty, 0);
      assert.ok(puzzle.perfectScore >= MIN_PERFECT_SHARE * totalPay(puzzle.jobs), day);
      const greedy = greedyScore(puzzle.workers, puzzle.jobs);
      assert.ok(greedy >= MIN_GREEDY_SHARE * puzzle.perfectScore, day);
      assert.ok(greedy <= MAX_GREEDY_SHARE * puzzle.perfectScore, day);
      // It is the first passing salt.
      for (let salt = 0; salt < report.salt; salt++) {
        const c = generateCandidate(day, salt, NO_MODS, ROSTER, FIXTURE_POOL);
        assert.ok(qualityPenalty(c.workers, c.jobs, c.perfectScore) > 0, `${day} salt ${salt}`);
      }
      assert.deepEqual(puzzle, generateCandidate(day, report.salt, NO_MODS, ROSTER, FIXTURE_POOL));
    } else {
      assert.equal(report.tries, MAX_GENERATION_TRIES);
    }
  }
  console.log(`quality gate passed on ${passed}/${days} fixture days`);
  assert.ok(passed >= days * 0.9, `only ${passed}/${days} days passed the gate`);
});

void test('impossible gate: falls back to the closest of all tries', () => {
  // Nobody can do most of these well, so perfect is far below 70% of pay.
  const hardPool = FIXTURE_POOL.map((def, i) => ({
    ...def,
    needs: i % 3 === 0 ? def.needs : { muscle: 40, brains: 40 },
  }));
  const day = '2026-12-25';
  const report = generateReport(day, NO_MODS, ROSTER, hardPool);
  assert.equal(report.passed, false);
  assert.equal(report.tries, MAX_GENERATION_TRIES);
  assert.ok(report.stats.penalty > 0);
  let firstBest = -1;
  let min = Infinity;
  for (let salt = 0; salt < MAX_GENERATION_TRIES; salt++) {
    const c = generateCandidate(day, salt, NO_MODS, ROSTER, hardPool);
    const p = qualityPenalty(c.workers, c.jobs, c.perfectScore);
    if (p < min) {
      min = p;
      firstBest = salt;
    }
  }
  assert.equal(report.stats.penalty, min);
  assert.equal(report.salt, firstBest);
  assert.deepEqual(report.puzzle, generateCandidate(day, firstBest, NO_MODS, ROSTER, hardPool));
});

void test('qualityPenalty measures distance outside the allowed ranges', () => {
  assert.equal(MIN_PERFECT_SHARE, 0.7);
  assert.equal(MIN_GREEDY_SHARE, 0.45);
  assert.equal(MAX_GREEDY_SHARE, 0.8);
  // Greedy == perfect == total pay: only the 80% cap is broken, by 0.2.
  const one = [timed(job('one', ['food'], { muscle: 3 }, 1, 20), 0, 1)];
  assert.ok(Math.abs(qualityPenalty([staffed(ADA)], one, 20) - 0.2) < 1e-9);
  // Perfect 0: 0.7 below the pay share and 0.45 below the greedy share.
  assert.ok(Math.abs(qualityPenalty([staffed(ADA)], [X2], 0) - 1.15) < 1e-9);
  // The raw numbers behind the penalty.
  const stats = gateStats([staffed(ADA)], one, 20);
  assert.equal(stats.totalPay, 20);
  assert.equal(stats.greedyScore, 20);
  assert.equal(stats.perfectShare, 1);
  assert.equal(stats.greedyShare, 1);
});

void test('generation throws on a too-small roster or job pool', () => {
  assert.throws(
    () => generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER.slice(0, 4), FIXTURE_POOL),
    /workers/
  );
  assert.throws(
    () => generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER, FIXTURE_POOL.slice(0, 11)),
    /jobs/
  );
  assert.throws(() => generatePuzzleFrom('2026-12-07', NO_MODS, [], []));
});

void test('exact minimum roster and pool still generate', () => {
  const pool = FIXTURE_POOL.slice(0, 12);
  const puzzle = generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER.slice(0, 5), pool);
  assert.deepEqual(
    puzzle.workers.map((w) => w.id),
    ['bruno', 'kai', 'gus', 'nadia', 'pip']
  );
  assert.deepEqual(
    puzzle.jobs.map((j) => j.id).sort(),
    pool.map((j) => j.id).sort()
  );
});

void test('timing: whole-day generation, all tries included, is under 2 s', () => {
  let worst = 0;
  let total = 0;
  let maxTries = 0;
  const days = 60;
  const mods: DayModifiers = { burntOutId: 'nadia', firedUpId: 'winnie' };
  for (let offset = 0; offset < days; offset++) {
    const start = performance.now();
    const report = generateReport(dayAt(offset), offset % 2 === 0 ? NO_MODS : mods, ROSTER, FIXTURE_POOL);
    const ms = performance.now() - start;
    worst = Math.max(worst, ms);
    total += ms;
    maxTries = Math.max(maxTries, report.tries);
  }
  console.log(
    `generation over ${days} fixture days: avg ${(total / days).toFixed(1)} ms, ` +
      `max ${worst.toFixed(1)} ms, most tries ${maxTries}`
  );
  assert.ok(worst < 2000, `a day took ${worst} ms`);
});

void test('generatePuzzle uses the real content', () => {
  try {
    const puzzle = generatePuzzle('2026-12-07', NO_MODS);
    assert.equal(puzzle.shiftNumber, 1);
    assert.equal(puzzle.workers.length, 5);
    assert.ok(puzzle.jobs.length >= MIN_JOBS_PER_SHIFT && puzzle.jobs.length <= MAX_JOBS_PER_SHIFT);
    assert.deepEqual(puzzle, generatePuzzle('2026-12-07', NO_MODS));
    assert.equal(scoreShift(puzzle, []).score, 0);
  } catch (error) {
    // The content may still be empty or mid-rewrite.
    assert.ok(error instanceof Error);
    assert.match(error.message, /Need at least/);
  }
});

void test('a generated puzzle played through the public API stays legal', () => {
  const puzzle = generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER, FIXTURE_POOL);
  // Play the greedy plan through canAssign, one team at a time.
  const current: Assignment[] = [];
  for (const next of greedyPlan(puzzle.workers, puzzle.jobs)) {
    assert.ok(canAssign(puzzle, current, next), JSON.stringify(next));
    current.push(next);
  }
  const result = scoreShift(puzzle, current);
  assert.deepEqual(
    result.jobs.map((j) => j.jobId),
    puzzle.jobs.map((j) => j.id)
  );
  assert.equal(result.score, greedyScore(puzzle.workers, puzzle.jobs));
  assert.ok(result.score <= puzzle.perfectScore);
  let sum = 0;
  for (const j of result.jobs) sum += j.earned;
  assert.equal(result.score, sum);
});

// ---------------------------------------------------------------------------
// Community modifiers
// ---------------------------------------------------------------------------

void test('computeModifiers', () => {
  const ids = ['dee', 'ada', 'cy', 'bob', 'eli'];
  const none: DayModifiers = { burntOutId: null, firedUpId: null };
  assert.deepEqual(
    computeModifiers(ids, { ada: 5, bob: 9, cy: 2, dee: 7, eli: 4 }),
    { burntOutId: 'bob', firedUpId: 'cy' }
  );
  // Ties go to the alphabetically lowest id, whatever the input order.
  assert.deepEqual(
    computeModifiers(ids, { ada: 3, bob: 9, cy: 9, dee: 3, eli: 4 }),
    { burntOutId: 'bob', firedUpId: 'ada' }
  );
  assert.deepEqual(
    computeModifiers([...ids].reverse(), { ada: 3, bob: 9, cy: 9, dee: 3, eli: 4 }),
    { burntOutId: 'bob', firedUpId: 'ada' }
  );
  assert.deepEqual(computeModifiers(ids, { dee: 2, eli: 1 }), {
    burntOutId: 'dee',
    firedUpId: 'ada',
  });
  assert.deepEqual(computeModifiers(ids, { zed: 99, ada: 1 }), {
    burntOutId: 'ada',
    firedUpId: 'bob',
  });
  assert.deepEqual(computeModifiers(ids, { zed: 99 }), none);
  assert.deepEqual(computeModifiers(ids, {}), none);
  assert.deepEqual(computeModifiers(ids, { ada: 0, bob: 0 }), none);
  assert.deepEqual(computeModifiers(ids, { ada: 4, bob: 4, cy: 4, dee: 4, eli: 4 }), none);
  assert.deepEqual(computeModifiers([], { ada: 4 }), none);
});

// ---------------------------------------------------------------------------
// Share text
// ---------------------------------------------------------------------------

void test('buildShareText: one square per job, exact string', () => {
  const puzzle = rulePuzzle();
  const result = scoreShift(puzzle, [
    at('x3', ['cy', 'ada'], 7),
    at('x1', ['ada'], 0),
    at('x2', ['cy', 'bob'], 1),
  ]);
  assert.equal(
    buildShareText(puzzle, result),
    'Odd Jobs Daily #3 · 144/200 ★★☆\n9am 🟩\n10am 🟩\n11am ⬛\n4pm 🟨'
  );
});

void test('buildShareText: several jobs per hour, all squares, no names', () => {
  const workers = [staffed(ADA), staffed(BOB)];
  const jobs = [
    timed(job('s1', ['food'], { muscle: 3 }, 1, 20), 0, 1),
    timed(job('s2', ['food'], { muscle: 6 }, 1, 60, 2), 0, 1),
    timed(job('s3', ['food'], { muscle: 3 }, 1, 20), 3, 1),
    timed(job('s4', ['food'], { muscle: 9 }, 1, 90, 3), 3, 1),
    timed(job('s5', ['food'], { muscle: 3 }, 1, 20), 6, 1),
  ];
  const puzzle: Puzzle = { day: '2026-12-07', shiftNumber: 1, workers, jobs, perfectScore: 100 };
  const rated = (
    jobId: string,
    rating: 'great' | 'ok' | 'messy' | 'disaster' | 'missed'
  ): ShiftResult['jobs'][number] => ({
    jobId,
    workerIds: rating === 'missed' ? [] : ['ada', 'bob'],
    hour: rating === 'missed' ? null : 0,
    rating,
    earned: 0,
    line: '',
  });
  const result = (stars: 0 | 1 | 2 | 3): ShiftResult => ({
    score: 12,
    perfectScore: 100,
    stars,
    jobs: [
      rated('s1', 'great'),
      rated('s2', 'ok'),
      rated('s3', 'messy'),
      rated('s4', 'disaster'),
      rated('s5', 'missed'),
    ],
  });
  assert.equal(
    buildShareText(puzzle, result(0)),
    'Odd Jobs Daily #1 · 12/100 ☆☆☆\n9am 🟩🟨\n12pm 🟧🟥\n3pm ⬛'
  );
  assert.ok(buildShareText(puzzle, result(1)).startsWith('Odd Jobs Daily #1 · 12/100 ★☆☆\n'));
  assert.ok(buildShareText(puzzle, result(3)).startsWith('Odd Jobs Daily #1 · 12/100 ★★★\n'));
  const text = buildShareText(puzzle, result(2));
  for (const j of jobs) {
    assert.ok(!text.includes(j.title));
    assert.ok(!text.includes(j.id));
  }
  for (const w of workers) assert.ok(!text.includes(w.name));
});
