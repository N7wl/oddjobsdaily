// Pure game engine. No Devvit imports. Used by client and server. See SPEC.md.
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
export const JOBS_PER_SHIFT = 10;
export const MAX_GENERATION_TRIES = 40;

/** A rating a worker can actually get on a job (everything but 'missed'). */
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
// Rules 6-9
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

/** Sum over needed skills of max(0, need - effective). */
export const shortfall = (worker: ShiftWorker, job: JobDef): number => {
  let total = 0;
  for (const skill of SKILLS) {
    const need = job.needs[skill];
    if (need === undefined) continue;
    total += Math.max(0, need - effectiveSkill(worker, job, skill));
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
  // Integer comparison of score / perfectScore against 90%, 70%, 40%.
  if (score * 10 >= perfectScore * 9) return 3;
  if (score * 10 >= perfectScore * 7) return 2;
  if (score * 10 >= perfectScore * 4) return 1;
  return 0;
};

const findWorker = (puzzle: Puzzle, workerId: string): ShiftWorker | undefined =>
  puzzle.workers.find((w) => w.id === workerId);

const findJob = (puzzle: Puzzle, jobId: string): ShiftJob | undefined =>
  puzzle.jobs.find((j) => j.id === jobId);

/** The rating this worker would get on this job. Throws on unknown ids. */
export const previewRating = (
  puzzle: Puzzle,
  workerId: string,
  jobId: string
): WorkedRating => {
  const worker = findWorker(puzzle, workerId);
  if (worker === undefined) throw new Error(`Unknown worker "${workerId}"`);
  const job = findJob(puzzle, jobId);
  if (job === undefined) throw new Error(`Unknown job "${jobId}"`);
  return ratingFor(shortfall(worker, job));
};

/**
 * First hour at which the worker is free given `current` (0 if never used).
 * Assignments that reference unknown jobs are ignored.
 */
export const workerFreeAt = (
  puzzle: Puzzle,
  current: Assignment[],
  workerId: string
): number => {
  let freeAt = 0;
  for (const a of current) {
    if (a.workerId !== workerId) continue;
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
  if (findWorker(puzzle, next.workerId) === undefined) {
    return `Unknown worker "${next.workerId}"`;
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
    if (a.workerId !== next.workerId) continue;
    const other = findJob(puzzle, a.jobId);
    if (other === undefined) continue;
    if (a.hour < end && next.hour < a.hour + other.duration) {
      return `Worker "${next.workerId}" is busy at hour ${next.hour}`;
    }
  }
  return null;
};

/**
 * True when the job and worker exist, the job is not already in `current`,
 * `next.hour` is a whole hour 0-7 inside the job's window, and the worker is
 * free for the whole of the job. A job may run past the end of the shift.
 */
export const canAssign = (
  puzzle: Puzzle,
  current: Assignment[],
  next: Assignment
): boolean => assignProblem(puzzle, current, next) === null;

const fillLine = (template: string, workerName: string): string =>
  template.split('{worker}').join(workerName);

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
    const worker =
      assignment === undefined
        ? undefined
        : findWorker(puzzle, assignment.workerId);
    if (assignment === undefined || worker === undefined) {
      return {
        jobId: job.id,
        workerId: null,
        hour: null,
        rating: 'missed',
        earned: 0,
        line: fillLine(job.lines.missed, 'Nobody'),
      };
    }
    const rating = ratingFor(shortfall(worker, job));
    const earned = earnedFor(job.pay, rating);
    score += earned;
    return {
      jobId: job.id,
      workerId: worker.id,
      hour: assignment.hour,
      rating,
      earned,
      line: fillLine(job.lines[rating], worker.name),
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
// Solver and greedy player
// ---------------------------------------------------------------------------

const earnedTable = (workers: ShiftWorker[], jobs: ShiftJob[]): number[][] =>
  workers.map((worker) =>
    jobs.map((job) => earnedFor(job.pay, ratingFor(shortfall(worker, job))))
  );

const MAX_SOLVER_JOBS = 30;

/**
 * Exact best possible score. DFS over hours with memoization on
 * (hour, handled-jobs bitmask, each worker's free-at hour).
 */
export const solvePerfect = (
  workers: ShiftWorker[],
  jobs: ShiftJob[]
): number => {
  const jobCount = jobs.length;
  if (jobCount > MAX_SOLVER_JOBS) {
    throw new Error(`solvePerfect supports at most ${MAX_SOLVER_JOBS} jobs`);
  }
  const earned = earnedTable(workers, jobs);

  // goneAt[h] = bitmask of jobs that can no longer be assigned at hour h.
  const goneAt: number[] = [];
  // openAt[h] = bitmask of jobs whose window contains hour h.
  const openAt: number[] = [];
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    let gone = 0;
    let open = 0;
    jobs.forEach((job, j) => {
      if (job.arrives + job.patience <= hour) gone |= 1 << j;
      else if (job.arrives <= hour) open |= 1 << j;
    });
    goneAt.push(gone);
    openAt.push(open);
  }
  // Jobs that can still be assigned at this hour or later.
  const futureAt: number[] = [];
  let future = 0;
  for (let hour = HOURS_PER_SHIFT - 1; hour >= 0; hour--) {
    future |= openAt[hour] ?? 0;
    futureAt[hour] = future;
  }

  // Workers who earn the same on every job are interchangeable. Each gets the
  // index of the first such worker as its group, so states that differ only
  // by swapping them can be merged.
  const groupOf = earned.map((row, w) => {
    const signature = row.join(',');
    const first = earned.findIndex((other) => other.join(',') === signature);
    return first < 0 ? w : first;
  });
  const groups = [...new Set(groupOf)].map((group) => {
    const members: number[] = [];
    groupOf.forEach((g, w) => {
      if (g === group) members.push(w);
    });
    return members;
  });
  const sharedGroups = groups.filter((members) => members.length > 1);

  // Free-at hours are stored relative to the current hour (0..maxDuration),
  // so a state packs into one safe integer whenever it is small enough.
  let radix = 2;
  for (const job of jobs) radix = Math.max(radix, job.duration + 1);
  const numericKeys =
    2 ** jobCount * radix ** workers.length * HOURS_PER_SHIFT <
    Number.MAX_SAFE_INTEGER;
  const keyFor = (hour: number, mask: number, free: number[]): number | string => {
    if (!numericKeys) return `${hour}|${mask}|${free.join(',')}`;
    let key = mask;
    for (const f of free) key = key * radix + (f - hour);
    return key * HOURS_PER_SHIFT + hour;
  };

  const memo = new Map<number | string, number>();

  const solveHour = (hour: number, handled: number, free: number[]): number => {
    if (hour >= HOURS_PER_SHIFT) return 0;
    const mask = handled | (goneAt[hour] ?? 0);
    if (((futureAt[hour] ?? 0) & ~mask) === 0) return 0;
    const freeNow = free.map((f) => (f < hour ? hour : f));
    for (const members of sharedGroups) {
      const sorted = members
        .map((w) => freeNow[w] ?? hour)
        .sort((a, b) => a - b);
      members.forEach((w, i) => {
        freeNow[w] = sorted[i] ?? hour;
      });
    }
    const key = keyFor(hour, mask, freeNow);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    const available: number[] = [];
    const open = (openAt[hour] ?? 0) & ~mask;
    for (let j = 0; j < jobCount; j++) {
      if ((open & (1 << j)) !== 0) available.push(j);
    }

    const place = (index: number, placedMask: number): number => {
      const j = available[index];
      if (j === undefined) return solveHour(hour + 1, placedMask, freeNow);
      const duration = jobs[j]?.duration ?? 1;
      // Option: leave this job waiting (or let it expire).
      let best = place(index + 1, placedMask);
      let triedGroups = 0;
      for (let w = 0; w < freeNow.length; w++) {
        const freeAt = freeNow[w];
        if (freeAt === undefined || freeAt > hour) continue;
        // Free interchangeable workers give the same result: try one.
        const groupBit = 1 << (groupOf[w] ?? w);
        if ((triedGroups & groupBit) !== 0) continue;
        triedGroups |= groupBit;
        const gain = earned[w]?.[j] ?? 0;
        // A job that pays nothing only ties up the worker: never better.
        if (gain <= 0) continue;
        freeNow[w] = hour + duration;
        const value = gain + place(index + 1, placedMask | (1 << j));
        freeNow[w] = freeAt;
        if (value > best) best = value;
      }
      return best;
    };

    const result = place(0, mask);
    memo.set(key, result);
    return result;
  };

  return solveHour(
    0,
    0,
    workers.map(() => 0)
  );
};

/**
 * Score of a simple greedy player: at each hour, each waiting job (in list
 * order) takes the free worker with the lowest shortfall (ties go to the
 * earliest worker), even when the rating is poor.
 */
export const greedyScore = (
  workers: ShiftWorker[],
  jobs: ShiftJob[]
): number => {
  const freeAt = workers.map(() => 0);
  const done = jobs.map(() => false);
  let score = 0;
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    jobs.forEach((job, j) => {
      if (done[j] === true) return;
      if (hour < job.arrives || hour >= job.arrives + job.patience) return;
      let bestWorker = -1;
      let bestShortfall = Infinity;
      workers.forEach((worker, w) => {
        if ((freeAt[w] ?? 0) > hour) return;
        const s = shortfall(worker, job);
        if (s < bestShortfall) {
          bestShortfall = s;
          bestWorker = w;
        }
      });
      if (bestWorker < 0) return;
      freeAt[bestWorker] = hour + job.duration;
      done[j] = true;
      score += earnedFor(job.pay, ratingFor(bestShortfall));
    });
  }
  return score;
};

// ---------------------------------------------------------------------------
// Daily generation
// ---------------------------------------------------------------------------

export const MIN_PERFECT_SHARE = 0.75;
export const MIN_GREEDY_SHARE = 0.5;
export const MAX_GREEDY_SHARE = 0.92;

/**
 * Quality gate as a number: 0 means the gate passes, larger is worse.
 * Sum of the distances outside the allowed ranges, measured as fractions:
 *   max(0, 0.75 - perfect/totalPay)
 * + max(0, 0.50 - greedy/perfect) + max(0, greedy/perfect - 0.92)
 * A perfect score of 0 counts as greedy/perfect = 0.
 */
export const qualityPenalty = (
  workers: ShiftWorker[],
  jobs: ShiftJob[],
  perfectScore: number
): number => {
  let totalPay = 0;
  for (const job of jobs) totalPay += job.pay;
  const perfectShare = totalPay > 0 ? perfectScore / totalPay : 0;
  const greedyShare =
    perfectScore > 0 ? greedyScore(workers, jobs) / perfectScore : 0;
  return (
    Math.max(0, MIN_PERFECT_SHARE - perfectShare) +
    Math.max(0, MIN_GREEDY_SHARE - greedyShare) +
    Math.max(0, greedyShare - MAX_GREEDY_SHARE)
  );
};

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

// Patience 1, 2, 3 with weights 25% / 50% / 25%.
const PATIENCE_WEIGHTS = [1, 2, 1] as const;

const pickJobs = (rng: Rng, jobPool: JobDef[]): ShiftJob[] => {
  const chosen = shuffled(rng, jobPool).slice(0, JOBS_PER_SHIFT);
  // Two slots per hour for hours 1..6; hour 0 always gets exactly two jobs.
  const slots: number[] = [];
  for (let hour = 1; hour <= HOURS_PER_SHIFT - 2; hour++) slots.push(hour, hour);
  const laterHours = shuffled(rng, slots);
  const jobs = chosen.map((job, index): ShiftJob => {
    const arrives = index < 2 ? 0 : (laterHours[index - 2] ?? 1);
    const patience = 1 + weightedIndex(rng, PATIENCE_WEIGHTS);
    return { ...job, arrives, patience };
  });
  // Stable: ties keep generation order.
  return jobs.sort((a, b) => a.arrives - b.arrives);
};

/**
 * One generation attempt for a given salt, with no quality gate.
 * Throws when the roster has fewer than 5 workers or the pool fewer than 10 jobs.
 */
export const generateCandidate = (
  day: string,
  salt: number,
  mods: DayModifiers,
  roster: WorkerDef[],
  jobPool: JobDef[]
): Puzzle => {
  if (roster.length < WORKERS_PER_SHIFT) {
    throw new Error(
      `Need at least ${WORKERS_PER_SHIFT} workers to generate a shift, got ${roster.length}`
    );
  }
  if (jobPool.length < JOBS_PER_SHIFT) {
    throw new Error(
      `Need at least ${JOBS_PER_SHIFT} jobs to generate a shift, got ${jobPool.length}`
    );
  }
  const rng = mulberry32(hashString(`${day}:${salt}`));
  const workers = pickWorkers(rng, mods, roster);
  const jobs = pickJobs(rng, jobPool);
  return {
    day,
    shiftNumber: shiftNumberFor(day),
    workers,
    jobs,
    perfectScore: solvePerfect(workers, jobs),
  };
};

/**
 * All generation logic. Deterministic in (day, mods, roster, jobPool).
 * Tries salts 0..39 and returns the first candidate that passes the quality
 * gate, else the candidate with the smallest `qualityPenalty` (earliest salt
 * on ties). Throws when the roster has fewer than 5 workers or the pool fewer
 * than 10 jobs.
 */
export const generatePuzzleFrom = (
  day: string,
  mods: DayModifiers,
  roster: WorkerDef[],
  jobPool: JobDef[]
): Puzzle => {
  let best = generateCandidate(day, 0, mods, roster, jobPool);
  let bestPenalty = qualityPenalty(best.workers, best.jobs, best.perfectScore);
  for (let salt = 1; salt < MAX_GENERATION_TRIES && bestPenalty > 0; salt++) {
    const candidate = generateCandidate(day, salt, mods, roster, jobPool);
    const penalty = qualityPenalty(
      candidate.workers,
      candidate.jobs,
      candidate.perfectScore
    );
    if (penalty < bestPenalty) {
      best = candidate;
      bestPenalty = penalty;
    }
  }
  return best;
};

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
  const ids = [...new Set(prevWorkerIds)].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0
  );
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

/** Spoiler-free result summary: a header line, then one row per arrival hour. */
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
