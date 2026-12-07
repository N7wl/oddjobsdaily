// v9: the daily wildcard. Dealing from the date, the shift's workers, the
// legality and scoring of the two scoring moves, the exact solver with the
// moves (against an independent brute force), the gate, timing and sharing.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ANNOUNCE_LINES, JOBS, MOG_LINES, WILDCARDS, WORKERS } from './content/index.ts';
import {
  DEAL_EPOCH,
  HOURS_PER_SHIFT,
  MAX_GREEDY_SHARE,
  MIN_GREEDY_SHARE,
  MIN_PERFECT_SHARE,
  buildShareText,
  canAssign,
  computeModifiers,
  dealWildcard,
  earnedFor,
  generatePuzzle,
  generatePuzzleFrom,
  generateReport,
  greedyScore,
  moveShareLine,
  ratingFor,
  regularIds,
  scoreShift,
  solvePerfect,
  wildcardOf,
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
  JobDef,
  Puzzle,
  ScoringMove,
  ShiftJob,
  ShiftWorker,
  Skill,
  WildcardDef,
  WorkerStatus,
} from './types.ts';

const DAY_MS = 86_400_000;
const dayFrom = (start: string, offset: number): string =>
  new Date(Date.parse(`${start}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);

const wildcard = (id: string): WildcardDef => must(WILDCARDS.find((w) => w.id === id));
const asWorker = (def: WildcardDef): ShiftWorker => ({ ...def, status: 'normal' });

/** The first day on or after `from` whose wildcard is `id`. */
const dayWith = (id: string, from = '2026-12-07'): string => {
  for (let i = 0; i < 30; i++) {
    const day = dayFrom(from, i);
    if (dealWildcard(day, WILDCARDS)?.id === id) return day;
  }
  throw new Error(`no day with ${id}`);
};

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

void test('the three wildcards: ids, skills 1-5 totalling 8 or 9, quirk +-2, a move each', () => {
  assert.deepEqual(
    WILDCARDS.map((w) => w.id),
    ['mogger', 'opentowork', 'larper']
  );
  assert.deepEqual(
    WILDCARDS.map((w) => w.move),
    ['mog', 'requirements', 'announce']
  );
  for (const w of WILDCARDS) {
    const values = SKILL_LIST.map((s) => w.skills[s]);
    for (const v of values) assert.ok(Number.isInteger(v) && v >= 1 && v <= 5, `${w.id} ${v}`);
    const total = values.reduce((a, b) => a + b, 0);
    assert.ok(total === 8 || total === 9, `${w.id} total ${total}`);
    assert.ok(w.quirk.mod === 2 || w.quirk.mod === -2);
    assert.ok(!WORKERS.some((r) => r.id === w.id), `${w.id} is not a regular`);
  }
  assert.equal(MOG_LINES.length, 3);
});

void test('no on-screen wildcard text says "temp"', () => {
  for (const w of WILDCARDS) {
    for (const text of [w.name, w.role, w.bio, w.quirk.text]) {
      assert.ok(!/\btemps?\b/i.test(text), `${w.id}: ${text}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Dealing from the date
// ---------------------------------------------------------------------------

void test('the wildcard comes from the date: never the same two days running, all equally often', () => {
  const days = 360;
  const ids = Array.from({ length: days }, (_, i) => dealWildcard(dayFrom(DEAL_EPOCH, i), WILDCARDS)?.id ?? 'none');
  for (let i = 1; i < days; i++) {
    assert.notEqual(ids[i], ids[i - 1], `${dayFrom(DEAL_EPOCH, i)} repeats ${ids[i]}`);
  }
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  assert.equal(counts.size, 3);
  // Each card is dealt once per pass through the deck, so after any number
  // of days no wildcard is more than one pass ahead of another.
  for (let n = 1; n <= days; n++) {
    const seen = new Map<string, number>();
    for (const id of ids.slice(0, n)) seen.set(id, (seen.get(id) ?? 0) + 1);
    const values = WILDCARDS.map((w) => seen.get(w.id) ?? 0);
    assert.ok(Math.max(...values) - Math.min(...values) <= 2, `day ${n}: ${values.join(',')}`);
  }
  assert.deepEqual(
    [...counts.values()],
    [days / 3, days / 3, days / 3],
    'every wildcard 120 times in 360 days'
  );
});

void test('the wildcard depends on the date only (not on modifiers, roster or pool order)', () => {
  for (let i = 0; i < 20; i++) {
    const day = dayAt(i);
    const a = wildcardOf(generatePuzzleFrom(day, NO_MODS, WORKERS, JOBS, WILDCARDS).workers);
    const b = wildcardOf(
      generatePuzzleFrom(day, { burntOutId: 'pip', firedUpId: 'gus' }, WORKERS, [...JOBS].reverse(), [...WILDCARDS].reverse())
    .workers);
    assert.equal(a?.id, dealWildcard(day, WILDCARDS)?.id);
    assert.equal(b?.id, a?.id, day);
  }
  assert.equal(dealWildcard('2026-12-09', []), null);
});

// ---------------------------------------------------------------------------
// The shift's workers
// ---------------------------------------------------------------------------

void test('a shift is four regulars then the wildcard, whose status is always normal', () => {
  for (let i = 0; i < 30; i++) {
    const day = dayAt(i);
    const mods = i % 2 === 0 ? NO_MODS : { burntOutId: 'nadia', firedUpId: 'winnie' };
    const puzzle = generatePuzzle(day, mods);
    assert.equal(puzzle.workers.length, 5);
    const last = must(puzzle.workers[4]);
    assert.equal(last.id, dealWildcard(day, WILDCARDS)?.id);
    assert.equal(last.status, 'normal');
    assert.ok(last.move !== undefined);
    const regulars = puzzle.workers.slice(0, 4);
    for (const w of regulars) {
      assert.equal(w.move, undefined);
      assert.ok(WORKERS.some((r) => r.id === w.id));
    }
    if (mods.burntOutId !== null) {
      assert.equal(regulars.find((w) => w.id === 'nadia')?.status, 'burntOut');
      assert.equal(regulars.find((w) => w.id === 'winnie')?.status, 'firedUp');
    }
    assert.deepEqual(regularIds(puzzle.workers), regulars.map((w) => w.id));
  }
});

void test('without wildcards the old five-regular shift is unchanged', () => {
  const day = '2026-12-12';
  const plain = generatePuzzleFrom(day, NO_MODS, ROSTER, FIXTURE_POOL);
  assert.equal(plain.workers.length, 5);
  assert.equal(wildcardOf(plain.workers), undefined);
  assert.deepEqual(generatePuzzleFrom(day, NO_MODS, ROSTER, FIXTURE_POOL, []), plain);
});

void test('tomorrow ignores the wildcard: modifiers come from the regulars only', () => {
  const puzzle = generatePuzzle(dayWith('mogger'), NO_MODS);
  const ids = regularIds(puzzle.workers);
  assert.ok(!ids.includes('mogger'));
  // Mogger worked the most jobs, but only the regulars count.
  const use: Record<string, number> = { mogger: 99 };
  ids.forEach((id, i) => {
    use[id] = 10 + i;
  });
  const mods = computeModifiers(ids, use);
  assert.equal(mods.burntOutId, ids[3]);
  assert.equal(mods.firedUpId, ids[0]);
  // Even if a stray modifier named a wildcard, its status stays normal.
  const forced = generatePuzzle(dayWith('mogger'), { burntOutId: 'mogger', firedUpId: null });
  assert.equal(wildcardOf(forced.workers)?.status, 'normal');
});

// ---------------------------------------------------------------------------
// Legality and scoring of the moves
// ---------------------------------------------------------------------------

//   ada m5 b2 c2, bob m2 b5 c2
const ADA = staffed(worker('ada', [5, 2, 2], 'animals', 2));
const BOB = staffed(worker('bob', [2, 5, 2], 'food', -2));
const MOGGER = asWorker(wildcard('mogger'));
const LARPER = asWorker(wildcard('larper'));
const OTW = asWorker(wildcard('opentowork'));
// heavy needs muscle 9 (nobody alone gets near it), talk needs charm 5.
const HEAVY = timed(job('heavy', ['water'], { muscle: 9 }, 2, 90, 2), 0, 2);
const TALK = timed(job('talk', ['food'], { charm: 5 }, 1, 40, 1), 1, 2);
const LATE = timed(job('late', ['food'], { brains: 4 }, 1, 30, 1), 3, 1);

const puzzleWith = (wild: ShiftWorker, jobs: ShiftJob[] = [HEAVY, TALK, LATE]): Puzzle => {
  const workers = [ADA, BOB, wild];
  return { day: '2026-12-09', shiftNumber: 3, workers, jobs, perfectScore: solvePerfect(workers, jobs) };
};

const at = (jobId: string, workerIds: string[], hour: number, move?: ScoringMove): Assignment =>
  move === undefined ? { jobId, workerIds, hour } : { jobId, workerIds, hour, move };

void test('Mog: Mogger alone, rated great and paid in full whatever the job needs', () => {
  const puzzle = puzzleWith(MOGGER);
  const result = scoreShift(puzzle, [at('heavy', ['mogger'], 0, 'mog')]);
  const heavy = must(result.jobs.find((j) => j.jobId === 'heavy'));
  assert.equal(heavy.rating, 'great');
  assert.equal(heavy.earned, 90);
  assert.equal(heavy.move, 'mog');
  assert.ok(MOG_LINES.map((l) => l.split('{job}').join('Job heavy')).includes(heavy.line), heavy.line);
  // Without the move the same lone Mogger is a disaster.
  const plain = must(scoreShift(puzzle, [at('heavy', ['mogger'], 0)]).jobs.find((j) => j.jobId === 'heavy'));
  assert.equal(plain.rating, 'disaster');
  assert.equal(plain.move, undefined);
  // Mogger is away for the job's normal duration (2 hours).
  assert.equal(canAssign(puzzle, [at('heavy', ['mogger'], 0, 'mog')], at('talk', ['mogger'], 1)), false);
  assert.equal(canAssign(puzzle, [at('heavy', ['mogger'], 0, 'mog')], at('talk', ['mogger'], 2)), true);
});

void test('Mog lines are picked from the job id, each line used', () => {
  const used = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const def = timed(job(`j${i}`, ['food'], { muscle: 3 }, 1, 20), 0, 1);
    const puzzle = puzzleWith(MOGGER, [def]);
    const line = must(scoreShift(puzzle, [at(def.id, ['mogger'], 0, 'mog')]).jobs[0]).line;
    assert.equal(line, must(scoreShift(puzzle, [at(def.id, ['mogger'], 0, 'mog')]).jobs[0]).line);
    used.add(line.split(def.title).join('{job}'));
  }
  assert.deepEqual([...used].sort(), [...MOG_LINES].sort());
});

void test('Announce: rated as normal, double pay when great, nothing otherwise', () => {
  const puzzle = puzzleWith(LARPER);
  // Larper charm 5 on a food job (quirk is tech): great on talk.
  const great = must(
    scoreShift(puzzle, [at('talk', ['larper'], 1, 'announce')]).jobs.find((j) => j.jobId === 'talk')
  );
  assert.equal(great.rating, 'great');
  assert.equal(great.earned, 80);
  assert.equal(great.move, 'announce');
  assert.equal(great.line, ANNOUNCE_LINES.great.split('{job}').join('Job talk'));
  // ada + larper on heavy: muscle 5 + 2 = 7 of 9, messy, so nothing.
  const flop = must(
    scoreShift(puzzle, [at('heavy', ['ada', 'larper'], 0, 'announce')]).jobs.find((j) => j.jobId === 'heavy')
  );
  assert.equal(flop.rating, 'messy');
  assert.equal(flop.earned, 0);
  assert.equal(flop.line, ANNOUNCE_LINES.flop.split('{job}').join('Job heavy'));
  // Larper need not lead.
  assert.equal(canAssign(puzzle, [], at('heavy', ['ada', 'bob', 'larper'], 0, 'announce')), true);
});

void test('the server rejects every illegal move', () => {
  const mog = puzzleWith(MOGGER);
  const announce = puzzleWith(LARPER);
  const reads = puzzleWith(OTW);
  const illegal: [Puzzle, Assignment[], RegExp][] = [
    // Not today's wildcard's move.
    [announce, [at('heavy', ['larper'], 0, 'mog')], /does not belong/],
    [mog, [at('heavy', ['mogger'], 0, 'announce')], /does not belong/],
    [reads, [at('heavy', ['opentowork'], 0, 'mog')], /does not belong/],
    [puzzleWith(staffed(worker('cy', [2, 2, 5], 'kids', 2))), [at('heavy', ['cy'], 0, 'announce')], /does not belong/],
    // Mog with anyone else, or without Mogger.
    [mog, [at('heavy', ['mogger', 'ada'], 0, 'mog')], /alone/],
    [mog, [at('heavy', ['ada', 'mogger'], 0, 'mog')], /alone/],
    [mog, [at('heavy', ['ada'], 0, 'mog')], /alone/],
    // An announcement without Larper.
    [announce, [at('heavy', ['ada', 'bob'], 0, 'announce')], /needs Larper/],
    // A second use.
    [mog, [at('heavy', ['mogger'], 0, 'mog'), at('late', ['mogger'], 3, 'mog')], /already used/],
    [announce, [at('heavy', ['larper', 'ada'], 0, 'announce'), at('late', ['larper'], 3, 'announce')], /already used/],
  ];
  for (const [puzzle, list, message] of illegal) {
    assert.throws(() => scoreShift(puzzle, list), message, JSON.stringify(list));
  }
  // Not a scoring move at all, from a hand-made request.
  const raw: unknown[] = [
    { jobId: 'heavy', workerIds: ['opentowork'], hour: 0, move: 'requirements' },
    { jobId: 'heavy', workerIds: ['mogger'], hour: 0, move: null },
    { jobId: 'heavy', workerIds: ['mogger'], hour: 0, move: 'MOG' },
  ];
  for (const bad of raw) {
    const list: Assignment[] = JSON.parse(JSON.stringify([bad]));
    assert.throws(() => scoreShift(bad === raw[0] ? reads : mog, list), /Unknown move/);
  }
});

void test('assignments with no move score exactly as before, wildcard or not', () => {
  const puzzle = puzzleWith(LARPER);
  const list = [at('heavy', ['ada', 'bob', 'larper'], 0), at('talk', ['larper'], 2), at('late', ['bob'], 3)];
  const result = scoreShift(puzzle, list);
  for (const jr of result.jobs) {
    assert.equal(jr.move, undefined);
    assert.equal(Object.hasOwn(jr, 'move'), false, 'no move key on an ordinary result');
  }
  const heavy = must(result.jobs.find((j) => j.jobId === 'heavy'));
  // ada 5 + bob 2 + larper 2 = 9 muscle: great, full pay, the job's own line.
  assert.equal(heavy.rating, 'great');
  assert.equal(heavy.earned, 90);
  assert.equal(heavy.line, HEAVY.lines.great.split('{worker}').join('Ada').split('{team}').join('Ada, Bob and Larper'));
});

// ---------------------------------------------------------------------------
// The exact solver with moves, against an independent brute force
// ---------------------------------------------------------------------------

const teamPay = (team: readonly ShiftWorker[], def: JobDef): { rating: ReturnType<typeof ratingFor>; pay: number } => {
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
  const rating = ratingFor(missing);
  return { rating, pay: earnedFor(def.pay, rating) };
};

/**
 * Job by job, every team at every legal hour, every way to use the move
 * (on any one job, or never). Pays as scoreShift would. Prunes only with
 * "pay so far + the most every job left could pay, the move counted on all".
 */
const bruteWithMoves = (workers: ShiftWorker[], jobs: ShiftJob[]): number => {
  const wildIndex = workers.findIndex((w) => w.move === 'mog' || w.move === 'announce');
  const move = workers[wildIndex]?.move;
  const indexes = workers.map((_, w) => w);
  const options = jobs.map((def) => {
    const list: { team: number[]; gain: number; move: boolean }[] = [];
    for (let size = 1; size <= workers.length; size++) {
      for (const team of combos(indexes, size)) {
        const members = team.map((w) => must(workers[w]));
        const { rating, pay } = teamPay(members, def);
        if (pay > 0) list.push({ team, gain: pay, move: false });
        if (move === 'mog' && size === 1 && team[0] === wildIndex) {
          list.push({ team, gain: def.pay, move: true });
        }
        if (move === 'announce' && team.includes(wildIndex)) {
          list.push({ team, gain: rating === 'great' ? def.pay * 2 : 0, move: true });
        }
      }
    }
    return list.sort((a, b) => b.gain - a.gain);
  });
  const most = options.map((list) => list[0]?.gain ?? 0);
  const suffix: number[] = new Array<number>(jobs.length + 1).fill(0);
  for (let i = jobs.length - 1; i >= 0; i--) suffix[i] = (suffix[i + 1] ?? 0) + (most[i] ?? 0);
  const busy = workers.map(() => 0);
  const span = (from: number, to: number): number => ((1 << to) - 1) & ~((1 << from) - 1);
  let best = 0;
  const go = (index: number, value: number, used: boolean): void => {
    if (value > best) best = value;
    const def = jobs[index];
    if (def === undefined) return;
    if (value + (suffix[index] ?? 0) <= best) return;
    const last = Math.min(HOURS_PER_SHIFT - 1, def.arrives + def.patience - 1);
    for (const option of options[index] ?? []) {
      if (option.move && used) continue;
      for (let hour = def.arrives; hour <= last; hour++) {
        const bits = span(hour, hour + def.duration);
        if (option.team.some((w) => ((busy[w] ?? 0) & bits) !== 0)) continue;
        for (const w of option.team) busy[w] = (busy[w] ?? 0) | bits;
        go(index + 1, value + option.gain, used || option.move);
        for (const w of option.team) busy[w] = (busy[w] ?? 0) & ~bits;
      }
    }
    go(index + 1, value, used);
  };
  go(0, 0, false);
  return best;
};

const STATUSES: WorkerStatus[] = ['normal', 'normal', 'burntOut', 'firedUp'];

const randomShift = (
  seed: number,
  regulars: number,
  jobCount: number,
  wild: WildcardDef | null
): { workers: ShiftWorker[]; jobs: ShiftJob[] } => {
  const rng: Rng = mulberry32(seed);
  const pickOne = <T>(items: readonly T[]): T => must(items[randomInt(rng, items.length)]);
  const workers: ShiftWorker[] = [];
  for (let w = 0; w < regulars; w++) {
    const def = worker(
      `w${w}`,
      [1 + randomInt(rng, 5), 1 + randomInt(rng, 5), 1 + randomInt(rng, 5)],
      pickOne(TAG_LIST),
      rng() < 0.5 ? 2 : -2
    );
    workers.push(staffed(def, pickOne(STATUSES)));
  }
  if (wild !== null) workers.push(asWorker(wild));
  const jobs: ShiftJob[] = [];
  for (let j = 0; j < jobCount; j++) {
    const teamMax = pickOne([1, 2, 3] as const);
    const [low, high] = teamMax === 1 ? [2, 6] : teamMax === 2 ? [4, 9] : [6, 13];
    const skills = shuffled(rng, SKILL_LIST);
    const needs: Partial<Record<Skill, number>> = {};
    needs[must(skills[0])] = low + randomInt(rng, high - low + 1);
    if (rng() < 0.4) needs[must(skills[1])] = low + randomInt(rng, high - low + 1);
    const def = job(
      `j${j}`,
      shuffled(rng, TAG_LIST).slice(0, 1 + randomInt(rng, 2)),
      needs,
      pickOne([1, 2, 3, 4] as const),
      10 * (2 + randomInt(rng, 11)),
      teamMax
    );
    jobs.push(timed(def, rng() < 0.05 ? 8 : randomInt(rng, 8), 1 + randomInt(rng, 3)));
  }
  jobs.sort((a, b) => a.arrives - b.arrives);
  return { workers, jobs };
};

void test('solvePerfect with each move equals a brute force on small shifts', () => {
  const plainOf = (workers: ShiftWorker[]): ShiftWorker[] =>
    workers.map(({ id, name, role, bio, skills, quirk, status }) => ({ id, name, role, bio, skills, quirk, status }));
  const cases: [number, number, number, number][] = [
    // regulars, jobs, first seed, cases
    [1, 5, 100, 150],
    [2, 5, 400, 150],
    [2, 6, 700, 100],
    [3, 5, 1000, 80],
    [3, 6, 1200, 40],
    [4, 5, 1400, 15],
  ];
  let checked = 0;
  const gained: Record<string, number> = { mogger: 0, larper: 0, opentowork: 0 };
  for (const id of ['mogger', 'larper', 'opentowork']) {
    for (const [regulars, jobCount, first, count] of cases) {
      for (let seed = first; seed < first + count; seed++) {
        const { workers, jobs } = randomShift(seed, regulars, jobCount, wildcard(id));
        const withMove = solvePerfect(workers, jobs);
        assert.equal(withMove, bruteWithMoves(workers, jobs), `${id} ${regulars}r seed ${seed}`);
        // Without the move: the same shift with the wildcard as a plain worker.
        const plain = solvePerfect(plainOf(workers), jobs);
        assert.equal(plain, bruteWithMoves(plainOf(workers), jobs), `${id} plain seed ${seed}`);
        assert.ok(withMove >= plain);
        if (withMove > plain) gained[id] = (gained[id] ?? 0) + 1;
        checked += 2;
      }
    }
  }
  // Read the requirements never changes the score; the other two often do.
  assert.equal(gained.opentowork, 0);
  assert.ok((gained.mogger ?? 0) > 100, `mog helped in ${gained.mogger} cases`);
  assert.ok((gained.larper ?? 0) > 50, `announce helped in ${gained.larper} cases`);
  console.log(
    `solvePerfect with moves matched brute force on ${checked} cases ` +
      `(mog raised the best in ${gained.mogger}, announce in ${gained.larper})`
  );
});

void test('solvePerfect: a job only the move can pay, the move at a later hour', () => {
  // impossible needs charm 20: nobody can pay it, but Mog can, at hour 3.
  const impossible = timed(job('impossible', ['food'], { charm: 20 }, 1, 120, 3), 2, 2);
  const early = timed(job('early', ['food'], { muscle: 3 }, 2, 40, 1), 0, 1);
  const workers = [ADA, MOGGER];
  assert.equal(solvePerfect(workers, [early, impossible]), 160);
  assert.equal(solvePerfect([ADA, staffed(worker('mogger', [3, 1, 5], 'crowds', 2))], [early, impossible]), 40);
  // Mog on other (100) loses to Ada and Mogger on other (ok, 60), then Mog
  // on the impossible job two hours later (120).
  const other = timed(job('other', ['food'], { muscle: 9 }, 1, 100, 2), 0, 1);
  assert.equal(solvePerfect(workers, [other, impossible]), 180);
  assert.equal(bruteWithMoves(workers, [other, impossible]), 180);
});

void test('on a Larper day the best score can beat the total pay; the gate ignores the move', () => {
  let beat = 0;
  for (let i = 0; i < 90; i++) {
    const day = dayFrom('2026-12-07', i);
    const report = generateReport(day, NO_MODS, WORKERS, JOBS, WILDCARDS);
    const { puzzle, stats } = report;
    const wild = must(wildcardOf(puzzle.workers));
    const plain = puzzle.workers.map(({ id, name, role, bio, skills, quirk, status }) => ({
      id,
      name,
      role,
      bio,
      skills,
      quirk,
      status,
    }));
    // The gate's perfect is the best score with no move.
    assert.equal(stats.perfectScore, solvePerfect(plain, puzzle.jobs), day);
    assert.equal(stats.greedyScore, greedyScore(plain, puzzle.jobs), day);
    assert.ok(puzzle.perfectScore >= stats.perfectScore, day);
    if (wild.move === 'requirements') assert.equal(puzzle.perfectScore, stats.perfectScore, day);
    if (puzzle.perfectScore > stats.totalPay) {
      assert.equal(wild.move, 'announce', `${day}: only an announcement can beat the pay`);
      beat++;
    }
    if (report.passed) {
      assert.ok(stats.perfectScore >= MIN_PERFECT_SHARE * stats.totalPay - 1e-9, day);
      assert.ok(stats.greedyShare >= MIN_GREEDY_SHARE - 1e-9 && stats.greedyShare <= MAX_GREEDY_SHARE + 1e-9, day);
    }
  }
  assert.ok(beat > 0, 'some Larper day scores more than its pay');
});

void test('timing: a real day with a wildcard generates in well under 50 ms', () => {
  let worst = 0;
  let total = 0;
  const days = 90;
  for (let i = 0; i < days; i++) {
    const start = performance.now();
    generateReport(dayFrom('2026-12-07', i), NO_MODS, WORKERS, JOBS, WILDCARDS);
    const ms = performance.now() - start;
    worst = Math.max(worst, ms);
    total += ms;
  }
  console.log(`wildcard generation over ${days} real days: avg ${(total / days).toFixed(1)} ms, max ${worst.toFixed(1)} ms`);
  assert.ok(total / days < 50, `average ${total / days} ms`);
});

// ---------------------------------------------------------------------------
// Sharing
// ---------------------------------------------------------------------------

void test('share text gets one line when a move was used, none otherwise', () => {
  const mog = puzzleWith(MOGGER);
  const mogged = scoreShift(mog, [at('heavy', ['mogger'], 0, 'mog')]);
  assert.equal(moveShareLine(mog, mogged), 'Mogger mogged Job heavy.');
  assert.equal(buildShareText(mog, mogged).split('\n').at(-1), 'Mogger mogged Job heavy.');
  const announce = puzzleWith(LARPER);
  assert.equal(
    moveShareLine(announce, scoreShift(announce, [at('talk', ['larper'], 1, 'announce')])),
    'Larper announced Job talk. It paid double.'
  );
  assert.equal(
    moveShareLine(announce, scoreShift(announce, [at('heavy', ['larper'], 0, 'announce')])),
    'Larper announced Job heavy too early.'
  );
  const none = scoreShift(mog, [at('heavy', ['mogger'], 0)]);
  assert.equal(moveShareLine(mog, none), null);
  assert.ok(!buildShareText(mog, none).includes('Job heavy'));
});
