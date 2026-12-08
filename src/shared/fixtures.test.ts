// Shared test fixtures for the v4 engine tests. It has no tests of its own;
// it is named *.test.ts so it is type-checked with the test config (Node
// types) and never shipped.
import { applicantStates, canAssign, dayString, rollFor, scoreShift, solvePerfect } from './engine.ts';
import { mulberry32, randomInt, weightedIndex } from './rng.ts';
import type { Rng } from './rng.ts';
import type {
  Assignment,
  ChemistryRule,
  DayModifiers,
  JobDef,
  Puzzle,
  Role,
  ShiftJob,
  ShiftWorker,
  Skill,
  Tag,
  WorkerStatus,
} from './types.ts';

export const NO_MODS: DayModifiers = { burntOutId: null, firedUpId: null };

export const SKILL_LIST: readonly Skill[] = ['muscle', 'brains', 'charm'];
export const TAG_LIST: readonly Tag[] = [
  'startup',
  'legacy',
  'meetings',
  'office',
  'remote',
  'ai',
  'oncall',
  'clients',
];

export const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error('fixture missing');
  return value;
};

/** Day `offset` days after LAUNCH_DAY. */
export const dayAt = (offset: number): string => dayString(new Date(Date.UTC(2026, 11, 7 + offset)));

/** An applicant: skills [Code, Logic, People], one trait. */
export const applicant = (
  id: string,
  skills: [number, number, number],
  tag: Tag = 'startup',
  mod: 2 | -2 = 2,
  status: WorkerStatus = 'normal',
  name: string = id.charAt(0).toUpperCase() + id.slice(1)
): ShiftWorker => ({
  id,
  name,
  role: `${id} role`,
  bio: `${id} bio`,
  skills: { muscle: skills[0], brains: skills[1], charm: skills[2] },
  quirk: { id: `${id}-trait`, text: `${id} trait`, tag, mod, feedback: `{worker} flopped (${id}).` },
  regular: false,
  status,
});

type PostOptions = {
  tags?: Tag[];
  slots?: 1 | 2 | 3;
  team?: boolean;
  duration?: 1 | 2 | 3;
  pay?: number;
  arrives?: number;
  patience?: number;
  role?: Role;
};

/** A post with its timing. Defaults: 1 slot, 1 hour, pay 40, arrives 0, patience 2. */
export const post = (id: string, needs: Partial<Record<Skill, number>>, o: PostOptions = {}): ShiftJob => {
  const team = o.team ?? false;
  const def: JobDef = {
    id,
    title: `Post ${id}`,
    client: `Client ${id}`,
    blurb: `Blurb ${id}`,
    role: o.role ?? 'backend',
    tags: o.tags ?? ['office'],
    needs,
    slots: o.slots ?? (team ? 3 : 1),
    team,
    duration: o.duration ?? 1,
    pay: o.pay ?? 40,
    lines: {
      great: `{worker} aced ${id} ({team}).`,
      ok: `{worker} scraped ${id} ({team}).`,
      missed: `Nobody took ${id}.`,
    },
  };
  return { ...def, arrives: o.arrives ?? 0, patience: o.patience ?? 2 };
};

/**
 * `job` with a roll seed under which every listed send rolls as wanted, for
 * tests that need a hire or a rejection at a fit below 100%. Each entry is
 * the applicant ids judged together and a check on their roll (0-99).
 */
export const rolled = (job: ShiftJob, wants: [string[], (roll: number) => boolean][]): ShiftJob => {
  for (let seed = 1; seed < 100_000; seed++) {
    const candidate: ShiftJob = { ...job, roll: seed };
    if (wants.every(([ids, ok]) => ok(rollFor(candidate, ids)))) return candidate;
  }
  throw new Error(`rolled: no seed fits post ${job.id}`);
};

/** A puzzle with perfectScore filled in by the solver (chemistry rules included). */
export const puzzleOf = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  day = '2026-12-07',
  chemistry: ChemistryRule[] = []
): Puzzle => ({
  day,
  shiftNumber: 1,
  workers,
  walkIns,
  jobs,
  chemistry,
  perfectScore: solvePerfect(workers, walkIns, jobs, chemistry),
});

/** The same applicant with another trait id (chemistry rules match on quirk.id). */
export const withTrait = (worker: ShiftWorker, traitId: string): ShiftWorker => ({
  ...worker,
  quirk: { ...worker.quirk, id: traitId },
});

export const rule = (id: string, a: string, b: string, bonus: number): ChemistryRule => ({
  id,
  a,
  b,
  bonus,
  line: `{a} and {b}: ${id}.`,
});

// ---------------------------------------------------------------------------
// Random small cases and an independent brute force
// ---------------------------------------------------------------------------

const inRange = (rng: Rng, low: number, high: number): number => low + randomInt(rng, high - low + 1);

const randomNeeds = (rng: Rng, low: number, high: number, two: boolean): Partial<Record<Skill, number>> => {
  const a = must(SKILL_LIST[randomInt(rng, 3)]);
  const needs: Partial<Record<Skill, number>> = { [a]: inRange(rng, low, high) };
  if (two) {
    const b = must(SKILL_LIST.filter((s) => s !== a)[randomInt(rng, 2)]);
    needs[b] = inRange(rng, Math.max(1, low - 1), Math.max(1, high - 1));
  }
  return needs;
};

/**
 * A tiny random puzzle: 2-3 in the lobby, 1-3 walk-ins, 3-4 posts (sometimes
 * one team post), only 4 tags so traits often matter, random statuses.
 */
export const randomSmallPuzzle = (seed: number): Puzzle => {
  const rng = mulberry32(seed);
  const tags = TAG_LIST.slice(0, 4);
  const statuses: WorkerStatus[] = ['normal', 'normal', 'burntOut', 'firedUp'];
  const person = (id: string): ShiftWorker =>
    applicant(
      id,
      [inRange(rng, 1, 5), inRange(rng, 1, 5), inRange(rng, 1, 5)],
      must(tags[randomInt(rng, tags.length)]),
      rng() < 0.5 ? 2 : -2,
      must(statuses[randomInt(rng, statuses.length)])
    );
  const lobby = Array.from({ length: inRange(rng, 2, 3) }, (_, i) => person(`l${i}`));
  const walkIns = Array.from({ length: inRange(rng, 1, 3) }, (_, i) => person(`w${i}`));
  const count = inRange(rng, 3, 4);
  const withTeam = rng() < 0.4;
  const jobs: ShiftJob[] = [];
  for (let j = 0; j < count; j++) {
    const team = withTeam && j === 0;
    const arrives = inRange(rng, 0, 5);
    const opts: PostOptions = {
      tags: [must(tags[randomInt(rng, tags.length)])],
      team,
      slots: team ? 3 : rng() < 0.4 ? 2 : 1,
      duration: must(([1, 2, 3] as const)[weightedIndex(rng, [4, 3, 1])]),
      pay: team ? 10 * inRange(rng, 8, 12) : 10 * inRange(rng, 2, 6),
      arrives,
      patience: inRange(rng, 1, 2),
    };
    jobs.push(post(`p${j}`, team ? randomNeeds(rng, 6, 10, rng() < 0.4) : randomNeeds(rng, 2, 6, rng() < 0.4), opts));
  }
  jobs.sort((a, b) => a.arrives - b.arrives);
  return puzzleOf(lobby, walkIns, jobs);
};

/** Every subset of `items` of size `low..high`. */
export const subsets = <T>(items: readonly T[], low: number, high: number): T[][] => {
  const out: T[][] = [];
  const build = (start: number, current: T[]): void => {
    if (current.length >= low) out.push(current);
    if (current.length === high) return;
    for (let i = start; i < items.length; i++) build(i + 1, [...current, must(items[i])]);
  };
  build(0, []);
  return out.filter((s) => s.length >= low);
};

/**
 * Brute force on the public rules API only (applicantStates, canAssign,
 * scoreShift): at every hour try every set of sends on the open posts with
 * any legal group of free applicants, rejected ones included. Exponential;
 * small puzzles only.
 */
export const bruteForceBest = (puzzle: Puzzle): number => {
  let best = 0;
  const rec = (hour: number, current: Assignment[]): void => {
    if (hour >= 8) {
      best = Math.max(best, scoreShift(puzzle, current).score);
      return;
    }
    const free = applicantStates(puzzle, current, hour)
      .filter((s) => s.where === 'lobby')
      .map((s) => s.workerId);
    const open = puzzle.jobs.filter(
      (j) => hour >= j.arrives && hour < j.arrives + j.patience && !current.some((a) => a.jobId === j.id)
    );
    const place = (k: number, used: Set<string>, sends: Assignment[]): void => {
      const job = open[k];
      if (job === undefined) {
        rec(hour + 1, [...current, ...sends]);
        return;
      }
      place(k + 1, used, sends);
      const avail = free.filter((id) => !used.has(id));
      const groups = job.team ? subsets(avail, 3, 3) : subsets(avail, 1, job.slots);
      for (const group of groups) {
        const next: Assignment = { jobId: job.id, workerIds: group, hour };
        if (!canAssign(puzzle, [...current, ...sends], next)) throw new Error('brute force built an illegal send');
        place(k + 1, new Set([...used, ...group]), [...sends, next]);
      }
    };
    place(0, new Set(), []);
  };
  rec(0, []);
  return best;
};

/** A random legal play: at each hour, each open post randomly gets a random legal group or waits. */
export const randomPlay = (puzzle: Puzzle, seed: number): Assignment[] => {
  const rng = mulberry32(seed);
  const plays: Assignment[] = [];
  for (let hour = 0; hour < 8; hour++) {
    const free = applicantStates(puzzle, plays, hour)
      .filter((s) => s.where === 'lobby')
      .map((s) => s.workerId);
    for (const job of puzzle.jobs) {
      if (hour < job.arrives || hour >= job.arrives + job.patience) continue;
      if (plays.some((a) => a.jobId === job.id) || rng() < 0.3) continue;
      const avail = free.filter((id) => !plays.some((a) => a.hour === hour && a.workerIds.includes(id)));
      const groups = job.team ? subsets(avail, 3, 3) : subsets(avail, 1, job.slots);
      const group = groups[randomInt(rng, groups.length)];
      if (group === undefined) continue;
      plays.push({ jobId: job.id, workerIds: group, hour });
    }
  }
  return plays;
};

// ---------------------------------------------------------------------------
// Chemistry: random cases and a second, exhaustive reference solver
// ---------------------------------------------------------------------------

/** Trait ids the random chemistry puzzles draw from (few, so pairs often meet). */
const TRAIT_POOL = ['t0', 't1', 't2', 't3', 't4'] as const;

/** 1 to `max` random rules over distinct trait pairs, bonus drawn from `bonuses`. */
const randomRules = (rng: Rng, traits: readonly string[], max: number, bonuses: readonly number[]): ChemistryRule[] => {
  const pairs: [string, string][] = [];
  for (let i = 0; i < traits.length; i++) {
    for (let k = i + 1; k < traits.length; k++) pairs.push([must(traits[i]), must(traits[k])]);
  }
  const count = Math.min(pairs.length, inRange(rng, 1, max));
  const out: ChemistryRule[] = [];
  for (let n = 0; n < count; n++) {
    const [x, y] = must(pairs.splice(randomInt(rng, pairs.length), 1)[0]);
    const flip = rng() < 0.5;
    out.push(rule(`r${n}`, flip ? y : x, flip ? x : y, must(bonuses[randomInt(rng, bonuses.length)])));
  }
  return out;
};

/**
 * A tiny random puzzle with chemistry: 2-3 in the lobby, 1-2 walk-ins, 3-4
 * posts (mostly 2 slots, sometimes a team post), traits from a pool of 4 and
 * 1-4 rules with bonuses from +40 down to -60, so positive pairs, negative
 * pairs and the 0 floor all come up.
 */
export const randomChemistryPuzzle = (seed: number): Puzzle => {
  const rng = mulberry32(seed * 7919 + 13);
  const tags = TAG_LIST.slice(0, 3);
  const traits = TRAIT_POOL.slice(0, 4);
  const person = (id: string): ShiftWorker =>
    withTrait(
      applicant(
        id,
        [inRange(rng, 1, 5), inRange(rng, 1, 5), inRange(rng, 1, 5)],
        must(tags[randomInt(rng, tags.length)]),
        rng() < 0.5 ? 2 : -2
      ),
      must(traits[randomInt(rng, traits.length)])
    );
  const lobby = Array.from({ length: inRange(rng, 2, 3) }, (_, i) => person(`l${i}`));
  const walkIns = Array.from({ length: inRange(rng, 1, 2) }, (_, i) => person(`w${i}`));
  const count = inRange(rng, 3, 4);
  const withTeam = lobby.length === 3 && rng() < 0.35;
  const jobs: ShiftJob[] = [];
  for (let j = 0; j < count; j++) {
    const team = withTeam && j === 0;
    const opts: PostOptions = {
      tags: [must(tags[randomInt(rng, tags.length)])],
      team,
      slots: team ? 3 : rng() < 0.7 ? 2 : 1,
      duration: must(([1, 2, 3] as const)[weightedIndex(rng, [4, 3, 1])]),
      pay: team ? 10 * inRange(rng, 8, 12) : 10 * inRange(rng, 2, 6),
      arrives: inRange(rng, 0, 4),
      patience: inRange(rng, 1, 2),
    };
    jobs.push(post(`p${j}`, team ? randomNeeds(rng, 6, 10, rng() < 0.4) : randomNeeds(rng, 2, 6, rng() < 0.4), opts));
  }
  jobs.sort((a, b) => a.arrives - b.arrives);
  const rules = randomRules(rng, traits, 4, [40, 20, 20, 10, 10, -10, -10, -30, -60]);
  return puzzleOf(lobby, walkIns, jobs, '2026-12-07', rules);
};

/**
 * A mid-size random puzzle with chemistry, shaped like a real day but
 * smaller: 4 in the lobby, 3-5 walk-ins, 6-8 posts over hours 0-6 (often a
 * team post, about 40% two slots), skills summing to 9, 2-4 rules. Too big
 * for bruteForceBest; exhaustiveBest solves it.
 */
export const randomMidPuzzle = (seed: number): Puzzle => {
  const rng = mulberry32(seed * 104729 + 7);
  const tags = TAG_LIST.slice(0, 4);
  const builds: [number, number, number][] = [];
  for (let m = 1; m <= 5; m++) {
    for (let b = 1; b <= 5; b++) {
      const c = 9 - m - b;
      if (c >= 1 && c <= 5) builds.push([m, b, c]);
    }
  }
  const person = (id: string): ShiftWorker =>
    withTrait(
      applicant(id, must(builds[randomInt(rng, builds.length)]), must(tags[randomInt(rng, tags.length)]), rng() < 0.5 ? 2 : -2),
      must(TRAIT_POOL[randomInt(rng, TRAIT_POOL.length)])
    );
  const lobby = Array.from({ length: 4 }, (_, i) => person(`l${i}`));
  const walkIns = Array.from({ length: inRange(rng, 3, 5) }, (_, i) => person(`w${i}`));
  const count = inRange(rng, 6, 8);
  const withTeam = rng() < 0.6;
  const jobs: ShiftJob[] = [];
  for (let j = 0; j < count; j++) {
    const team = withTeam && j === 0;
    const opts: PostOptions = {
      tags: [must(tags[randomInt(rng, tags.length)])],
      team,
      slots: team ? 3 : rng() < 0.4 ? 2 : 1,
      duration: team ? must(([2, 3] as const)[randomInt(rng, 2)]) : must(([1, 2] as const)[randomInt(rng, 2)]),
      pay: team ? 10 * inRange(rng, 8, 12) : 10 * inRange(rng, 2, 6),
      arrives: team ? inRange(rng, 1, 5) : inRange(rng, 0, 6),
      patience: inRange(rng, 1, 2),
    };
    const needs = team ? randomNeeds(rng, 8, 11, rng() < 0.3) : rng() < 0.5 ? randomNeeds(rng, 3, 5, false) : randomNeeds(rng, 2, 4, true);
    jobs.push(post(`p${j}`, needs, opts));
  }
  jobs.sort((a, b) => a.arrives - b.arrives);
  const rules = randomRules(rng, TRAIT_POOL, 4, [20, 20, 10, 10, 10, -10, -10, -10, 30, -30]);
  return puzzleOf(lobby, walkIns, jobs, '2026-12-07', rules);
};

/**
 * A second reference solver for puzzles too big for bruteForceBest. It tries
 * EVERY legal set of sends each hour (rejected applicants included, no send
 * ruled out, no bound) and remembers the best from each full situation.
 * It shares nothing with the engine's solver: one send's pay and who gets
 * hired come from scoreShift on a one-post puzzle; walk-ins, returns and
 * windows are replayed here from the spec (R1, R5, R6, W1-W3).
 */
export const exhaustiveBest = (puzzle: Puzzle): number => {
  const people = [...puzzle.workers, ...puzzle.walkIns];
  const jobs = puzzle.jobs;
  const QUEUED = -1;
  const GONE = 9;

  type Pay = { earned: number; hired: boolean[] };
  const pays = new Map<string, Pay>();
  const payOf = (j: number, group: readonly number[]): Pay => {
    const key = `${j}:${group.join(',')}`;
    const cached = pays.get(key);
    if (cached !== undefined) return cached;
    const job = must(jobs[j]);
    const single: Puzzle = {
      ...puzzle,
      workers: people,
      walkIns: [],
      jobs: [{ ...job, arrives: 0, patience: 8 }],
      perfectScore: 0,
    };
    const result = must(scoreShift(single, [{ jobId: job.id, workerIds: group.map((i) => must(people[i]).id), hour: 0 }]).jobs[0]);
    const pay: Pay = { earned: result.earned, hired: result.outcomes.map((o) => o.rating !== 'rejected') };
    pays.set(key, pay);
    return pay;
  };

  const memo = new Map<string, number>();
  // where[i]: QUEUED, 0 free in the lobby, 1-3 back in that many hours, GONE hired.
  // ends[k]: hires whose interviews end in k hours (k = 1..3).
  const rec = (hour: number, where: readonly number[], sent: number, ends: readonly number[]): number => {
    if (hour >= 8) return 0;
    const key = `${hour}|${where.join(',')}|${sent}|${ends.join(',')}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const open: number[] = [];
    jobs.forEach((job, j) => {
      if (hour >= job.arrives && hour < job.arrives + job.patience && (sent & (1 << j)) === 0) open.push(j);
    });
    let best = 0;
    const place = (k: number, now: number[], sentNow: number, endsNow: number[], gain: number): void => {
      const j = open[k];
      if (j === undefined) {
        // Next hour: returns come back, hires ending then pull walk-ins in queue order.
        const next = now.map((x) => (x > 0 && x < GONE ? x - 1 : x));
        let pulls = must(endsNow[1]);
        for (let i = 0; i < next.length && pulls > 0; i++) {
          if (next[i] !== QUEUED) continue;
          next[i] = 0;
          pulls--;
        }
        best = Math.max(best, gain + rec(hour + 1, next, sentNow, [0, must(endsNow[2]), must(endsNow[3]), 0]));
        return;
      }
      place(k + 1, now, sentNow, endsNow, gain);
      const job = must(jobs[j]);
      const free: number[] = [];
      now.forEach((x, i) => {
        if (x === 0) free.push(i);
      });
      const groups = job.team ? subsets(free, 3, 3) : subsets(free, 1, job.slots);
      for (const group of groups) {
        const pay = payOf(j, group);
        const after = [...now];
        const endsAfter = [...endsNow];
        group.forEach((i, at) => {
          if (must(pay.hired[at])) {
            after[i] = GONE;
            if (hour + job.duration < 8) endsAfter[job.duration] = must(endsAfter[job.duration]) + 1;
          } else {
            after[i] = job.duration;
          }
        });
        place(k + 1, after, sentNow | (1 << j), endsAfter, gain + pay.earned);
      }
    };
    place(0, [...where], sent, [...ends], 0);
    memo.set(key, best);
    return best;
  };
  return rec(
    0,
    people.map((_, i) => (i < puzzle.workers.length ? 0 : QUEUED)),
    0,
    [0, 0, 0, 0]
  );
};
