import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  HOURS_PER_SHIFT,
  LAUNCH_DAY,
  MAX_GENERATION_TRIES,
  buildShareText,
  canAssign,
  computeModifiers,
  dayString,
  earnedFor,
  effectiveSkill,
  generateCandidate,
  generatePuzzle,
  generatePuzzleFrom,
  greedyScore,
  hourLabel,
  previewRating,
  qualityPenalty,
  ratingFor,
  scoreShift,
  shiftNumberFor,
  shortfall,
  solvePerfect,
  starsFor,
  workerFreeAt,
} from './engine.ts';
import { mulberry32, randomInt, shuffled } from './rng.ts';
import type {
  Assignment,
  DayModifiers,
  JobDef,
  Puzzle,
  ShiftJob,
  ShiftResult,
  ShiftWorker,
  Skill,
  Tag,
  WorkerDef,
  WorkerStatus,
} from './types.ts';

// ---------------------------------------------------------------------------
// Fixtures (obey SPEC rules 2-5)
// ---------------------------------------------------------------------------

const worker = (
  id: string,
  skills: [number, number, number],
  tag: Tag,
  mod: 2 | -2
): WorkerDef => ({
  id,
  name: id.charAt(0).toUpperCase() + id.slice(1),
  role: `${id} role`,
  bio: `${id} bio`,
  skills: { muscle: skills[0], brains: skills[1], charm: skills[2] },
  quirk: { text: `${id} quirk`, tag, mod },
});

const job = (
  id: string,
  tags: Tag[],
  needs: Partial<Record<Skill, number>>,
  duration: 1 | 2 | 3,
  pay: number
): JobDef => ({
  id,
  title: `Job ${id}`,
  client: `Client ${id}`,
  blurb: `Blurb ${id}`,
  tags,
  needs,
  duration,
  pay,
  lines: {
    great: `{worker} aced ${id}. Go {worker}!`,
    ok: `{worker} managed ${id}.`,
    messy: `{worker} fumbled ${id}.`,
    disaster: `{worker} wrecked ${id}.`,
    missed: `{worker} came for ${id}.`,
  },
});

const ROSTER: WorkerDef[] = [
  worker('ada', [5, 2, 2], 'animals', 2),
  worker('bob', [2, 5, 2], 'tech', -2),
  worker('cy', [2, 2, 5], 'crowds', 2),
  worker('dee', [4, 4, 1], 'water', -2),
  worker('eli', [1, 4, 4], 'kids', 2),
  worker('fay', [4, 1, 4], 'heights', -2),
  worker('gus', [3, 3, 3], 'food', 2),
  worker('hal', [3, 4, 2], 'spooky', -2),
  worker('ivy', [2, 3, 4], 'tech', 2),
  worker('jo', [4, 3, 2], 'food', -2),
];

const POOL: JobDef[] = [
  job('j01', ['animals'], { muscle: 4 }, 1, 30),
  job('j02', ['water'], { muscle: 5 }, 2, 50),
  job('j03', ['heights'], { muscle: 3 }, 1, 20),
  job('j04', ['kids'], { charm: 4 }, 2, 40),
  job('j05', ['tech'], { brains: 5 }, 2, 50),
  job('j06', ['food'], { charm: 3 }, 1, 20),
  job('j07', ['spooky'], { brains: 4 }, 1, 30),
  job('j08', ['crowds'], { charm: 5 }, 3, 60),
  job('j09', ['animals', 'kids'], { muscle: 3, charm: 3 }, 2, 40),
  job('j10', ['water', 'tech'], { muscle: 2, brains: 4 }, 3, 60),
  job('j11', ['heights', 'spooky'], { muscle: 4, brains: 2 }, 2, 40),
  job('j12', ['food', 'crowds'], { brains: 3, charm: 3 }, 1, 30),
  job('j13', ['tech'], { brains: 3 }, 1, 20),
  job('j14', ['kids', 'food'], { charm: 4 }, 1, 30),
  job('j15', ['animals'], { brains: 4, charm: 2 }, 2, 40),
  job('j16', ['crowds'], { muscle: 6 }, 3, 60),
  job('j17', ['spooky'], { charm: 6 }, 2, 50),
  job('j18', ['water'], { brains: 6 }, 3, 60),
  job('j19', ['heights'], { muscle: 2, charm: 3 }, 1, 30),
  job('j20', ['tech', 'crowds'], { brains: 4, charm: 4 }, 3, 60),
  job('j21', ['food'], { muscle: 3 }, 1, 20),
  job('j22', ['kids'], { brains: 3 }, 2, 30),
  job('j23', ['animals', 'water'], { muscle: 4 }, 2, 40),
  job('j24', ['spooky', 'kids'], { charm: 3, brains: 2 }, 1, 30),
];

const NO_MODS: DayModifiers = { burntOutId: null, firedUpId: null };

const dayAt = (offset: number): string =>
  dayString(new Date(Date.UTC(2026, 11, 7 + offset)));

const staffed = (def: WorkerDef, status: WorkerStatus = 'normal'): ShiftWorker => ({
  ...def,
  status,
});

const timed = (def: JobDef, arrives: number, patience: number): ShiftJob => ({
  ...def,
  arrives,
  patience,
});

const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error('fixture missing');
  return value;
};

const ADA = must(ROSTER[0]);
const BOB = must(ROSTER[1]);

// Hand-made puzzle used for the rule tests.
//   x1 animals muscle 4, 2h, pay 30, window hours 0-1
//   x2 tech    brains 5, 1h, pay 50, window hour 1
//   x4 food    charm 3,  1h, pay 20, window hour 2
//   x3 kids    muscle 3 + charm 3, 3h, pay 25, window hours 7-9
const X1 = timed(job('x1', ['animals'], { muscle: 4 }, 2, 30), 0, 2);
const X2 = timed(job('x2', ['tech'], { brains: 5 }, 1, 50), 1, 1);
const X4 = timed(job('x4', ['food'], { charm: 3 }, 1, 20), 2, 1);
const X3 = timed(job('x3', ['kids'], { muscle: 3, charm: 3 }, 3, 25), 7, 3);

const rulePuzzle = (): Puzzle => {
  const workers = [staffed(ADA), staffed(BOB)];
  const jobs = [X1, X2, X4, X3];
  return {
    day: '2026-12-09',
    shiftNumber: shiftNumberFor('2026-12-09'),
    workers,
    jobs,
    perfectScore: solvePerfect(workers, jobs),
  };
};

const at = (jobId: string, workerId: string, hour: number): Assignment => ({
  jobId,
  workerId,
  hour,
});

// ---------------------------------------------------------------------------
// Independent brute force: decide job by job (not hour by hour).
// ---------------------------------------------------------------------------

const bruteForce = (workers: ShiftWorker[], jobs: ShiftJob[]): number => {
  const busy: boolean[][] = workers.map(() => []);
  const isFree = (w: number, from: number, to: number): boolean => {
    for (let h = from; h < to; h++) {
      if (busy[w]?.[h] === true) return false;
    }
    return true;
  };
  const mark = (w: number, from: number, to: number, value: boolean): void => {
    const row = busy[w];
    if (row === undefined) return;
    for (let h = from; h < to; h++) row[h] = value;
  };
  const go = (index: number): number => {
    const current = jobs[index];
    if (current === undefined) return 0;
    let best = go(index + 1);
    const last = Math.min(
      HOURS_PER_SHIFT - 1,
      current.arrives + current.patience - 1
    );
    workers.forEach((w, wi) => {
      const gain = earnedFor(current.pay, ratingFor(shortfall(w, current)));
      for (let hour = current.arrives; hour <= last; hour++) {
        const end = hour + current.duration;
        if (!isFree(wi, hour, end)) continue;
        mark(wi, hour, end, true);
        best = Math.max(best, gain + go(index + 1));
        mark(wi, hour, end, false);
      }
    });
    return best;
  };
  return go(0);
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
// Rule 8: skills, shortfall, rating, pay
// ---------------------------------------------------------------------------

void test('effectiveSkill = base + quirk (tag match) + status, unclamped', () => {
  // Quirk applies only when the job carries the tag.
  assert.equal(effectiveSkill(staffed(ADA), X1, 'muscle'), 7);
  assert.equal(effectiveSkill(staffed(ADA), X2, 'muscle'), 5);
  // Quirk applies to every skill, not just the needed one.
  assert.equal(effectiveSkill(staffed(ADA), X1, 'charm'), 4);
  assert.equal(effectiveSkill(staffed(BOB), X2, 'brains'), 3);
  // Status.
  assert.equal(effectiveSkill(staffed(ADA, 'burntOut'), X2, 'muscle'), 4);
  assert.equal(effectiveSkill(staffed(ADA, 'firedUp'), X2, 'muscle'), 6);
  assert.equal(effectiveSkill(staffed(ADA, 'firedUp'), X1, 'muscle'), 8);
  // May go below 1.
  assert.equal(effectiveSkill(staffed(BOB, 'burntOut'), X2, 'muscle'), -1);
});

void test('shortfall sums over needed skills only', () => {
  assert.equal(shortfall(staffed(ADA), X1), 0);
  assert.equal(shortfall(staffed(BOB), X1), 2);
  assert.equal(shortfall(staffed(ADA), X2), 3);
  assert.equal(shortfall(staffed(BOB), X2), 2);
  assert.equal(shortfall(staffed(BOB, 'firedUp'), X2), 1);
  assert.equal(shortfall(staffed(BOB, 'burntOut'), X2), 3);
  // Two needs: ada muscle 5 vs 3 (surplus does not offset), charm 2 vs 3.
  assert.equal(shortfall(staffed(ADA), X3), 1);
  assert.equal(shortfall(staffed(BOB), X3), 2);
  assert.equal(shortfall(staffed(BOB, 'burntOut'), X3), 4);
});

void test('ratingFor and earnedFor, including rounding', () => {
  assert.equal(ratingFor(0), 'great');
  assert.equal(ratingFor(-3), 'great');
  assert.equal(ratingFor(1), 'ok');
  assert.equal(ratingFor(2), 'messy');
  assert.equal(ratingFor(3), 'disaster');
  assert.equal(ratingFor(9), 'disaster');

  for (const pay of [20, 30, 40, 50, 60]) {
    assert.equal(earnedFor(pay, 'great'), pay);
    assert.equal(earnedFor(pay, 'ok'), (pay * 6) / 10);
    assert.equal(earnedFor(pay, 'messy'), (pay * 3) / 10);
    assert.equal(earnedFor(pay, 'disaster'), 0);
    assert.equal(earnedFor(pay, 'missed'), 0);
  }
  // Math.round on non-step pay.
  assert.equal(earnedFor(25, 'ok'), 15);
  assert.equal(earnedFor(25, 'messy'), 8);
  assert.equal(earnedFor(35, 'messy'), 11);
  assert.equal(earnedFor(24, 'messy'), 7);
});

void test('previewRating', () => {
  const puzzle = rulePuzzle();
  assert.equal(previewRating(puzzle, 'ada', 'x1'), 'great');
  assert.equal(previewRating(puzzle, 'ada', 'x3'), 'ok');
  assert.equal(previewRating(puzzle, 'bob', 'x2'), 'messy');
  assert.equal(previewRating(puzzle, 'ada', 'x2'), 'disaster');
  assert.throws(() => previewRating(puzzle, 'nobody', 'x1'));
  assert.throws(() => previewRating(puzzle, 'ada', 'nope'));
});

// ---------------------------------------------------------------------------
// Rules 6-7: windows and busy workers
// ---------------------------------------------------------------------------

void test('canAssign: window edges (rule 6)', () => {
  const puzzle = rulePuzzle();
  assert.equal(canAssign(puzzle, [], at('x1', 'ada', 0)), true);
  assert.equal(canAssign(puzzle, [], at('x1', 'ada', 1)), true);
  assert.equal(canAssign(puzzle, [], at('x1', 'ada', 2)), false);
  assert.equal(canAssign(puzzle, [], at('x1', 'ada', -1)), false);
  assert.equal(canAssign(puzzle, [], at('x2', 'bob', 0)), false);
  assert.equal(canAssign(puzzle, [], at('x2', 'bob', 1)), true);
  assert.equal(canAssign(puzzle, [], at('x2', 'bob', 2)), false);
  // A job may run past the end of the shift...
  assert.equal(canAssign(puzzle, [], at('x3', 'ada', 7)), true);
  // ...but can never be assigned after hour 7, even inside its window.
  assert.equal(canAssign(puzzle, [], at('x3', 'ada', 8)), false);
  assert.equal(canAssign(puzzle, [], at('x3', 'ada', 6)), false);
});

void test('canAssign: bad ids, duplicate job, non-integer hour', () => {
  const puzzle = rulePuzzle();
  assert.equal(canAssign(puzzle, [], at('nope', 'ada', 0)), false);
  assert.equal(canAssign(puzzle, [], at('x1', 'nobody', 0)), false);
  assert.equal(canAssign(puzzle, [], at('x1', 'ada', 0.5)), false);
  assert.equal(canAssign(puzzle, [], at('x1', 'ada', Number.NaN)), false);
  assert.equal(
    canAssign(puzzle, [at('x1', 'ada', 0)], at('x1', 'bob', 1)),
    false
  );
});

void test('canAssign: busy and free hours (rule 7)', () => {
  const puzzle = rulePuzzle();
  const adaOnX1 = [at('x1', 'ada', 0)];
  // Busy for hours 0-1.
  assert.equal(canAssign(puzzle, adaOnX1, at('x2', 'ada', 1)), false);
  // Free again exactly at hour 2.
  assert.equal(canAssign(puzzle, adaOnX1, at('x4', 'ada', 2)), true);
  // The other worker is unaffected.
  assert.equal(canAssign(puzzle, adaOnX1, at('x2', 'bob', 1)), true);
  // Overlap is checked both ways, whatever the order of `current`.
  assert.equal(
    canAssign(puzzle, [at('x2', 'ada', 1)], at('x1', 'ada', 0)),
    false
  );
  assert.equal(
    canAssign(puzzle, [at('x2', 'ada', 1)], at('x1', 'ada', 1)),
    false
  );
  assert.equal(
    canAssign(puzzle, [at('x4', 'ada', 2)], at('x1', 'ada', 1)),
    false
  );
  assert.equal(
    canAssign(puzzle, [at('x4', 'ada', 2)], at('x1', 'ada', 0)),
    true
  );
  // Started at hour 1, x1 keeps ada busy through hour 2.
  assert.equal(
    canAssign(puzzle, [at('x1', 'ada', 1)], at('x4', 'ada', 2)),
    false
  );
});

void test('workerFreeAt', () => {
  const puzzle = rulePuzzle();
  assert.equal(workerFreeAt(puzzle, [], 'ada'), 0);
  assert.equal(workerFreeAt(puzzle, [at('x1', 'ada', 1)], 'ada'), 3);
  assert.equal(workerFreeAt(puzzle, [at('x1', 'ada', 1)], 'bob'), 0);
  assert.equal(
    workerFreeAt(puzzle, [at('x3', 'ada', 7), at('x1', 'ada', 0)], 'ada'),
    10
  );
});

// ---------------------------------------------------------------------------
// scoreShift (rules 8-9)
// ---------------------------------------------------------------------------

void test('scoreShift: full result, any input order', () => {
  const puzzle = rulePuzzle();
  assert.equal(puzzle.perfectScore, 72);
  const assignments = [
    at('x3', 'ada', 7),
    at('x1', 'ada', 0),
    at('x2', 'bob', 1),
  ];
  const expected: ShiftResult = {
    score: 60,
    perfectScore: 72,
    stars: 2,
    jobs: [
      {
        jobId: 'x1',
        workerId: 'ada',
        hour: 0,
        rating: 'great',
        earned: 30,
        line: 'Ada aced x1. Go Ada!',
      },
      {
        jobId: 'x2',
        workerId: 'bob',
        hour: 1,
        rating: 'messy',
        earned: 15,
        line: 'Bob fumbled x2.',
      },
      {
        jobId: 'x4',
        workerId: null,
        hour: null,
        rating: 'missed',
        earned: 0,
        line: 'Nobody came for x4.',
      },
      {
        jobId: 'x3',
        workerId: 'ada',
        hour: 7,
        rating: 'ok',
        earned: 15,
        line: 'Ada managed x3.',
      },
    ],
  };
  assert.deepEqual(scoreShift(puzzle, assignments), expected);
  assert.deepEqual(scoreShift(puzzle, [...assignments].reverse()), expected);
  // Input is not mutated.
  assert.deepEqual(assignments[0], at('x3', 'ada', 7));
});

void test('scoreShift: empty shift, perfect shift, disaster', () => {
  const puzzle = rulePuzzle();
  const empty = scoreShift(puzzle, []);
  assert.equal(empty.score, 0);
  assert.equal(empty.stars, 0);
  assert.equal(empty.jobs.length, 4);
  assert.ok(empty.jobs.every((j) => j.rating === 'missed' && j.earned === 0));

  const perfect = scoreShift(puzzle, [
    at('x1', 'ada', 0),
    at('x2', 'bob', 1),
    at('x4', 'bob', 2),
    at('x3', 'ada', 7),
  ]);
  assert.equal(perfect.score, 72);
  assert.equal(perfect.stars, 3);

  const disaster = scoreShift(puzzle, [at('x2', 'ada', 1)]);
  assert.equal(disaster.jobs[1]?.rating, 'disaster');
  assert.equal(disaster.jobs[1]?.earned, 0);
  assert.equal(disaster.jobs[1]?.line, 'Ada wrecked x2.');
  assert.equal(disaster.score, 0);
});

void test('scoreShift throws on every kind of illegal input', () => {
  const puzzle = rulePuzzle();
  // Unknown ids.
  assert.throws(() => scoreShift(puzzle, [at('nope', 'ada', 0)]), Error);
  assert.throws(() => scoreShift(puzzle, [at('x1', 'nobody', 0)]), Error);
  // Duplicate job.
  assert.throws(
    () => scoreShift(puzzle, [at('x1', 'ada', 0), at('x1', 'bob', 1)]),
    Error
  );
  assert.throws(
    () => scoreShift(puzzle, [at('x1', 'ada', 0), at('x1', 'ada', 0)]),
    Error
  );
  // Outside the window.
  assert.throws(() => scoreShift(puzzle, [at('x1', 'ada', 2)]), Error);
  assert.throws(() => scoreShift(puzzle, [at('x2', 'bob', 0)]), Error);
  assert.throws(() => scoreShift(puzzle, [at('x3', 'ada', 8)]), Error);
  assert.throws(() => scoreShift(puzzle, [at('x1', 'ada', -1)]), Error);
  // Overlapping worker, in either input order.
  assert.throws(
    () => scoreShift(puzzle, [at('x1', 'ada', 0), at('x2', 'ada', 1)]),
    Error
  );
  assert.throws(
    () => scoreShift(puzzle, [at('x2', 'ada', 1), at('x1', 'ada', 0)]),
    Error
  );
  assert.throws(
    () => scoreShift(puzzle, [at('x4', 'ada', 2), at('x1', 'ada', 1)]),
    Error
  );
  // Non-integer hour.
  assert.throws(() => scoreShift(puzzle, [at('x1', 'ada', 0.5)]), Error);
  assert.throws(() => scoreShift(puzzle, [at('x1', 'ada', Number.NaN)]), Error);
  assert.throws(
    () => scoreShift(puzzle, [at('x1', 'ada', Number.POSITIVE_INFINITY)]),
    Error
  );
});

void test('stars thresholds (rule 9)', () => {
  assert.equal(starsFor(100, 100), 3);
  assert.equal(starsFor(90, 100), 3);
  assert.equal(starsFor(89, 100), 2);
  assert.equal(starsFor(70, 100), 2);
  assert.equal(starsFor(69, 100), 1);
  assert.equal(starsFor(40, 100), 1);
  assert.equal(starsFor(39, 100), 0);
  assert.equal(starsFor(0, 100), 0);
  assert.equal(starsFor(0, 0), 0);
  // Exact boundaries on awkward totals.
  assert.equal(starsFor(189, 210), 3);
  assert.equal(starsFor(188, 210), 2);
  assert.equal(starsFor(147, 210), 2);
  assert.equal(starsFor(146, 210), 1);
  assert.equal(starsFor(84, 210), 1);
  assert.equal(starsFor(83, 210), 0);

  const base = rulePuzzle();
  const zero: Puzzle = { ...base, perfectScore: 0 };
  assert.equal(scoreShift(zero, []).stars, 0);
});

// ---------------------------------------------------------------------------
// Solver
// ---------------------------------------------------------------------------

const randomCase = (
  seed: number,
  workerCount: number,
  jobCount: number
): { workers: ShiftWorker[]; jobs: ShiftJob[] } => {
  const rng = mulberry32(seed);
  const statuses: WorkerStatus[] = ['normal', 'normal', 'burntOut', 'firedUp'];
  const workers = shuffled(rng, ROSTER)
    .slice(0, workerCount)
    .map((def) =>
      staffed(def, statuses[randomInt(rng, statuses.length)] ?? 'normal')
    );
  const jobs = shuffled(rng, POOL)
    .slice(0, jobCount)
    .map((def) => timed(def, randomInt(rng, 8), 1 + randomInt(rng, 3)))
    .sort((a, b) => a.arrives - b.arrives);
  return { workers, jobs };
};

void test('solvePerfect: simple cases', () => {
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
  // Taking the early long job would block a better later one.
  const long = timed(job('long', ['food'], { muscle: 3 }, 3, 30), 0, 1);
  const rich = timed(job('rich', ['food'], { muscle: 3 }, 1, 60), 1, 1);
  assert.equal(solvePerfect([staffed(ADA)], [long, rich]), 60);
  // A job arriving at hour 7 with duration 3 still pays in full.
  assert.equal(solvePerfect([staffed(ADA)], [X3]), 15);
  // A job arriving after the shift can never be done.
  const late = timed(job('late', ['food'], { muscle: 3 }, 1, 60), 8, 3);
  assert.equal(solvePerfect([staffed(ADA)], [late]), 0);
});

void test('solvePerfect equals an independent brute force on small cases', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const { workers, jobs } = randomCase(seed, 3, seed % 2 === 0 ? 5 : 6);
    assert.equal(
      solvePerfect(workers, jobs),
      bruteForce(workers, jobs),
      `seed ${seed}`
    );
  }
  for (let seed = 1000; seed < 1040; seed++) {
    const { workers, jobs } = randomCase(seed, 2, 7);
    assert.equal(
      solvePerfect(workers, jobs),
      bruteForce(workers, jobs),
      `seed ${seed}`
    );
  }
});

void test('solvePerfect >= greedy, and both are reachable scores', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { workers, jobs } = randomCase(seed, 5, 10);
    const perfect = solvePerfect(workers, jobs);
    const greedy = greedyScore(workers, jobs);
    let totalPay = 0;
    for (const j of jobs) totalPay += j.pay;
    assert.ok(perfect >= greedy, `seed ${seed}: ${perfect} < ${greedy}`);
    assert.ok(perfect <= totalPay, `seed ${seed}`);
    assert.ok(greedy >= 0, `seed ${seed}`);
  }
});

void test('greedyScore: takes the lowest shortfall, earliest worker on ties', () => {
  // Greedy sends ada to the long job at hour 0 and then cannot do `rich`.
  const long = timed(job('long', ['food'], { muscle: 3 }, 3, 30), 0, 1);
  const rich = timed(job('rich', ['food'], { muscle: 3 }, 1, 60), 1, 1);
  assert.equal(greedyScore([staffed(ADA)], [long, rich]), 30);
  // Assigns even when the result is a disaster.
  assert.equal(greedyScore([staffed(ADA)], [X2]), 0);
  // x1: ada (shortfall 0) beats bob (2). x2 at hour 1: only bob is free.
  assert.equal(greedyScore([staffed(BOB), staffed(ADA)], [X1, X2]), 45);
});

void test('solvePerfect is fast for 10 jobs / 5 workers (and 12 jobs)', () => {
  let worst = 0;
  const time = (workers: ShiftWorker[], jobs: ShiftJob[]): void => {
    const start = performance.now();
    solvePerfect(workers, jobs);
    worst = Math.max(worst, performance.now() - start);
  };
  for (let salt = 0; salt < 60; salt++) {
    const candidate = generateCandidate('2026-12-07', salt, NO_MODS, ROSTER, POOL);
    time(candidate.workers, candidate.jobs);
  }
  // Dense worst cases: everything patient, all-rounders who can do anything.
  const allRounders = ['a', 'b', 'c', 'd', 'e'].map((id) =>
    staffed(worker(id, [3, 3, 3], 'food', 2), 'firedUp')
  );
  for (const count of [10, 12]) {
    const dense = POOL.slice(0, count).map((def, i) =>
      timed(def, Math.min(6, Math.floor(i / 2)), 3)
    );
    time(allRounders, dense);
    // Same jobs with five different workers (no interchangeable ones).
    time(
      ROSTER.slice(0, 5).map((def) => staffed(def, 'firedUp')),
      dense
    );
    const veryDense = POOL.slice(0, count).map((def, i) =>
      timed({ ...def, duration: 1 }, i % 3, 3)
    );
    time(allRounders, veryDense);
  }
  console.log(`solvePerfect worst case: ${worst.toFixed(1)} ms`);
  assert.ok(worst < 300, `solver took ${worst} ms`);
});

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

void test('generation is deterministic', () => {
  const mods: DayModifiers = { burntOutId: 'cy', firedUpId: 'hal' };
  for (const offset of [0, 1, 17, 200]) {
    const day = dayAt(offset);
    assert.deepEqual(
      generatePuzzleFrom(day, NO_MODS, ROSTER, POOL),
      generatePuzzleFrom(day, NO_MODS, ROSTER, POOL)
    );
    assert.deepEqual(
      generatePuzzleFrom(day, mods, ROSTER, POOL),
      generatePuzzleFrom(day, mods, ROSTER, POOL)
    );
  }
});

void test('different days give different puzzles', () => {
  const seen = new Set<string>();
  for (let offset = 0; offset < 30; offset++) {
    const puzzle = generatePuzzleFrom(dayAt(offset), NO_MODS, ROSTER, POOL);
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
  const poolBefore = JSON.stringify(POOL);
  generatePuzzleFrom('2026-12-07', { burntOutId: 'ada', firedUpId: 'jo' }, ROSTER, POOL);
  assert.equal(JSON.stringify(ROSTER), rosterBefore);
  assert.equal(JSON.stringify(POOL), poolBefore);
});

void test('structural generation rules hold for many days', () => {
  const rosterIds = new Set(ROSTER.map((w) => w.id));
  const poolIds = new Set(POOL.map((j) => j.id));
  const patienceCounts = [0, 0, 0, 0];
  for (let offset = 0; offset < 60; offset++) {
    const day = dayAt(offset);
    const puzzle = generatePuzzleFrom(day, NO_MODS, ROSTER, POOL);
    assert.equal(puzzle.day, day);
    assert.equal(puzzle.shiftNumber, offset + 1);

    assert.equal(puzzle.workers.length, 5);
    assert.equal(new Set(puzzle.workers.map((w) => w.id)).size, 5);
    for (const w of puzzle.workers) {
      assert.ok(rosterIds.has(w.id));
      assert.equal(w.status, 'normal');
    }

    assert.equal(puzzle.jobs.length, 10);
    assert.equal(new Set(puzzle.jobs.map((j) => j.id)).size, 10);
    const perHour = [0, 0, 0, 0, 0, 0, 0, 0];
    let previous = 0;
    for (const j of puzzle.jobs) {
      assert.ok(poolIds.has(j.id));
      assert.ok(Number.isInteger(j.arrives) && j.arrives >= 0 && j.arrives <= 6);
      assert.ok(j.arrives >= previous, 'jobs sorted by arrival');
      previous = j.arrives;
      assert.ok([1, 2, 3].includes(j.patience));
      perHour[j.arrives] = (perHour[j.arrives] ?? 0) + 1;
      patienceCounts[j.patience] = (patienceCounts[j.patience] ?? 0) + 1;
    }
    assert.equal(perHour[0], 2);
    assert.equal(perHour[7], 0);
    assert.ok(perHour.every((n) => n <= 2));

    assert.equal(puzzle.perfectScore, solvePerfect(puzzle.workers, puzzle.jobs));
  }
  // Patience 2 is the most common.
  assert.ok((patienceCounts[2] ?? 0) > (patienceCounts[1] ?? 0));
  assert.ok((patienceCounts[2] ?? 0) > (patienceCounts[3] ?? 0));
  assert.ok((patienceCounts[1] ?? 0) > 0);
  assert.ok((patienceCounts[3] ?? 0) > 0);
});

void test('modifier workers are always picked, with the right status', () => {
  const ids = ROSTER.map((w) => w.id);
  for (let offset = 0; offset < 40; offset++) {
    const burntOutId = must(ids[offset % ids.length]);
    const firedUpId = must(ids[(offset * 3 + 1) % ids.length]);
    if (burntOutId === firedUpId) continue;
    const puzzle = generatePuzzleFrom(
      dayAt(offset),
      { burntOutId, firedUpId },
      ROSTER,
      POOL
    );
    assert.equal(puzzle.workers.length, 5);
    for (const w of puzzle.workers) {
      const expected =
        w.id === burntOutId ? 'burntOut' : w.id === firedUpId ? 'firedUp' : 'normal';
      assert.equal(w.status, expected);
    }
    assert.ok(puzzle.workers.some((w) => w.id === burntOutId));
    assert.ok(puzzle.workers.some((w) => w.id === firedUpId));
  }

  // Only one modifier given.
  const onlyBurnt = generatePuzzleFrom(
    '2026-12-20',
    { burntOutId: 'jo', firedUpId: null },
    ROSTER,
    POOL
  );
  assert.deepEqual(
    onlyBurnt.workers.filter((w) => w.status !== 'normal').map((w) => [w.id, w.status]),
    [['jo', 'burntOut']]
  );

  // Ids that are not in the roster are ignored.
  const unknown = generatePuzzleFrom(
    '2026-12-20',
    { burntOutId: 'ghost', firedUpId: 'phantom' },
    ROSTER,
    POOL
  );
  assert.equal(unknown.workers.length, 5);
  assert.ok(unknown.workers.every((w) => w.status === 'normal'));
});

void test('quality gate holds (or the closest candidate is kept)', () => {
  let passed = 0;
  const days = 40;
  for (let offset = 0; offset < days; offset++) {
    const day = dayAt(offset);
    const puzzle = generatePuzzleFrom(day, NO_MODS, ROSTER, POOL);
    const penalty = qualityPenalty(puzzle.workers, puzzle.jobs, puzzle.perfectScore);
    if (penalty === 0) {
      passed++;
      let totalPay = 0;
      for (const j of puzzle.jobs) totalPay += j.pay;
      const greedy = greedyScore(puzzle.workers, puzzle.jobs);
      assert.ok(puzzle.perfectScore >= 0.75 * totalPay, day);
      assert.ok(greedy >= 0.5 * puzzle.perfectScore, day);
      assert.ok(greedy <= 0.92 * puzzle.perfectScore, day);
    } else {
      // Fallback: nothing among the 40 tries was closer.
      for (let salt = 0; salt < MAX_GENERATION_TRIES; salt++) {
        const c = generateCandidate(day, salt, NO_MODS, ROSTER, POOL);
        assert.ok(qualityPenalty(c.workers, c.jobs, c.perfectScore) >= penalty, day);
      }
    }
  }
  console.log(`quality gate passed on ${passed}/${days} fixture days`);
  assert.ok(passed >= days * 0.9, `only ${passed}/${days} days passed the gate`);
});

void test('quality gate returns the first passing salt', () => {
  const day = '2027-03-03';
  const puzzle = generatePuzzleFrom(day, NO_MODS, ROSTER, POOL);
  for (let salt = 0; salt < MAX_GENERATION_TRIES; salt++) {
    const c = generateCandidate(day, salt, NO_MODS, ROSTER, POOL);
    if (qualityPenalty(c.workers, c.jobs, c.perfectScore) === 0) {
      assert.deepEqual(puzzle, c);
      return;
    }
  }
  assert.fail('no passing salt for this day');
});

void test('impossible gate: falls back to the closest of 40 tries', () => {
  // Nobody can do these well, so perfect is far below 75% of total pay.
  const hardPool = POOL.map((def, i) => ({
    ...def,
    needs: i % 3 === 0 ? { muscle: 4 } : { muscle: 6, brains: 6 },
  }));
  const day = '2026-12-25';
  const puzzle = generatePuzzleFrom(day, NO_MODS, ROSTER, hardPool);
  assert.equal(puzzle.jobs.length, 10);
  assert.equal(puzzle.workers.length, 5);
  const penalty = qualityPenalty(puzzle.workers, puzzle.jobs, puzzle.perfectScore);
  assert.ok(penalty > 0);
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
  assert.equal(penalty, min);
  assert.deepEqual(
    puzzle,
    generateCandidate(day, firstBest, NO_MODS, ROSTER, hardPool)
  );
});

void test('qualityPenalty measures distance outside the allowed ranges', () => {
  // Greedy == perfect == total pay: only the 92% cap is broken, by 0.08.
  const easy = [staffed(ADA)];
  const one = [timed(job('one', ['food'], { muscle: 3 }, 1, 20), 0, 1)];
  assert.ok(Math.abs(qualityPenalty(easy, one, 20) - 0.08) < 1e-9);
  // Perfect 0: 0.75 below the pay share and 0.5 below the greedy share.
  assert.ok(Math.abs(qualityPenalty([staffed(ADA)], [X2], 0) - 1.25) < 1e-9);
});

void test('generation throws on a too-small roster or job pool', () => {
  assert.throws(
    () => generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER.slice(0, 4), POOL),
    /workers/
  );
  assert.throws(
    () => generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER, POOL.slice(0, 9)),
    /jobs/
  );
  assert.throws(() => generatePuzzleFrom('2026-12-07', NO_MODS, [], []));
});

void test('exact minimum roster and pool still generate', () => {
  const puzzle = generatePuzzleFrom(
    '2026-12-07',
    NO_MODS,
    ROSTER.slice(0, 5),
    POOL.slice(0, 10)
  );
  assert.deepEqual(
    puzzle.workers.map((w) => w.id),
    ['ada', 'bob', 'cy', 'dee', 'eli']
  );
  assert.deepEqual(
    puzzle.jobs.map((j) => j.id).sort(),
    POOL.slice(0, 10).map((j) => j.id)
  );
});

void test('generatePuzzle uses the real content (or throws while it is empty)', () => {
  try {
    const puzzle = generatePuzzle('2026-12-07', NO_MODS);
    assert.equal(puzzle.shiftNumber, 1);
    assert.equal(puzzle.workers.length, 5);
    assert.equal(puzzle.jobs.length, 10);
    assert.deepEqual(puzzle, generatePuzzle('2026-12-07', NO_MODS));
    // A generated puzzle scores cleanly with no assignments.
    assert.equal(scoreShift(puzzle, []).score, 0);
  } catch (error) {
    assert.ok(error instanceof Error);
    assert.match(error.message, /Need at least/);
  }
});

void test('a generated puzzle can be played to its perfect score bound', () => {
  const puzzle = generatePuzzleFrom('2026-12-07', NO_MODS, ROSTER, POOL);
  // Play greedily through the public API and check the engine agrees.
  const current: Assignment[] = [];
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    for (const j of puzzle.jobs) {
      for (const w of puzzle.workers) {
        const next = at(j.id, w.id, hour);
        if (canAssign(puzzle, current, next)) {
          current.push(next);
          break;
        }
      }
    }
  }
  const result = scoreShift(puzzle, current);
  assert.equal(result.jobs.length, puzzle.jobs.length);
  assert.deepEqual(
    result.jobs.map((j) => j.jobId),
    puzzle.jobs.map((j) => j.id)
  );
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
  // Missing workers count as 0.
  assert.deepEqual(computeModifiers(ids, { dee: 2, eli: 1 }), {
    burntOutId: 'dee',
    firedUpId: 'ada',
  });
  // Ids outside yesterday's five are ignored.
  assert.deepEqual(computeModifiers(ids, { zed: 99, ada: 1 }), {
    burntOutId: 'ada',
    firedUpId: 'bob',
  });
  assert.deepEqual(computeModifiers(ids, { zed: 99 }), none);
  // No submissions, or everyone equal.
  assert.deepEqual(computeModifiers(ids, {}), none);
  assert.deepEqual(computeModifiers(ids, { ada: 0, bob: 0 }), none);
  assert.deepEqual(
    computeModifiers(ids, { ada: 4, bob: 4, cy: 4, dee: 4, eli: 4 }),
    none
  );
  assert.deepEqual(computeModifiers([], { ada: 4 }), none);
});

// ---------------------------------------------------------------------------
// Share text
// ---------------------------------------------------------------------------

void test('buildShareText: exact string', () => {
  const puzzle = rulePuzzle();
  const result = scoreShift(puzzle, [
    at('x3', 'ada', 7),
    at('x1', 'ada', 0),
    at('x2', 'bob', 1),
  ]);
  assert.equal(
    buildShareText(puzzle, result),
    'Odd Jobs Daily #3 · 60/72 ★★☆\n9am 🟩\n10am 🟧\n11am ⬛\n4pm 🟨'
  );
});

void test('buildShareText: several jobs per hour, all squares, star rows', () => {
  const workers = [staffed(ADA), staffed(BOB)];
  const jobs = [
    timed(job('s1', ['food'], { muscle: 3 }, 1, 20), 0, 1),
    timed(job('s2', ['food'], { muscle: 3 }, 1, 20), 0, 1),
    timed(job('s3', ['food'], { muscle: 3 }, 1, 20), 3, 1),
    timed(job('s4', ['food'], { muscle: 3 }, 1, 20), 3, 1),
    timed(job('s5', ['food'], { muscle: 3 }, 1, 20), 6, 1),
  ];
  const puzzle: Puzzle = {
    day: '2026-12-07',
    shiftNumber: 1,
    workers,
    jobs,
    perfectScore: 100,
  };
  const rated = (
    jobId: string,
    rating: 'great' | 'ok' | 'messy' | 'disaster' | 'missed'
  ): ShiftResult['jobs'][number] => ({
    jobId,
    workerId: rating === 'missed' ? null : 'ada',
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
  // Spoiler-free: no job titles or ids.
  const text = buildShareText(puzzle, result(2));
  for (const j of jobs) {
    assert.ok(!text.includes(j.title));
    assert.ok(!text.includes(j.id));
  }
});
