// Pure game engine. No Devvit imports. Used by client and server. See SPEC.md
// (v3: hidden needs, free team size).
// NOTE: relative imports inside src/shared must keep the explicit `.ts`
// extension so `node --test` can load these files directly.
import { JOBS, WORKERS } from './content/index.ts';
import { hashString, mulberry32, shuffled, weightedIndex } from './rng.ts';
import type { Rng } from './rng.ts';
import type {
  Assignment,
  DayModifiers,
  JobDef,
  JobResult,
  Puzzle,
  Rating,
  ShiftJob,
  ShiftResult,
  ShiftWorker,
  Skill,
  WorkerDef,
  WorkerStatus,
} from './types.ts';

export const LAUNCH_DAY = '2026-12-07';

/** Number of one-hour turns in a shift (hour indexes 0..7). */
export const HOURS_PER_SHIFT = 8;
export const WORKERS_PER_SHIFT = 5;
export const MIN_JOBS_PER_SHIFT = 12;
export const MAX_JOBS_PER_SHIFT = 14;
/**
 * The biggest team (SPEC rule 7): any 1 to 5 distinct workers of the shift,
 * on any job. A shift has exactly 5 workers, so in play this is "everyone".
 * A job's teamMax is only its intended crew size and never limits a team.
 */
export const MAX_TEAM_SIZE = 5;
/** Arrivals per hour are capped; hour 0 always gets 2 or 3 jobs. */
export const MAX_ARRIVALS_PER_HOUR = 3;
export const MAX_GENERATION_TRIES = 60;

/** A rating a team can actually get on a job (everything but 'missed'). */
export type WorkedRating = Exclude<Rating, 'missed'>;

const SKILLS: readonly Skill[] = ['muscle', 'brains', 'charm'];

const MS_PER_DAY = 86_400_000;

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

/** UTC date as YYYY-MM-DD. */
export const dayString = (date: Date): string =>
  date.toISOString().slice(0, 10);

const utcMillis = (day: string): number => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const dayOfMonth = Number(match?.[3]);
  if (
    match === null ||
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(dayOfMonth)
  ) {
    throw new Error(`Invalid day "${day}", expected YYYY-MM-DD`);
  }
  return Date.UTC(year, month - 1, dayOfMonth);
};

/** Whole UTC days since LAUNCH_DAY, plus 1 (LAUNCH_DAY itself is shift 1). */
export const shiftNumberFor = (day: string): number =>
  Math.round((utcMillis(day) - utcMillis(LAUNCH_DAY)) / MS_PER_DAY) + 1;

/** 0 -> "9am", 3 -> "12pm", 7 -> "4pm", 8 -> "5pm". */
export const hourLabel = (hour: number): string => {
  const h24 = (((9 + hour) % 24) + 24) % 24;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}${h24 < 12 ? 'am' : 'pm'}`;
};

// ---------------------------------------------------------------------------
// Rules 8-9: skills, shortfall, rating, pay, stars
// ---------------------------------------------------------------------------

const statusMod = (status: WorkerStatus): number => {
  if (status === 'burntOut') return -1;
  if (status === 'firedUp') return 1;
  return 0;
};

/** base + quirk mod (if the job carries the quirk tag) + status mod. No clamping. */
export const effectiveSkill = (
  worker: ShiftWorker,
  job: JobDef,
  skill: Skill
): number =>
  worker.skills[skill] +
  (job.tags.includes(worker.quirk.tag) ? worker.quirk.mod : 0) +
  statusMod(worker.status);

/** What one member adds to a team skill: effective skill, at least 0. */
export const memberSkill = (
  worker: ShiftWorker,
  job: JobDef,
  skill: Skill
): number => Math.max(0, effectiveSkill(worker, job, skill));

/** Rule 8 team skill for every skill. An empty team is 0 everywhere. */
export const teamSkillsOf = (
  team: readonly ShiftWorker[],
  job: JobDef
): Record<Skill, number> => {
  const totals: Record<Skill, number> = { muscle: 0, brains: 0, charm: 0 };
  for (const member of team) {
    for (const skill of SKILLS) totals[skill] += memberSkill(member, job, skill);
  }
  return totals;
};

/** Sum over needed skills of max(0, need - team skill). */
export const shortfall = (team: readonly ShiftWorker[], job: JobDef): number => {
  const totals = teamSkillsOf(team, job);
  let total = 0;
  for (const skill of SKILLS) {
    const need = job.needs[skill];
    if (need === undefined) continue;
    total += Math.max(0, need - totals[skill]);
  }
  return total;
};

export const ratingFor = (shortfallValue: number): WorkedRating => {
  if (shortfallValue <= 0) return 'great';
  if (shortfallValue <= 1) return 'ok';
  if (shortfallValue <= 2) return 'messy';
  return 'disaster';
};

const payFraction = (rating: Rating): number => {
  if (rating === 'great') return 1;
  if (rating === 'ok') return 0.6;
  if (rating === 'messy') return 0.3;
  return 0;
};

export const earnedFor = (pay: number, rating: Rating): number =>
  Math.round(pay * payFraction(rating));

/** Stars for a score against the perfect score. 0 when perfectScore is 0. */
export const starsFor = (score: number, perfectScore: number): 0 | 1 | 2 | 3 => {
  if (perfectScore <= 0) return 0;
  // Whole-number comparison of score / perfectScore against 85%, 60%, 35%.
  if (score * 20 >= perfectScore * 17) return 3;
  if (score * 5 >= perfectScore * 3) return 2;
  if (score * 20 >= perfectScore * 7) return 1;
  return 0;
};

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Order-free team id for stats: sorted worker ids joined with "+". */
export const teamKey = (workerIds: readonly string[]): string =>
  [...workerIds].sort(byCodeUnit).join('+');

/**
 * Names joined for an outcome line, in the order given:
 * "Pip", "Big Bruno and Pip", "Big Bruno, Pip and Kai". Empty gives "".
 */
export const teamLabel = (names: readonly string[]): string => {
  const last = names[names.length - 1];
  if (last === undefined) return '';
  if (names.length === 1) return last;
  return `${names.slice(0, -1).join(', ')} and ${last}`;
};

const findWorker = (puzzle: Puzzle, workerId: string): ShiftWorker | undefined =>
  puzzle.workers.find((w) => w.id === workerId);

const findJob = (puzzle: Puzzle, jobId: string): ShiftJob | undefined =>
  puzzle.jobs.find((j) => j.id === jobId);

const jobOrThrow = (puzzle: Puzzle, jobId: string): ShiftJob => {
  const job = findJob(puzzle, jobId);
  if (job === undefined) throw new Error(`Unknown job "${jobId}"`);
  return job;
};

/** The distinct workers behind `workerIds`, in that order. Throws on unknown ids. */
const membersOrThrow = (puzzle: Puzzle, workerIds: readonly string[]): ShiftWorker[] =>
  [...new Set(workerIds)].map((id) => {
    const worker = findWorker(puzzle, id);
    if (worker === undefined) throw new Error(`Unknown worker "${id}"`);
    return worker;
  });

/**
 * Rule 8 team skill for every skill (drives the client's need bars). A
 * repeated id counts once; [] gives zeros. Throws on unknown ids. Does not
 * check team size or availability: use canAssign for that.
 */
export const teamSkills = (
  puzzle: Puzzle,
  workerIds: readonly string[],
  jobId: string
): Record<Skill, number> => {
  const job = jobOrThrow(puzzle, jobId);
  return teamSkillsOf(membersOrThrow(puzzle, workerIds), job);
};

/**
 * The rating this team would get on this job. [] is rated by zero team skill.
 * Throws on unknown ids. Does not check team size or availability. Never
 * shown during play (needs are hidden); kept for the server and tests.
 */
export const previewRating = (
  puzzle: Puzzle,
  workerIds: readonly string[],
  jobId: string
): WorkedRating => {
  const job = jobOrThrow(puzzle, jobId);
  return ratingFor(shortfall(membersOrThrow(puzzle, workerIds), job));
};

// ---------------------------------------------------------------------------
// Rules 6-7: windows, teams and busy workers
// ---------------------------------------------------------------------------

/**
 * First hour at which the worker is free given `current` (0 if never used):
 * the latest end of any assignment whose team contains the worker.
 * Assignments that reference unknown jobs are ignored.
 */
export const workerFreeAt = (
  puzzle: Puzzle,
  current: Assignment[],
  workerId: string
): number => {
  let freeAt = 0;
  for (const a of current) {
    if (!a.workerIds.includes(workerId)) continue;
    const job = findJob(puzzle, a.jobId);
    if (job === undefined) continue;
    freeAt = Math.max(freeAt, a.hour + job.duration);
  }
  return freeAt;
};

/** Why `next` cannot be added to `current`, or null when it is legal. */
const assignProblem = (
  puzzle: Puzzle,
  current: Assignment[],
  next: Assignment
): string | null => {
  const job = findJob(puzzle, next.jobId);
  if (job === undefined) return `Unknown job "${next.jobId}"`;
  if (!Array.isArray(next.workerIds)) return 'workerIds must be a list';
  const team = next.workerIds;
  if (team.length < 1 || team.length > MAX_TEAM_SIZE) {
    return `A team has 1 to ${MAX_TEAM_SIZE} workers, got ${team.length} for "${next.jobId}"`;
  }
  for (const id of team) {
    if (findWorker(puzzle, id) === undefined) return `Unknown worker "${id}"`;
  }
  if (new Set(team).size !== team.length) {
    return `A worker appears twice in the team for "${next.jobId}"`;
  }
  if (current.some((a) => a.jobId === next.jobId)) {
    return `Job "${next.jobId}" is assigned more than once`;
  }
  if (
    !Number.isInteger(next.hour) ||
    next.hour < 0 ||
    next.hour >= HOURS_PER_SHIFT
  ) {
    return `Hour ${next.hour} is not a whole hour from 0 to ${HOURS_PER_SHIFT - 1}`;
  }
  if (next.hour < job.arrives || next.hour >= job.arrives + job.patience) {
    return `Job "${next.jobId}" cannot be assigned at hour ${next.hour}`;
  }
  const end = next.hour + job.duration;
  for (const a of current) {
    const other = findJob(puzzle, a.jobId);
    if (other === undefined) continue;
    if (a.hour >= end || next.hour >= a.hour + other.duration) continue;
    const shared = team.find((id) => a.workerIds.includes(id));
    if (shared !== undefined) {
      return `Worker "${shared}" is busy at hour ${next.hour}`;
    }
  }
  return null;
};

/**
 * True when the job exists and is not already in `current`, the team is 1 to
 * MAX_TEAM_SIZE (5) distinct known workers (whatever the job's teamMax),
 * `next.hour` is a whole hour 0-7 inside the job's window, and every member is
 * free for the whole of the job. A job may run past the end of the shift.
 */
export const canAssign = (
  puzzle: Puzzle,
  current: Assignment[],
  next: Assignment
): boolean => assignProblem(puzzle, current, next) === null;

/** {worker} is the leader's name, {team} every member's name (rule 13). */
const fillLine = (template: string, leader: string, team: string): string =>
  template.split('{worker}').join(leader).split('{team}').join(team);

/** Throws on illegal input. The order of `assignments` does not matter. */
export const scoreShift = (
  puzzle: Puzzle,
  assignments: Assignment[]
): ShiftResult => {
  const ordered = [...assignments].sort((a, b) => {
    const ha = Number.isFinite(a.hour) ? a.hour : -1;
    const hb = Number.isFinite(b.hour) ? b.hour : -1;
    return ha - hb;
  });
  const accepted: Assignment[] = [];
  for (const next of ordered) {
    const problem = assignProblem(puzzle, accepted, next);
    if (problem !== null) throw new Error(`Illegal assignment: ${problem}`);
    accepted.push(next);
  }

  let score = 0;
  const jobs: JobResult[] = puzzle.jobs.map((job) => {
    const assignment = accepted.find((a) => a.jobId === job.id);
    if (assignment === undefined) {
      return {
        jobId: job.id,
        workerIds: [],
        hour: null,
        rating: 'missed',
        earned: 0,
        line: fillLine(job.lines.missed, 'Nobody', 'Nobody'),
      };
    }
    // Validated above: every id is known and distinct.
    const members = membersOrThrow(puzzle, assignment.workerIds);
    const rating = ratingFor(shortfall(members, job));
    const earned = earnedFor(job.pay, rating);
    score += earned;
    return {
      jobId: job.id,
      workerIds: members.map((m) => m.id),
      hour: assignment.hour,
      rating,
      earned,
      line: fillLine(
        job.lines[rating],
        members[0]?.name ?? 'Nobody',
        teamLabel(members.map((m) => m.name))
      ),
    };
  });

  return {
    score,
    perfectScore: puzzle.perfectScore,
    stars: starsFor(score, puzzle.perfectScore),
    jobs,
  };
};

// ---------------------------------------------------------------------------
// Team tables (shared by the solver and the greedy player)
// ---------------------------------------------------------------------------
// A team is a bitmask over the shift's workers: bit w is workers[w].

const bitCount = (mask: number): number => {
  let count = 0;
  for (let m = mask; m !== 0; m &= m - 1) count++;
  return count;
};

const lowestBitIndex = (mask: number): number => 31 - Math.clz32(mask & -mask);

/**
 * Shortfall of every subset of `workers` on `job`, indexed by bitmask
 * (no size limit is applied here). Built incrementally: a subset's team skill
 * is the subset without its lowest member, plus that member.
 */
const shortfallTable = (workers: readonly ShiftWorker[], job: JobDef): number[] => {
  const size = 1 << workers.length;
  const needed: [Skill, number][] = [];
  for (const skill of SKILLS) {
    const need = job.needs[skill];
    if (need !== undefined) needed.push([skill, need]);
  }
  const sums = needed.map(([skill]) => {
    const row = new Array<number>(size).fill(0);
    for (let mask = 1; mask < size; mask++) {
      const w = lowestBitIndex(mask);
      const member = workers[w];
      const add = member === undefined ? 0 : memberSkill(member, job, skill);
      row[mask] = (row[mask & (mask - 1)] ?? 0) + add;
    }
    return row;
  });
  const table = new Array<number>(size).fill(0);
  for (let mask = 0; mask < size; mask++) {
    let total = 0;
    needed.forEach(([, need], s) => {
      total += Math.max(0, need - (sums[s]?.[mask] ?? 0));
    });
    table[mask] = total;
  }
  return table;
};

/**
 * Pay of every subset on `job`; 0 for the empty team and for teams over
 * MAX_TEAM_SIZE (only possible with more than 5 workers). teamMax plays no part.
 */
const earnedTable = (workers: readonly ShiftWorker[], job: JobDef): number[] =>
  shortfallTable(workers, job).map((s, mask) =>
    mask === 0 || bitCount(mask) > MAX_TEAM_SIZE ? 0 : earnedFor(job.pay, ratingFor(s))
  );

/**
 * Every team of 1..maxSize of `count` workers, ordered by size, then
 * lexicographically on worker indexes (roster order): {0}, {1}, ..., {0,1},
 * {0,2}, ..., {1,2}, ...
 */
const teamsInOrder = (count: number, maxSize: number): number[] => {
  const out: number[] = [];
  const build = (start: number, mask: number, left: number): void => {
    if (left === 0) {
      out.push(mask);
      return;
    }
    for (let w = start; w < count; w++) build(w + 1, mask | (1 << w), left - 1);
  };
  for (let size = 1; size <= Math.min(maxSize, count); size++) build(0, 0, size);
  return out;
};

// ---------------------------------------------------------------------------
// Greedy player (quality gate)
// ---------------------------------------------------------------------------

/**
 * The plan of a simple greedy player with full knowledge (quality gate only).
 * Each hour, each waiting job in puzzle (arrival) order takes the free team
 * of any size (1 to MAX_TEAM_SIZE workers, whatever the job's teamMax) with
 * the lowest shortfall; ties go to the smaller team, then roster order. So it
 * takes the smallest team that rates great when there is one. If even that
 * team would earn 0, it sends nobody and the job keeps waiting.
 */
export const greedyPlan = (
  workers: ShiftWorker[],
  jobs: ShiftJob[]
): Assignment[] => {
  const order = teamsInOrder(workers.length, MAX_TEAM_SIZE);
  const tables = jobs.map((job) => shortfallTable(workers, job));
  const freeAt = workers.map(() => 0);
  const done = jobs.map(() => false);
  const plan: Assignment[] = [];
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    jobs.forEach((job, j) => {
      if (done[j] === true) return;
      if (hour < job.arrives || hour >= job.arrives + job.patience) return;
      let freeMask = 0;
      freeAt.forEach((f, w) => {
        if (f <= hour) freeMask |= 1 << w;
      });
      if (freeMask === 0) return;
      const table = tables[j] ?? [];
      let bestTeam = 0;
      let bestShortfall = Infinity;
      for (const team of order) {
        if ((team & ~freeMask) !== 0) continue;
        const s = table[team] ?? Infinity;
        if (s < bestShortfall) {
          bestShortfall = s;
          bestTeam = team;
          if (s <= 0) break;
        }
      }
      if (bestTeam === 0) return;
      if (earnedFor(job.pay, ratingFor(bestShortfall)) <= 0) return;
      const workerIds: string[] = [];
      workers.forEach((worker, w) => {
        if ((bestTeam & (1 << w)) === 0) return;
        workerIds.push(worker.id);
        freeAt[w] = hour + job.duration;
      });
      done[j] = true;
      plan.push({ jobId: job.id, workerIds, hour });
    });
  }
  return plan;
};

/** Score of the greedy player's plan (see greedyPlan). */
export const greedyScore = (workers: ShiftWorker[], jobs: ShiftJob[]): number => {
  let score = 0;
  for (const a of greedyPlan(workers, jobs)) {
    const job = jobs.find((j) => j.id === a.jobId);
    if (job === undefined) continue;
    const team = workers.filter((w) => a.workerIds.includes(w.id));
    score += earnedFor(job.pay, ratingFor(shortfall(team, job)));
  }
  return score;
};

// ---------------------------------------------------------------------------
// Exact solver
// ---------------------------------------------------------------------------

const MAX_SOLVER_JOBS = 30;
const MAX_SOLVER_WORKERS = 12;

type Team = { mask: number; gain: number };

/**
 * Teams worth sending to a job: any size up to MAX_TEAM_SIZE, pay > 0, and
 * minimal (no member can be dropped without the pay going down). Skipping
 * the others is exact: a member who adds nothing can always be left at home,
 * which earns the same and ties up fewer workers. (Pay never drops when a
 * worker joins, so checking single drops finds every smaller team that pays
 * as much.) Best pay first, so branch and bound finds good schedules early.
 */
const usefulTeams = (earned: readonly number[]): Team[] => {
  const teams: Team[] = [];
  earned.forEach((gain, mask) => {
    if (gain <= 0) return;
    for (let rest = mask; rest !== 0; rest &= rest - 1) {
      const bit = rest & -rest;
      if ((earned[mask ^ bit] ?? 0) >= gain) return;
    }
    teams.push({ mask, gain });
  });
  return teams.sort((a, b) => b.gain - a.gain || a.mask - b.mask);
};

/** Swap bits a and b of mask. */
const swapBits = (mask: number, a: number, b: number): number =>
  ((mask >> a) & 1) === ((mask >> b) & 1) ? mask : mask ^ ((1 << a) | (1 << b));

/**
 * Exact best possible score (rule 9).
 *
 * DFS over hours. A state is (hour, jobs handled or gone, each worker's
 * free-at hour relative to the hour), memoized with its exact value. Inside an
 * hour it places every set of disjoint teams on the open jobs (each open job
 * gets a useful team of free workers of any size, whatever its teamMax, or
 * waits / expires).
 *
 * Branch and bound: a partial placement is dropped when its pay so far plus
 * an optimistic bound (the best pay of every job still reachable) cannot beat
 * the best already found for this state. Each state's own value stays exact,
 * so the memo only ever holds exact values.
 *
 * Workers whose pay tables are symmetric on every job (swapping them never
 * changes any team's pay) are interchangeable, so their free times are
 * sorted within the group before the memo lookup.
 */
export const solvePerfect = (
  workers: ShiftWorker[],
  jobs: ShiftJob[]
): number => {
  const jobCount = jobs.length;
  const workerCount = workers.length;
  if (jobCount > MAX_SOLVER_JOBS) {
    throw new Error(`solvePerfect supports at most ${MAX_SOLVER_JOBS} jobs`);
  }
  if (workerCount > MAX_SOLVER_WORKERS) {
    throw new Error(`solvePerfect supports at most ${MAX_SOLVER_WORKERS} workers`);
  }
  if (jobCount === 0 || workerCount === 0) return 0;

  const earned = jobs.map((job) => earnedTable(workers, job));
  const teams = earned.map(usefulTeams);
  const maxGain = teams.map((list) => list[0]?.gain ?? 0);
  const durations = jobs.map((job) => job.duration);
  // Last hour each job can be started (inside the shift).
  const lastHour = jobs.map((job) =>
    Math.min(HOURS_PER_SHIFT - 1, job.arrives + job.patience - 1)
  );

  // openAt[h]: jobs that can be started at hour h and pay something.
  // goneAt[h]: jobs whose window closed before hour h.
  const openAt: number[] = [];
  const goneAt: number[] = [];
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    let open = 0;
    let gone = 0;
    jobs.forEach((job, j) => {
      if ((maxGain[j] ?? 0) <= 0) return;
      if (job.arrives + job.patience <= hour) gone |= 1 << j;
      else if (job.arrives <= hour) open |= 1 << j;
    });
    openAt.push(open);
    goneAt.push(gone);
  }
  // futureAt[h]: jobs that can still be started at hour h or later.
  const futureAt: number[] = new Array<number>(HOURS_PER_SHIFT + 1).fill(0);
  for (let hour = HOURS_PER_SHIFT - 1; hour >= 0; hour--) {
    futureAt[hour] = (futureAt[hour + 1] ?? 0) | (openAt[hour] ?? 0);
  }
  const gainOf = (mask: number): number => {
    let total = 0;
    for (let rest = mask; rest !== 0; rest &= rest - 1) {
      total += maxGain[lowestBitIndex(rest)] ?? 0;
    }
    return total;
  };

  // Interchangeable workers: groupOf[w] is the first worker symmetric to w.
  const symmetric = (a: number, b: number): boolean =>
    earned.every((row) => row.every((gain, mask) => row[swapBits(mask, a, b)] === gain));
  const groupOf = workers.map((_, w) => {
    for (let v = 0; v < w; v++) if (symmetric(v, w)) return v;
    return w;
  });
  const sharedGroups: number[][] = [];
  groupOf.forEach((group, w) => {
    if (group === w) return;
    const existing = sharedGroups.find((members) => members[0] === group);
    if (existing === undefined) sharedGroups.push([group, w]);
    else existing.push(w);
  });

  // Free times relative to the hour are 0..maxDuration-1, so a state packs
  // into one safe integer whenever it is small enough.
  let radix = 2;
  for (const d of durations) radix = Math.max(radix, d);
  const numericKeys =
    2 ** jobCount * radix ** workerCount * HOURS_PER_SHIFT < Number.MAX_SAFE_INTEGER;
  const keyFor = (hour: number, mask: number, free: readonly number[]): number | string => {
    if (!numericKeys) return `${hour}|${mask}|${free.join(',')}`;
    let key = mask;
    for (const f of free) key = key * radix + (f - hour);
    return key * HOURS_PER_SHIFT + hour;
  };

  const memo = new Map<number | string, number>();

  const solveHour = (hour: number, handled: number, free: readonly number[]): number => {
    if (hour >= HOURS_PER_SHIFT) return 0;
    const mask = handled | (goneAt[hour] ?? 0);
    const reachable = (futureAt[hour] ?? 0) & ~mask;
    if (reachable === 0) return 0;

    const now = free.map((f) => Math.max(f, hour));
    for (const members of sharedGroups) {
      const sorted = members.map((w) => now[w] ?? hour).sort((a, b) => a - b);
      members.forEach((w, i) => {
        now[w] = sorted[i] ?? hour;
      });
    }
    const key = keyFor(hour, mask, now);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    let freeMask = 0;
    now.forEach((f, w) => {
      if (f <= hour) freeMask |= 1 << w;
    });
    const open: number[] = [];
    const openMask = (openAt[hour] ?? 0) & ~mask;
    for (let rest = openMask; rest !== 0; rest &= rest - 1) {
      open.push(lowestBitIndex(rest));
    }

    let best = 0;
    if (freeMask === 0 || open.length === 0) {
      best = solveHour(hour + 1, mask, now);
    } else {
      // index: next open job to decide. bound: best pay of every job still
      // reachable after this hour's decisions so far.
      const place = (
        index: number,
        freeNow: number,
        gain: number,
        bound: number,
        placed: number
      ): void => {
        if (gain + bound <= best) return;
        const j = open[index];
        if (j === undefined) {
          const value = gain + solveHour(hour + 1, mask | placed, now);
          if (value > best) best = value;
          return;
        }
        const jobGain = maxGain[j] ?? 0;
        const end = hour + (durations[j] ?? 1);
        for (const team of teams[j] ?? []) {
          if ((team.mask & ~freeNow) !== 0) continue;
          for (let rest = team.mask; rest !== 0; rest &= rest - 1) {
            now[lowestBitIndex(rest)] = end;
          }
          place(index + 1, freeNow & ~team.mask, gain + team.gain, bound - jobGain, placed | (1 << j));
          for (let rest = team.mask; rest !== 0; rest &= rest - 1) {
            now[lowestBitIndex(rest)] = hour;
          }
        }
        // Leave it waiting (or let it expire after its last hour).
        const lost = (lastHour[j] ?? 0) <= hour ? jobGain : 0;
        place(index + 1, freeNow, gain, bound - lost, placed);
      };
      place(0, freeMask, 0, gainOf(reachable), 0);
    }
    memo.set(key, best);
    return best;
  };

  return solveHour(
    0,
    0,
    workers.map(() => 0)
  );
};

// ---------------------------------------------------------------------------
// Daily generation
// ---------------------------------------------------------------------------

export const MIN_PERFECT_SHARE = 0.7;
export const MIN_GREEDY_SHARE = 0.45;
export const MAX_GREEDY_SHARE = 0.8;

export type GateStats = {
  totalPay: number;
  perfectScore: number;
  greedyScore: number;
  /** perfectScore / totalPay (0 when there is no pay). */
  perfectShare: number;
  /** greedyScore / perfectScore (0 when perfectScore is 0). */
  greedyShare: number;
  /** 0 when the gate passes, larger is worse (see qualityPenalty). */
  penalty: number;
};

/** The numbers behind the quality gate for one candidate. */
export const gateStats = (
  workers: ShiftWorker[],
  jobs: ShiftJob[],
  perfectScore: number
): GateStats => {
  let totalPay = 0;
  for (const job of jobs) totalPay += job.pay;
  const greedy = greedyScore(workers, jobs);
  const perfectShare = totalPay > 0 ? perfectScore / totalPay : 0;
  const greedyShare = perfectScore > 0 ? greedy / perfectScore : 0;
  const penalty =
    Math.max(0, MIN_PERFECT_SHARE - perfectShare) +
    Math.max(0, MIN_GREEDY_SHARE - greedyShare) +
    Math.max(0, greedyShare - MAX_GREEDY_SHARE);
  return { totalPay, perfectScore, greedyScore: greedy, perfectShare, greedyShare, penalty };
};

/**
 * Quality gate as a number: 0 means the gate passes, larger is worse.
 * Sum of the distances outside the allowed ranges, measured as fractions:
 *   max(0, 0.70 - perfect/totalPay)
 * + max(0, 0.45 - greedy/perfect) + max(0, greedy/perfect - 0.80)
 * A perfect score of 0 counts as greedy/perfect = 0.
 */
export const qualityPenalty = (
  workers: ShiftWorker[],
  jobs: ShiftJob[],
  perfectScore: number
): number => gateStats(workers, jobs, perfectScore).penalty;

const statusFor = (workerId: string, mods: DayModifiers): WorkerStatus => {
  if (workerId === mods.burntOutId) return 'burntOut';
  if (workerId === mods.firedUpId) return 'firedUp';
  return 'normal';
};

const pickWorkers = (
  rng: Rng,
  mods: DayModifiers,
  roster: WorkerDef[]
): ShiftWorker[] => {
  const forced = new Set<string>();
  const others: string[] = [];
  for (const worker of roster) {
    if (worker.id === mods.burntOutId || worker.id === mods.firedUpId) {
      forced.add(worker.id);
    } else {
      others.push(worker.id);
    }
  }
  const picked = new Set<string>(forced);
  for (const id of shuffled(rng, others)) {
    if (picked.size >= WORKERS_PER_SHIFT) break;
    picked.add(id);
  }
  // Keep roster order so the tray looks the same from day to day.
  return roster
    .filter((worker) => picked.has(worker.id))
    .map((worker) => ({ ...worker, status: statusFor(worker.id, mods) }));
};

// Jobs per shift 12, 13, 14.
const JOB_COUNT_WEIGHTS = [1, 1, 1] as const;
// Patience 1 or 2.
const PATIENCE_WEIGHTS = [1, 3] as const;
// Jobs at hour 0: 2 or 3.
const FIRST_HOUR_WEIGHTS = [1, 1] as const;

// ---------------------------------------------------------------------------
// Dealing: no job repeats within REPEAT_GAP_DAYS days
// ---------------------------------------------------------------------------

/**
 * A job dealt on day D is not dealt again on D+1 .. D+REPEAT_GAP_DAYS. This
 * holds for every day from DEAL_EPOCH on, as long as each kind's pool has
 * more than REPEAT_GAP_DAYS hands' worth of jobs (the real content does).
 */
export const REPEAT_GAP_DAYS = 3;
/** Dealing replays the decks from this day. Days before it start fresh. */
export const DEAL_EPOCH = '2026-12-01';

export type DealtHand = {
  /** teamMax 1 jobs dealt for the day, in deal order. */
  solos: JobDef[];
  /** teamMax 2-3 jobs dealt for the day, in deal order. */
  crews: JobDef[];
};

/**
 * One kind's deck. Cards come off the front of a shuffled deck; a card dealt
 * in the last REPEAT_GAP_DAYS days is skipped and stays where it is, so it
 * comes up as soon as it may. An empty deck, or one with nothing dealable
 * left, is topped up with a fresh shuffle of the cards not in it (nor in
 * the hand being dealt).
 */
class Deck {
  private readonly cards: readonly JobDef[];
  private readonly kind: string;
  private queue: JobDef[] = [];
  private refills = 0;
  private recent: Set<string>[] = [];

  constructor(kind: string, cards: readonly JobDef[]) {
    this.kind = kind;
    this.cards = [...cards].sort((a, b) => byCodeUnit(a.id, b.id));
  }

  private refill(dealing: readonly JobDef[]): void {
    const inQueue = new Set([...this.queue, ...dealing].map((card) => card.id));
    const rng = mulberry32(hashString(`deal:${this.kind}:${this.refills}`));
    this.refills++;
    this.queue.push(...shuffled(rng, this.cards.filter((card) => !inQueue.has(card.id))));
  }

  /** Deals one day's hand of up to `size` distinct cards. */
  deal(size: number): JobDef[] {
    const blocked = new Set<string>();
    for (const day of this.recent) for (const id of day) blocked.add(id);
    const want = Math.min(size, this.cards.length);
    const dealable = this.cards.filter((card) => !blocked.has(card.id)).length;
    const hand: JobDef[] = [];
    const take = (allowBlocked: boolean): void => {
      for (let refilled = false; hand.length < want; ) {
        const at = this.queue.findIndex(
          (card) => (allowBlocked || !blocked.has(card.id)) && !hand.some((h) => h.id === card.id)
        );
        if (at < 0) {
          // A refill brings back every card not in the queue; one more is pointless.
          if (refilled) return;
          this.refill(hand);
          refilled = true;
          continue;
        }
        const [card] = this.queue.splice(at, 1);
        if (card) hand.push(card);
        refilled = false;
        if (!allowBlocked && hand.length >= dealable) return;
      }
    };
    take(false);
    // Only a pool too small for the gap gets here: repeat the oldest-dealt cards.
    take(true);
    this.recent = [...this.recent, new Set(hand.map((card) => card.id))].slice(-REPEAT_GAP_DAYS);
    return hand;
  }
}

/**
 * Per-kind hand sizes: enough of each kind for the largest shift, topping one
 * kind up when the other is short (pickJobs does the same).
 */
const handSizes = (soloPool: number, crewPool: number): { solo: number; crew: number } => ({
  solo: Math.min(soloPool, MAX_JOBS_PER_SHIFT - Math.min(crewPool, Math.floor(MAX_JOBS_PER_SHIFT / 2))),
  crew: Math.min(crewPool, MAX_JOBS_PER_SHIFT - Math.min(soloPool, Math.ceil(MAX_JOBS_PER_SHIFT / 2))),
});

/**
 * The jobs dealt for a day: deterministic in (day, jobPool), replayed day by
 * day from DEAL_EPOCH so that no job repeats within REPEAT_GAP_DAYS days.
 * Every candidate of the day's quality gate picks its jobs from this hand.
 */
export const dealHand = (day: string, jobPool: readonly JobDef[]): DealtHand => {
  const soloCards = jobPool.filter((job) => job.teamMax === 1);
  const crewCards = jobPool.filter((job) => job.teamMax !== 1);
  const sizes = handSizes(soloCards.length, crewCards.length);
  const solos = new Deck('solo', soloCards);
  const crews = new Deck('crew', crewCards);
  const target = utcMillis(day);
  const epoch = utcMillis(DEAL_EPOCH);
  let hand: DealtHand = { solos: [], crews: [] };
  for (let at = Math.min(epoch, target); at <= target; at += MS_PER_DAY) {
    hand = { solos: solos.deal(sizes.solo), crews: crews.deal(sizes.crew) };
  }
  return hand;
};

/**
 * 12-14 distinct jobs from the day's hand: ceil(n/2) with teamMax 1, the
 * rest teamMax 2 or 3 (topped up from the other kind if the hand runs short).
 * Arrivals: 2-3 at hour 0, the rest spread over hours 1-6 with at most 3 per
 * hour. Sorted by arrival (stable).
 */
const pickJobs = (rng: Rng, hand: DealtHand): ShiftJob[] => {
  const count = Math.min(
    hand.solos.length + hand.crews.length,
    MIN_JOBS_PER_SHIFT + weightedIndex(rng, JOB_COUNT_WEIGHTS)
  );
  const solos = shuffled(rng, hand.solos);
  const crews = shuffled(rng, hand.crews);
  const crewCount = Math.min(crews.length, count - Math.min(solos.length, Math.ceil(count / 2)));
  const soloCount = count - crewCount;
  const chosen = shuffled(rng, [...solos.slice(0, soloCount), ...crews.slice(0, crewCount)]);

  const firstHour = 2 + weightedIndex(rng, FIRST_HOUR_WEIGHTS);
  const slots: number[] = [];
  for (let hour = 1; hour <= HOURS_PER_SHIFT - 2; hour++) {
    for (let k = 0; k < MAX_ARRIVALS_PER_HOUR; k++) slots.push(hour);
  }
  const laterHours = shuffled(rng, slots);
  const jobs = chosen.map((job, index): ShiftJob => {
    const arrives = index < firstHour ? 0 : (laterHours[index - firstHour] ?? 1);
    const patience = 1 + weightedIndex(rng, PATIENCE_WEIGHTS);
    return { ...job, arrives, patience };
  });
  // Stable: ties keep generation order.
  return jobs.sort((a, b) => a.arrives - b.arrives);
};

/**
 * One generation attempt for a given salt, with no quality gate.
 * Throws when the roster has fewer than 5 workers or the pool fewer than 12 jobs.
 */
export const generateCandidate = (
  day: string,
  salt: number,
  mods: DayModifiers,
  roster: WorkerDef[],
  jobPool: JobDef[],
  hand: DealtHand = dealHand(day, jobPool)
): Puzzle => {
  if (roster.length < WORKERS_PER_SHIFT) {
    throw new Error(
      `Need at least ${WORKERS_PER_SHIFT} workers to generate a shift, got ${roster.length}`
    );
  }
  if (jobPool.length < MIN_JOBS_PER_SHIFT) {
    throw new Error(
      `Need at least ${MIN_JOBS_PER_SHIFT} jobs to generate a shift, got ${jobPool.length}`
    );
  }
  const rng = mulberry32(hashString(`${day}:${salt}`));
  const workers = pickWorkers(rng, mods, roster);
  const jobs = pickJobs(rng, hand);
  return {
    day,
    shiftNumber: shiftNumberFor(day),
    workers,
    jobs,
    perfectScore: solvePerfect(workers, jobs),
  };
};

export type GenerationReport = {
  puzzle: Puzzle;
  /** Salt of the kept candidate. */
  salt: number;
  /** Candidates generated. */
  tries: number;
  passed: boolean;
  stats: GateStats;
};

/**
 * generatePuzzleFrom with the gate numbers, for tests and balance reports.
 * Tries salts 0..MAX_GENERATION_TRIES-1 and keeps the first candidate that
 * passes the quality gate, else the one with the smallest penalty (earliest
 * salt on ties).
 */
export const generateReport = (
  day: string,
  mods: DayModifiers,
  roster: WorkerDef[],
  jobPool: JobDef[]
): GenerationReport => {
  let best: GenerationReport | null = null;
  let tries = 0;
  const hand = dealHand(day, jobPool);
  while (tries < MAX_GENERATION_TRIES && (best === null || !best.passed)) {
    const salt = tries;
    tries++;
    const puzzle = generateCandidate(day, salt, mods, roster, jobPool, hand);
    const stats = gateStats(puzzle.workers, puzzle.jobs, puzzle.perfectScore);
    if (best === null || stats.penalty < best.stats.penalty) {
      best = { puzzle, salt, tries, passed: stats.penalty <= 0, stats };
    }
  }
  if (best === null) throw new Error('MAX_GENERATION_TRIES must be at least 1');
  return { ...best, tries };
};

/**
 * All generation logic. Deterministic in (day, mods, roster, jobPool).
 * See generateReport for the retry rule. Throws when the roster has fewer
 * than 5 workers or the pool fewer than 12 jobs.
 */
export const generatePuzzleFrom = (
  day: string,
  mods: DayModifiers,
  roster: WorkerDef[],
  jobPool: JobDef[]
): Puzzle => generateReport(day, mods, roster, jobPool).puzzle;

export const generatePuzzle = (day: string, mods: DayModifiers): Puzzle =>
  generatePuzzleFrom(day, mods, WORKERS, JOBS);

// ---------------------------------------------------------------------------
// Community modifiers
// ---------------------------------------------------------------------------

/**
 * Most used of yesterday's workers is burnt out, least used is fired up.
 * Ties go to the alphabetically lowest id. No use at all, or every worker
 * used equally, means no modifiers.
 */
export const computeModifiers = (
  prevWorkerIds: string[],
  use: Record<string, number>
): DayModifiers => {
  const ids = [...new Set(prevWorkerIds)].sort(byCodeUnit);
  let total = 0;
  let max = -Infinity;
  let min = Infinity;
  let burntOutId: string | null = null;
  let firedUpId: string | null = null;
  for (const id of ids) {
    const raw = Object.hasOwn(use, id) ? use[id] : undefined;
    const count = raw !== undefined && Number.isFinite(raw) ? raw : 0;
    total += count;
    // Strict comparisons keep the alphabetically lowest id on ties.
    if (count > max) {
      max = count;
      burntOutId = id;
    }
    if (count < min) {
      min = count;
      firedUpId = id;
    }
  }
  if (total <= 0 || max === min) return { burntOutId: null, firedUpId: null };
  return { burntOutId, firedUpId };
};

// ---------------------------------------------------------------------------
// Share text
// ---------------------------------------------------------------------------

const squareFor = (rating: Rating): string => {
  if (rating === 'great') return '🟩';
  if (rating === 'ok') return '🟨';
  if (rating === 'messy') return '🟧';
  if (rating === 'disaster') return '🟥';
  return '⬛';
};

/**
 * Spoiler-free result summary: a header line, then one row per arrival hour
 * with one square per job (whatever its team size).
 */
export const buildShareText = (puzzle: Puzzle, result: ShiftResult): string => {
  const ratings = new Map<string, Rating>();
  for (const jobResult of result.jobs) {
    ratings.set(jobResult.jobId, jobResult.rating);
  }
  const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
  const lines = [
    `Odd Jobs Daily #${puzzle.shiftNumber} · ${result.score}/${result.perfectScore} ${stars}`,
  ];
  const hours = [...new Set(puzzle.jobs.map((job) => job.arrives))].sort(
    (a, b) => a - b
  );
  for (const hour of hours) {
    const squares = puzzle.jobs
      .filter((job) => job.arrives === hour)
      .map((job) => squareFor(ratings.get(job.id) ?? 'missed'))
      .join('');
    lines.push(`${hourLabel(hour)} ${squares}`);
  }
  return lines.join('\n');
};
