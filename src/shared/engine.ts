// Pure game engine. No Devvit imports. Used by client and server.
// v4 "Now Hiring" (recruiter theme): docs/RECRUITER_SPEC.md is the rule book
// (R1-R6 rules, W1-W3 walk-ins, C1 chemistry, S1-S2 scoring).
// NOTE: relative imports inside src/shared must keep the explicit `.ts`
// extension so `node --test` can load these files directly.
import { CHEMISTRY_ENABLED, GAME_NAME } from './config.ts';
import { CONTENT } from './content/index.ts';
import { hashString, mulberry32, randomInt, shuffled, weightedIndex } from './rng.ts';
import type { Rng } from './rng.ts';
import type {
  ApplicantState,
  Assignment,
  ChemistryHit,
  ChemistryRule,
  CvLineDef,
  DayModifiers,
  JobDef,
  JobResult,
  Outcome,
  Puzzle,
  Rating,
  RegularDef,
  ShiftJob,
  ShiftResult,
  ShiftWorker,
  Skill,
  TraitDef,
  WorkerDef,
  WorkerStatus,
} from './types.ts';

/**
 * Everything generation draws from (src/shared/content/index.ts exports the
 * real one as CONTENT). `roles` is the applicant role text by top skill.
 */
export type ContentPack = {
  names: string[];
  traits: TraitDef[];
  cvLines: CvLineDef[];
  roles: Record<Skill, string[]>;
  regulars: RegularDef[];
  posts: JobDef[];
  teamPosts: JobDef[];
  chemistry: ChemistryRule[];
};

export const LAUNCH_DAY = '2026-12-07';

/** Number of one-hour turns in a shift (hour indexes 0..7). */
export const HOURS_PER_SHIFT = 8;
/** W1: 3 regulars + 2 generated applicants in the lobby at 9am. */
export const REGULARS_PER_SHIFT = 3;
export const LOBBY_SIZE = 5;
/** W1: the walk-in queue. */
export const WALK_INS_PER_SHIFT = 10;
export const GENERATED_PER_SHIFT = LOBBY_SIZE - REGULARS_PER_SHIFT + WALK_INS_PER_SHIFT;
export const MIN_POSTS_PER_SHIFT = 12;
export const MAX_POSTS_PER_SHIFT = 14;
/** R4: the team post takes exactly this many applicants. */
export const TEAM_SIZE = 3;
/** Arrivals per hour are capped; hour 0 always gets 2 or 3 posts. */
export const MAX_ARRIVALS_PER_HOUR = 3;
export const MAX_GENERATION_TRIES = 24;
/** R2: generated applicants' skills are 1-5 and sum to this. */
export const GENERATED_SKILL_SUM = 9;

/** A rating an applicant can actually get (everything but 'missed'). */
export type WorkedRating = Exclude<Rating, 'missed'>;

const SKILLS: readonly Skill[] = ['muscle', 'brains', 'charm'];

const MS_PER_DAY = 86_400_000;

/** Latest hour an interview can end: sent at hour 7 with duration 3. */
const LAST_END_HOUR = HOURS_PER_SHIFT - 1 + 3;

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

/** UTC date as YYYY-MM-DD. */
export const dayString = (date: Date): string => date.toISOString().slice(0, 10);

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
// R2-R4: skills, shortfall, rating, pay, stars
// ---------------------------------------------------------------------------

const statusMod = (status: WorkerStatus): number => {
  if (status === 'burntOut') return -1;
  if (status === 'firedUp') return 1;
  return 0;
};

/** R2: base + trait mod (if the post has the trait's tag) + status mod, never below 0. */
export const effectiveSkill = (worker: ShiftWorker, job: JobDef, skill: Skill): number =>
  Math.max(
    0,
    worker.skills[skill] +
      (job.tags.includes(worker.quirk.tag) ? worker.quirk.mod : 0) +
      statusMod(worker.status)
  );

/** What the player sees on the card: base + status, never below 0 (no trait). */
export const visibleSkills = (worker: ShiftWorker): Record<Skill, number> => {
  const mod = statusMod(worker.status);
  return {
    muscle: Math.max(0, worker.skills.muscle + mod),
    brains: Math.max(0, worker.skills.brains + mod),
    charm: Math.max(0, worker.skills.charm + mod),
  };
};

/** Sum of the members' effective skills (one member: their own). */
const combinedSkills = (members: readonly ShiftWorker[], job: JobDef): Record<Skill, number> => {
  const totals: Record<Skill, number> = { muscle: 0, brains: 0, charm: 0 };
  for (const member of members) {
    for (const skill of SKILLS) totals[skill] += effectiveSkill(member, job, skill);
  }
  return totals;
};

/** Sum over needed skills of max(0, need - skill). */
export const shortfallFor = (skills: Record<Skill, number>, job: JobDef): number => {
  let total = 0;
  for (const skill of SKILLS) {
    const need = job.needs[skill];
    if (need === undefined) continue;
    total += Math.max(0, need - skills[skill]);
  }
  return total;
};

/** R3: 0 great, 1 ok, 2+ rejected. */
export const ratingFor = (shortfall: number): WorkedRating => {
  if (shortfall <= 0) return 'great';
  if (shortfall <= 1) return 'ok';
  return 'rejected';
};

export const isHired = (rating: Rating): boolean => rating === 'great' || rating === 'ok';

/** R3: great 100%, ok 60%, rejected and missed 0, rounded. */
export const earnedFor = (pay: number, rating: Rating): number => {
  if (rating === 'great') return pay;
  if (rating === 'ok') return Math.round(pay * 0.6);
  return 0;
};

/** S1 stars for a score against the perfect score: 85% / 60% / 35%. 0 when perfect is 0. */
export const starsFor = (score: number, perfectScore: number): 0 | 1 | 2 | 3 => {
  if (perfectScore <= 0) return 0;
  // Whole-number comparison of score / perfectScore against 85%, 60%, 35%.
  if (score * 20 >= perfectScore * 17) return 3;
  if (score * 5 >= perfectScore * 3) return 2;
  if (score * 20 >= perfectScore * 7) return 1;
  return 0;
};

/** Most a post can pay: pay per slot on a normal post, pay once on the team post. */
export const maxPayOf = (job: JobDef): number => (job.team ? job.pay : job.pay * job.slots);

// ---------------------------------------------------------------------------
// Names, lookups
// ---------------------------------------------------------------------------

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Order-free id of a send for stats: sorted applicant ids joined with "+". */
export const teamKey = (workerIds: readonly string[]): string =>
  [...workerIds].sort(byCodeUnit).join('+');

/**
 * Names joined for a line, in the order given:
 * "Pip", "Pip and Kai", "Pip, Kai and Bo". Empty gives "".
 */
export const teamLabel = (names: readonly string[]): string => {
  const last = names[names.length - 1];
  if (last === undefined) return '';
  if (names.length === 1) return last;
  return `${names.slice(0, -1).join(', ')} and ${last}`;
};

/** Every applicant of the day: the 9am lobby, then the walk-in queue in order. */
export const allApplicants = (puzzle: Puzzle): ShiftWorker[] => [
  ...puzzle.workers,
  ...puzzle.walkIns,
];

const findApplicant = (puzzle: Puzzle, id: string): ShiftWorker | undefined =>
  puzzle.workers.find((w) => w.id === id) ?? puzzle.walkIns.find((w) => w.id === id);

const findJob = (puzzle: Puzzle, jobId: string): ShiftJob | undefined =>
  puzzle.jobs.find((j) => j.id === jobId);

/**
 * True combined skill of these applicants on this post (trait and status
 * included); one applicant gives their own effective skills. For the
 * result-screen reveal. A repeated id counts once; [] gives zeros. Throws on
 * unknown ids.
 */
export const effectiveSkills = (
  puzzle: Puzzle,
  workerIds: readonly string[],
  jobId: string
): Record<Skill, number> => {
  const job = findJob(puzzle, jobId);
  if (job === undefined) throw new Error(`Unknown post "${jobId}"`);
  const members = [...new Set(workerIds)].map((id) => {
    const worker = findApplicant(puzzle, id);
    if (worker === undefined) throw new Error(`Unknown applicant "${id}"`);
    return worker;
  });
  return combinedSkills(members, job);
};

// ---------------------------------------------------------------------------
// C1 chemistry hook (phase B2)
// ---------------------------------------------------------------------------

/** The rules in force: none unless CHEMISTRY_ENABLED. */
const activeChemistry = (): readonly ChemistryRule[] =>
  CHEMISTRY_ENABLED ? CONTENT.chemistry : [];

/**
 * C1 hook: the chemistry hits of one send. Phase B1 does not apply chemistry
 * yet, so this always returns [] (JobResult.chemistry stays empty, and the
 * solver and greedy ignore the rules). Phase B2 fills this in and teaches the
 * solver about it (a rejected applicant may then be worth sending for a bonus).
 */
const chemistryFor = (
  _rules: readonly ChemistryRule[],
  _members: readonly ShiftWorker[],
  _job: ShiftJob
): ChemistryHit[] => [];

// ---------------------------------------------------------------------------
// R1, R5, R6, W1-W3: the shift simulation
// ---------------------------------------------------------------------------

/** One accepted send and its (already decided) ratings, one per member. */
type Send = {
  assignment: Assignment;
  job: ShiftJob;
  jobIndex: number;
  members: ShiftWorker[];
  end: number;
  ratings: WorkedRating[];
};

type Seat = {
  /** Hour the applicant entered the lobby; undefined while queued. */
  arrivedAt: number | undefined;
  /** First hour the applicant is free again (0 when never sent). */
  busyUntil: number;
  /** Hour the hire took effect (interview end); undefined when not hired. */
  hiredAt: number | undefined;
  /** First hour the trait is known (a rejection came back); undefined if never. */
  knownAt: number | undefined;
};

type Simulation = { sends: Send[]; seats: Map<string, Seat>; problem: string | null };

/** R3/R4: each member's rating for a send. */
const ratingsFor = (members: readonly ShiftWorker[], job: ShiftJob): WorkedRating[] => {
  if (job.team) {
    const rating = ratingFor(shortfallFor(combinedSkills(members, job), job));
    return members.map(() => rating);
  }
  return members.map((m) => ratingFor(shortfallFor(combinedSkills([m], job), job)));
};

const isWholeHour = (hour: unknown): hour is number =>
  typeof hour === 'number' && Number.isInteger(hour) && hour >= 0 && hour < HOURS_PER_SHIFT;

/** Why `next` cannot be sent given the seats at its hour, or null. */
const sendProblem = (
  puzzle: Puzzle,
  seats: ReadonlyMap<string, Seat>,
  sentJobs: ReadonlySet<string>,
  next: Assignment
): string | null => {
  const job = findJob(puzzle, next.jobId);
  if (job === undefined) return `Unknown post "${next.jobId}"`;
  if (!isWholeHour(next.hour)) {
    return `Hour ${String(next.hour)} is not a whole hour from 0 to ${HOURS_PER_SHIFT - 1}`;
  }
  const hour = next.hour;
  if (sentJobs.has(job.id)) return `Post "${job.id}" is sent to more than once`;
  if (hour < job.arrives || hour >= job.arrives + job.patience) {
    return `Post "${job.id}" is not open at hour ${hour}`;
  }
  if (!Array.isArray(next.workerIds)) return 'workerIds must be a list';
  const ids = next.workerIds;
  if (job.team) {
    if (ids.length !== job.slots) {
      return `Team post "${job.id}" takes exactly ${job.slots} applicants, got ${ids.length}`;
    }
  } else if (ids.length < 1 || ids.length > job.slots) {
    return `Post "${job.id}" takes 1 to ${job.slots} applicants, got ${ids.length}`;
  }
  if (new Set(ids).size !== ids.length) return `An applicant appears twice on "${job.id}"`;
  for (const id of ids) {
    const seat = typeof id === 'string' ? seats.get(id) : undefined;
    if (seat === undefined) return `Unknown applicant "${String(id)}"`;
    if (seat.arrivedAt === undefined || seat.arrivedAt > hour) {
      return `Applicant "${id}" is not in the lobby yet at hour ${hour}`;
    }
    if (seat.hiredAt !== undefined && seat.hiredAt <= hour) {
      return `Applicant "${id}" has been hired already`;
    }
    if (seat.busyUntil > hour) return `Applicant "${id}" is busy at hour ${hour}`;
  }
  return null;
};

/**
 * Plays the shift hour by hour up to and including `untilHour`: at each hour
 * first the interviews ending then (hires leave and pull walk-ins, W2; rejected
 * applicants are back, R6), then the sends made at that hour. Sends are taken
 * in hour order (stable). Strict: stop at the first illegal send. Lenient:
 * skip illegal sends.
 */
const simulate = (
  puzzle: Puzzle,
  assignments: readonly Assignment[],
  untilHour: number,
  strict: boolean
): Simulation => {
  const seats = new Map<string, Seat>();
  for (const w of puzzle.workers) {
    seats.set(w.id, { arrivedAt: 0, busyUntil: 0, hiredAt: undefined, knownAt: undefined });
  }
  for (const w of puzzle.walkIns) {
    seats.set(w.id, { arrivedAt: undefined, busyUntil: 0, hiredAt: undefined, knownAt: undefined });
  }
  const jobIndex = new Map(puzzle.jobs.map((job, i) => [job.id, i]));
  const sends: Send[] = [];
  const sentJobs = new Set<string>();
  let queueNext = 0;

  const byHour = new Map<number, Assignment[]>();
  for (const a of assignments) {
    const hour = typeof a === 'object' && a !== null ? a.hour : undefined;
    if (!isWholeHour(hour)) {
      const problem = `Hour ${String(hour)} is not a whole hour from 0 to ${HOURS_PER_SHIFT - 1}`;
      if (strict) return { sends, seats, problem };
      continue;
    }
    const list = byHour.get(hour) ?? [];
    list.push(a);
    byHour.set(hour, list);
  }

  const last = Math.min(untilHour, LAST_END_HOUR);
  for (let hour = 0; hour <= last; hour++) {
    // Interviews ending now, in post order then workerIds order (W2).
    const ending = sends.filter((s) => s.end === hour).sort((a, b) => a.jobIndex - b.jobIndex);
    for (const send of ending) {
      send.members.forEach((member, i) => {
        const seat = seats.get(member.id);
        if (seat === undefined) return;
        if (isHired(send.ratings[i] ?? 'rejected')) {
          seat.hiredAt = hour;
          if (hour < HOURS_PER_SHIFT) {
            const walkIn = puzzle.walkIns[queueNext];
            if (walkIn !== undefined) {
              queueNext++;
              const incoming = seats.get(walkIn.id);
              if (incoming !== undefined) incoming.arrivedAt = hour;
            }
          }
        } else if (seat.knownAt === undefined) {
          seat.knownAt = hour;
        }
      });
    }
    // Sends made at this hour.
    for (const next of byHour.get(hour) ?? []) {
      const problem = sendProblem(puzzle, seats, sentJobs, next);
      if (problem !== null) {
        if (strict) return { sends, seats, problem };
        continue;
      }
      const job = findJob(puzzle, next.jobId);
      if (job === undefined) continue;
      const members = next.workerIds.map((id) => findApplicant(puzzle, id)).filter((m) => m !== undefined);
      const end = hour + job.duration;
      for (const m of members) {
        const seat = seats.get(m.id);
        if (seat !== undefined) seat.busyUntil = end;
      }
      sentJobs.add(job.id);
      sends.push({
        assignment: next,
        job,
        jobIndex: jobIndex.get(job.id) ?? 0,
        members,
        end,
        ratings: ratingsFor(members, job),
      });
    }
  }
  return { sends, seats, problem: null };
};

/** {worker} is the first name given, {team} every name (spec content rules). */
const fillLine = (template: string, worker: string, team: string): string =>
  template.split('{worker}').join(worker).split('{team}').join(team);

const missedResult = (job: ShiftJob): JobResult => ({
  jobId: job.id,
  workerIds: [],
  hour: null,
  outcomes: [],
  missedSlots: job.slots,
  chemistry: [],
  earned: 0,
  line: fillLine(job.lines.missed, 'Nobody', 'Nobody'),
});

/**
 * One post's result. Normal post: one outcome per applicant, each with its
 * own rating, pay and line (hire line, or the applicant's trait feedback).
 * Team post: one rating for all; the post's pay sits on the first outcome
 * (the others show 0), so outcomes always add up to the post's earned before
 * chemistry. `line` is the post's headline: the first outcome's line.
 */
const sendResult = (send: Send, rules: readonly ChemistryRule[]): JobResult => {
  const { job, members, ratings } = send;
  const names = members.map((m) => m.name);
  const team = teamLabel(names);
  const lead = names[0] ?? 'Nobody';
  const teamRating = ratings[0] ?? 'rejected';
  const outcomes: Outcome[] = members.map((member, i) => {
    const rating = ratings[i] ?? 'rejected';
    let earned = earnedFor(job.pay, rating);
    if (job.team) earned = i === 0 ? earnedFor(job.pay, teamRating) : 0;
    const line = isHired(rating)
      ? fillLine(rating === 'great' ? job.lines.great : job.lines.ok, job.team ? lead : member.name, team)
      : fillLine(member.quirk.feedback, member.name, team);
    return { workerId: member.id, rating, earned, line };
  });
  const chemistry = chemistryFor(rules, members, job);
  let earned = 0;
  for (const o of outcomes) earned += o.earned;
  for (const hit of chemistry) earned += hit.bonus;
  return {
    jobId: job.id,
    workerIds: members.map((m) => m.id),
    hour: send.assignment.hour,
    outcomes,
    missedSlots: job.team ? 0 : job.slots - members.length,
    chemistry,
    earned: Math.max(0, earned),
    line: outcomes[0]?.line ?? '',
  };
};

/**
 * True when `next` can be added to `current`: the post exists, is open at
 * `next.hour` (R1) and has no send yet; a normal post gets 1..slots distinct
 * applicants, the team post exactly 3 (R3, R4); every applicant is in the
 * lobby at that hour: arrived (W1-W2), not hired (R6) and not in an interview
 * (R5). `current` must itself be legal (else false). Order does not matter.
 */
export const canAssign = (puzzle: Puzzle, current: readonly Assignment[], next: Assignment): boolean =>
  simulate(puzzle, [...current, next], LAST_END_HOUR, true).problem === null;

/**
 * S1: scores a whole shift. Throws on illegal input (see canAssign). The order
 * of `assignments` does not matter. Jobs come back in puzzle order.
 */
export const scoreShift = (puzzle: Puzzle, assignments: readonly Assignment[]): ShiftResult => {
  if (!Array.isArray(assignments)) throw new Error('Illegal assignment: not a list');
  const sim = simulate(puzzle, assignments, LAST_END_HOUR, true);
  if (sim.problem !== null) throw new Error(`Illegal assignment: ${sim.problem}`);
  const rules = activeChemistry();
  let score = 0;
  const jobs = puzzle.jobs.map((job) => {
    const send = sim.sends.find((s) => s.job.id === job.id);
    const result = send === undefined ? missedResult(job) : sendResult(send, rules);
    score += result.earned;
    return result;
  });
  return { score, perfectScore: puzzle.perfectScore, stars: starsFor(score, puzzle.perfectScore), jobs };
};

/**
 * R5 report cards: results of posts whose interviews ended at or before
 * `hour`, plus posts that expired unsent before `hour` (missed), in puzzle
 * order. Illegal assignments are skipped, not thrown.
 */
export const resultsUpTo = (
  puzzle: Puzzle,
  assignments: readonly Assignment[],
  hour: number
): JobResult[] => {
  const sim = simulate(puzzle, assignments, hour, false);
  const rules = activeChemistry();
  const out: JobResult[] = [];
  for (const job of puzzle.jobs) {
    const send = sim.sends.find((s) => s.job.id === job.id);
    if (send !== undefined) {
      if (send.end <= hour) out.push(sendResult(send, rules));
    } else if (job.arrives + job.patience <= hour) {
      out.push(missedResult(job));
    }
  }
  return out;
};

/**
 * Where every applicant is at the start of `hour` (lobby first, then the
 * queue): after the interviews ending at `hour` came back and including sends
 * made at `hour`. traitKnown turns true once a rejection has come back.
 * Illegal assignments are skipped, not thrown.
 */
export const applicantStates = (
  puzzle: Puzzle,
  assignments: readonly Assignment[],
  hour: number
): ApplicantState[] => {
  const sim = simulate(puzzle, assignments, hour, false);
  return allApplicants(puzzle).map((w): ApplicantState => {
    const seat = sim.seats.get(w.id);
    const traitKnown = seat?.knownAt !== undefined && seat.knownAt <= hour;
    if (seat === undefined || seat.arrivedAt === undefined || seat.arrivedAt > hour) {
      return { workerId: w.id, where: 'queued', traitKnown: false, freeAt: null };
    }
    if (seat.hiredAt !== undefined && seat.hiredAt <= hour) {
      return { workerId: w.id, where: 'hired', traitKnown, freeAt: null };
    }
    if (seat.busyUntil > hour) {
      return { workerId: w.id, where: 'interview', traitKnown, freeAt: seat.busyUntil };
    }
    return {
      workerId: w.id,
      where: 'lobby',
      traitKnown,
      freeAt: Math.max(seat.arrivedAt, seat.busyUntil),
    };
  });
};

// ---------------------------------------------------------------------------
// Pay tables (shared by the solver and the greedy player)
// ---------------------------------------------------------------------------
// Applicants are indexed 0..N-1: the lobby, then the walk-in queue.

type Option = { mask: number; gain: number; hires: number };

const bitCount = (mask: number): number => {
  let count = 0;
  for (let m = mask; m !== 0; m &= m - 1) count++;
  return count;
};

const lowestBitIndex = (mask: number): number => 31 - Math.clz32(mask & -mask);

type PayTables = {
  /** Normal posts: earned by each applicant alone (0 on the team post). */
  single: number[][];
  /** Normal posts: applicants with pay > 0, best first (ties: queue order). */
  ranked: number[][];
  /** Team post: every triple with pay > 0, best first (ties: smaller mask). */
  triples: Option[][];
  /** Most a post can earn with anyone (upper bound). */
  maxGain: number[];
};

const payTables = (applicants: readonly ShiftWorker[], jobs: readonly ShiftJob[]): PayTables => {
  const n = applicants.length;
  const single = jobs.map((job) =>
    job.team
      ? applicants.map(() => 0)
      : applicants.map((a) => earnedFor(job.pay, ratingFor(shortfallFor(combinedSkills([a], job), job))))
  );
  const ranked = single.map((row) =>
    row
      .map((gain, a) => ({ gain, a }))
      .filter((x) => x.gain > 0)
      .sort((x, y) => y.gain - x.gain || x.a - y.a)
      .map((x) => x.a)
  );
  const triples = jobs.map((job): Option[] => {
    if (!job.team) return [];
    const out: Option[] = [];
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        for (let c = b + 1; c < n; c++) {
          const members = [applicants[a], applicants[b], applicants[c]].filter((m) => m !== undefined);
          const gain = earnedFor(job.pay, ratingFor(shortfallFor(combinedSkills(members, job), job)));
          if (gain > 0) out.push({ mask: (1 << a) | (1 << b) | (1 << c), gain, hires: 3 });
        }
      }
    }
    return out.sort((x, y) => y.gain - x.gain || x.mask - y.mask);
  });
  const maxGain = jobs.map((job, j) => {
    if (job.team) return triples[j]?.[0]?.gain ?? 0;
    let total = 0;
    (ranked[j] ?? []).slice(0, job.slots).forEach((a) => {
      total += single[j]?.[a] ?? 0;
    });
    return total;
  });
  return { single, ranked, triples, maxGain };
};

/**
 * Every send worth making on each post, best first: on a normal post any
 * 1..slots applicants who are each hired (a rejected applicant adds nothing:
 * 0 pay and no walk-in, so leaving them in the lobby is never worse); on the
 * team post any hired triple. Filter by the free applicants at use.
 */
const allOptions = (tables: PayTables, jobs: readonly ShiftJob[]): Option[][] =>
  jobs.map((job, j) => {
    if (job.team) return tables.triples[j] ?? [];
    const row = tables.single[j] ?? [];
    const avail = tables.ranked[j] ?? [];
    const out: Option[] = [];
    for (let x = 0; x < avail.length; x++) {
      const a = avail[x] ?? 0;
      if (job.slots >= 2) {
        for (let y = x + 1; y < avail.length; y++) {
          const b = avail[y] ?? 0;
          out.push({ mask: (1 << a) | (1 << b), gain: (row[a] ?? 0) + (row[b] ?? 0), hires: 2 });
        }
      }
      out.push({ mask: 1 << a, gain: row[a] ?? 0, hires: 1 });
    }
    return out.sort((p, q) => q.gain - p.gain || p.hires - q.hires || p.mask - q.mask);
  });

const idsOf = (applicants: readonly ShiftWorker[], mask: number): string[] => {
  const ids: string[] = [];
  applicants.forEach((a, i) => {
    if ((mask & (1 << i)) !== 0) ids.push(a.id);
  });
  return ids;
};

// ---------------------------------------------------------------------------
// Greedy player (quality gate)
// ---------------------------------------------------------------------------

/**
 * A simple greedy player with full knowledge (quality gate only). Each hour,
 * after the walk-ins arrive, each open post in puzzle (arrival) order takes the
 * best send it can from the free applicants: a normal post the best hired
 * applicants up to its slots, the team post the best hired triple. It never
 * sends someone who would be rejected. Ties go to queue order.
 */
export const greedyPlan = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[]
): Assignment[] => {
  const applicants = [...workers, ...walkIns];
  const tables = payTables(applicants, jobs);
  let free = 0;
  workers.forEach((_, i) => {
    free |= 1 << i;
  });
  let queued = 0;
  const pulls = new Array<number>(HOURS_PER_SHIFT + 4).fill(0);
  const done = jobs.map(() => false);
  const plan: Assignment[] = [];
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    const arriving = Math.min(pulls[hour] ?? 0, walkIns.length - queued);
    for (let k = 0; k < arriving; k++) free |= 1 << (workers.length + queued + k);
    queued += arriving;
    jobs.forEach((job, j) => {
      if (done[j] === true) return;
      if (hour < job.arrives || hour >= job.arrives + job.patience) return;
      let mask = 0;
      if (job.team) {
        mask = (tables.triples[j] ?? []).find((o) => (o.mask & ~free) === 0)?.mask ?? 0;
      } else {
        const take = (tables.ranked[j] ?? []).filter((a) => (free & (1 << a)) !== 0).slice(0, job.slots);
        for (const a of take) mask |= 1 << a;
      }
      if (mask === 0) return;
      free &= ~mask;
      done[j] = true;
      const end = hour + job.duration;
      if (end < HOURS_PER_SHIFT) pulls[end] = (pulls[end] ?? 0) + bitCount(mask);
      plan.push({ jobId: job.id, workerIds: idsOf(applicants, mask), hour });
    });
  }
  return plan;
};

/** Score of the greedy player's plan (see greedyPlan). */
export const greedyScore = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[]
): number => {
  const applicants = [...workers, ...walkIns];
  const tables = payTables(applicants, jobs);
  let score = 0;
  for (const a of greedyPlan(workers, walkIns, jobs)) {
    const j = jobs.findIndex((job) => job.id === a.jobId);
    const job = jobs[j];
    if (job === undefined) continue;
    const idx = a.workerIds.map((id) => applicants.findIndex((w) => w.id === id));
    if (job.team) {
      const mask = idx.reduce((m, i) => m | (1 << i), 0);
      score += (tables.triples[j] ?? []).find((o) => o.mask === mask)?.gain ?? 0;
    } else {
      for (const i of idx) score += tables.single[j]?.[i] ?? 0;
    }
  }
  return score;
};

// ---------------------------------------------------------------------------
// Exact solver
// ---------------------------------------------------------------------------

const MAX_SOLVER_JOBS = 24;
const MAX_SOLVER_APPLICANTS = 20;

export type SolveResult = { score: number; plan: Assignment[] };

/**
 * Exact best score with full knowledge (S1), with a plan that reaches it.
 *
 * Without chemistry every useful send hires everyone sent (a rejected
 * applicant earns nothing and pulls no walk-in, so leaving them in the lobby
 * is never worse), so a sent applicant leaves for good and the lobby only ever
 * holds free applicants. A state at the start of an hour, after that hour's
 * walk-ins arrived, is: the hour, the posts still to decide, how many walk-ins
 * have come (W2 takes them in queue order), how many hires end in each of the
 * next two hours (each will pull one walk-in while the queue lasts; which
 * pull gets which walk-in does not matter, they arrive together) and the set
 * of applicants in the lobby. Values are memoized exactly.
 *
 * Inside an hour it tries every set of disjoint sends on the open posts
 * (each open post gets a useful send or waits / expires). Branch and bound:
 * a partial set is dropped when its pay plus an upper bound on the rest (the
 * best slot values of the posts still reachable, one per applicant who could
 * still be hired: free now or still in the queue) cannot beat the best
 * already found for this state, so each state's value stays exact.
 *
 * `chemistry` is accepted for phase B2 (C1) and ignored for now.
 */
export const solvePlan = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  _chemistry: readonly ChemistryRule[] = []
): SolveResult => {
  const applicants = [...workers, ...walkIns];
  const lobby = workers.length;
  const queue = walkIns.length;
  const jobCount = jobs.length;
  if (jobCount > MAX_SOLVER_JOBS) throw new Error(`solvePerfect supports at most ${MAX_SOLVER_JOBS} posts`);
  if (applicants.length > MAX_SOLVER_APPLICANTS) {
    throw new Error(`solvePerfect supports at most ${MAX_SOLVER_APPLICANTS} applicants`);
  }
  if (jobCount === 0 || lobby === 0) return { score: 0, plan: [] };

  const tables = payTables(applicants, jobs);
  const options = allOptions(tables, jobs);
  const { maxGain } = tables;
  // usefulOn[a]: posts on which applicant a can be part of a paying send.
  const usefulOn = applicants.map((_, a) => {
    let posts = 0;
    options.forEach((list, j) => {
      if (list.some((o) => (o.mask & (1 << a)) !== 0)) posts |= 1 << j;
    });
    return posts;
  });
  // futureUseful[k]: posts some applicant at queue position k or later can earn on.
  const futureUseful = new Array<number>(applicants.length + 1).fill(0);
  for (let a = applicants.length - 1; a >= 0; a--) futureUseful[a] = (futureUseful[a + 1] ?? 0) | (usefulOn[a] ?? 0);
  const durations = jobs.map((job) => job.duration);
  const lastHour = jobs.map((job) => Math.min(HOURS_PER_SHIFT - 1, job.arrives + job.patience - 1));

  // openAt[h]: posts that can be sent to at hour h and pay something.
  // goneAt[h]: posts whose window closed before hour h.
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
  // futureAt[h]: posts that can still be sent to at hour h or later.
  const futureAt = new Array<number>(HOURS_PER_SHIFT + 1).fill(0);
  for (let hour = HOURS_PER_SHIFT - 1; hour >= 0; hour--) {
    futureAt[hour] = (futureAt[hour + 1] ?? 0) | (openAt[hour] ?? 0);
  }
  // Capacity bound: every hire uses a different applicant, so the pay still
  // to come is at most the best `capacity` slot values of the posts still
  // reachable. A normal post has one value per slot (its best single pays),
  // the team post three values of a third of its best pay each.
  const slotValues: { j: number; value: number }[] = [];
  jobs.forEach((job, j) => {
    if (job.team) {
      for (let k = 0; k < TEAM_SIZE; k++) slotValues.push({ j, value: (maxGain[j] ?? 0) / TEAM_SIZE });
    } else {
      for (const a of (tables.ranked[j] ?? []).slice(0, job.slots)) slotValues.push({ j, value: tables.single[j]?.[a] ?? 0 });
    }
  });
  slotValues.sort((x, y) => y.value - x.value);
  const boundOf = (remaining: number, capacity: number): number => {
    let total = 0;
    let left = capacity;
    for (const { j, value } of slotValues) {
      if (left <= 0) break;
      if ((remaining & (1 << j)) === 0) continue;
      total += value;
      left--;
    }
    return total;
  };

  // Pending pulls never exceed the lobby size (present + pending <= lobby).
  const radix = lobby + 1;
  const numericKeys =
    HOURS_PER_SHIFT * 2 ** jobCount * (queue + 1) * radix * radix * 2 ** applicants.length <
    Number.MAX_SAFE_INTEGER;

  type State = { hour: number; mask: number; reachable: number; queued: number; p1: number; p2: number; present: number };

  /** Walk-ins due at `hour` arrive; pending pulls are capped by what is left in the queue. */
  const enter = (
    hour: number,
    handled: number,
    queued: number,
    p0: number,
    p1: number,
    p2: number,
    present: number
  ): State | null => {
    if (hour >= HOURS_PER_SHIFT) return null;
    const arriving = Math.min(p0, queue - queued);
    for (let k = 0; k < arriving; k++) present |= 1 << (lobby + queued + k);
    queued += arriving;
    const c1 = Math.min(p1, queue - queued);
    const c2 = Math.min(p2, queue - queued - c1);
    // Posts nobody left (in the lobby or still queued) can earn on are as
    // good as gone, and an applicant who cannot earn on any post still
    // reachable never matters again (without chemistry): drop both so
    // equivalent states merge.
    let earnable = 0;
    for (let rest = present; rest !== 0; rest &= rest - 1) earnable |= usefulOn[lowestBitIndex(rest)] ?? 0;
    earnable &= futureAt[hour] ?? 0;
    // Nobody can be hired any more and nobody is on the way: nothing left.
    if (earnable === 0 && c1 + c2 === 0) return null;
    // Any hire (or a pending one) can bring the rest of the queue.
    earnable |= futureUseful[lobby + queued] ?? 0;
    const mask = handled | (goneAt[hour] ?? 0) | ((futureAt[hour] ?? 0) & ~earnable);
    const reachable = (futureAt[hour] ?? 0) & ~mask;
    if (reachable === 0) return null;
    for (let rest = present; rest !== 0; rest &= rest - 1) {
      const a = lowestBitIndex(rest);
      if (((usefulOn[a] ?? 0) & reachable) === 0) present &= ~(1 << a);
    }
    return { hour, mask, reachable, queued, p1: c1, p2: c2, present };
  };

  const keyOf = (s: State): number | string => {
    if (!numericKeys) return `${s.hour}|${s.reachable}|${s.queued}|${s.p1}|${s.p2}|${s.present}`;
    let key = s.hour * 2 ** jobCount + s.reachable;
    key = key * (queue + 1) + s.queued;
    key = (key * radix + s.p1) * radix + s.p2;
    return key * 2 ** applicants.length + s.present;
  };

  type Placement = { j: number; mask: number };
  const memo = new Map<number | string, number>();
  const choices = new Map<number | string, Placement[]>();

  const valueOf = (s: State | null): number => {
    if (s === null) return 0;
    const key = keyOf(s);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const { hour, mask, queued, present } = s;
    const open: number[] = [];
    for (let rest = (openAt[hour] ?? 0) & ~mask; rest !== 0; rest &= rest - 1) open.push(lowestBitIndex(rest));

    let best = 0;
    let bestChoice: Placement[] = [];
    const stack: Placement[] = [];
    const queueLeft = queue - queued;
    // remaining: posts still reachable after this hour's decisions so far.
    const place = (
      index: number,
      free: number,
      gain: number,
      remaining: number,
      placed: number,
      e1: number,
      e2: number,
      e3: number
    ): void => {
      if (gain + boundOf(remaining, bitCount(free) + queueLeft) <= best) return;
      const j = open[index];
      if (j === undefined) {
        const next = enter(hour + 1, mask | placed, queued, s.p1 + e1, s.p2 + e2, e3, free);
        const value = gain + valueOf(next);
        if (value > best) {
          best = value;
          bestChoice = [...stack];
        }
        return;
      }
      const duration = durations[j] ?? 1;
      const rest = remaining & ~(1 << j);
      const pulls = hour + duration < HOURS_PER_SHIFT;
      for (const option of options[j] ?? []) {
        if ((option.mask & ~free) !== 0) continue;
        const add = pulls ? option.hires : 0;
        stack.push({ j, mask: option.mask });
        place(
          index + 1,
          free & ~option.mask,
          gain + option.gain,
          rest,
          placed | (1 << j),
          e1 + (duration === 1 ? add : 0),
          e2 + (duration === 2 ? add : 0),
          e3 + (duration === 3 ? add : 0)
        );
        stack.pop();
      }
      // Leave it waiting (or let it expire after its last hour).
      place(index + 1, free, gain, (lastHour[j] ?? 0) <= hour ? rest : remaining, placed, e1, e2, e3);
    };
    place(0, present, 0, s.reachable, 0, 0, 0, 0);
    memo.set(key, best);
    choices.set(key, bestChoice);
    return best;
  };

  const start = enter(0, 0, 0, 0, 0, 0, (1 << lobby) - 1);
  const score = valueOf(start);

  // Replay the stored choices to get a plan that reaches the score.
  const plan: Assignment[] = [];
  let state = start;
  while (state !== null) {
    const s: State = state;
    const chosen = choices.get(keyOf(s)) ?? [];
    let free = s.present;
    let placed = 0;
    const extra = [0, 0, 0, 0];
    for (const { j, mask } of chosen) {
      const job = jobs[j];
      if (job === undefined) continue;
      plan.push({ jobId: job.id, workerIds: idsOf(applicants, mask), hour: s.hour });
      free &= ~mask;
      placed |= 1 << j;
      if (s.hour + job.duration < HOURS_PER_SHIFT) {
        extra[job.duration] = (extra[job.duration] ?? 0) + bitCount(mask);
      }
    }
    state = enter(s.hour + 1, s.mask | placed, s.queued, s.p1 + (extra[1] ?? 0), s.p2 + (extra[2] ?? 0), extra[3] ?? 0, free);
  }
  return { score, plan };
};

/** Exact best possible score (S1). See solvePlan. */
export const solvePerfect = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[] = []
): number => solvePlan(workers, walkIns, jobs, chemistry).score;

// ---------------------------------------------------------------------------
// Quality gate
// ---------------------------------------------------------------------------

/** perfectScore must be at least this share of the posts' total pay. */
export const MIN_PERFECT_SHARE = 0.6;
/** The greedy player must land in this share of perfect. */
export const MIN_GREEDY_SHARE = 0.45;
export const MAX_GREEDY_SHARE = 0.82;

export type GateStats = {
  /** Sum of maxPayOf over the posts. */
  totalPay: number;
  perfectScore: number;
  greedyScore: number;
  /** perfectScore / totalPay (0 when there is no pay). */
  perfectShare: number;
  /** greedyScore / perfectScore (0 when perfectScore is 0). */
  greedyShare: number;
  /** 0 when the gate passes, larger is worse. */
  penalty: number;
};

/**
 * The numbers behind the quality gate for one candidate. Penalty = sum of the
 * distances outside the allowed ranges, as fractions:
 *   max(0, MIN_PERFECT_SHARE - perfect/totalPay)
 * + max(0, MIN_GREEDY_SHARE - greedy/perfect) + max(0, greedy/perfect - MAX_GREEDY_SHARE)
 */
export const gateStats = (puzzle: Puzzle): GateStats => {
  let totalPay = 0;
  for (const job of puzzle.jobs) totalPay += maxPayOf(job);
  const greedy = greedyScore(puzzle.workers, puzzle.walkIns, puzzle.jobs);
  const { perfectScore } = puzzle;
  const perfectShare = totalPay > 0 ? perfectScore / totalPay : 0;
  const greedyShare = perfectScore > 0 ? greedy / perfectScore : 0;
  const penalty =
    Math.max(0, MIN_PERFECT_SHARE - perfectShare) +
    Math.max(0, MIN_GREEDY_SHARE - greedyShare) +
    Math.max(0, greedyShare - MAX_GREEDY_SHARE);
  return { totalPay, perfectScore, greedyScore: greedy, perfectShare, greedyShare, penalty };
};

// ---------------------------------------------------------------------------
// Dealing: no post repeats within a few days
// ---------------------------------------------------------------------------

/**
 * A normal post dealt on day D is not dealt again on D+1 .. D+REPEAT_GAP_DAYS
 * (so any 3 days in a row have no repeat). 2 rather than v3's 3: a day deals
 * 13 normal posts, and 4 days without a repeat would need 52 posts, more
 * than the spec's minimum of 45.
 */
export const REPEAT_GAP_DAYS = 2;
/** The team post (1 a day, pool >= 6) does not repeat within 4 days. */
export const TEAM_REPEAT_GAP_DAYS = 3;
/** Dealing replays the decks from this day. Days before it start fresh. */
export const DEAL_EPOCH = '2026-12-01';

export type DealtHand = {
  /** Normal posts dealt for the day (13, or the whole pool if smaller), in deal order. */
  posts: JobDef[];
  /** The day's team post (1). */
  teamPosts: JobDef[];
};

/**
 * One kind's deck. Cards come off the front of a shuffled deck; a card dealt
 * in the last `gap` days is skipped and stays where it is, so it comes up as
 * soon as it may. An empty deck, or one with nothing dealable left, is topped
 * up with a fresh shuffle of the cards not in it (nor in the hand being dealt).
 */
class Deck {
  private readonly cards: readonly JobDef[];
  private readonly kind: string;
  private readonly gap: number;
  private queue: JobDef[] = [];
  private refills = 0;
  private recent: Set<string>[] = [];

  constructor(kind: string, cards: readonly JobDef[], gap: number) {
    this.kind = kind;
    this.gap = gap;
    this.cards = [...cards].sort((a, b) => byCodeUnit(a.id, b.id));
  }

  private refill(dealing: readonly JobDef[]): void {
    const inQueue = new Set([...this.queue, ...dealing].map((card) => card.id));
    const rng = mulberry32(hashString(`deal:v4:${this.kind}:${this.refills}`));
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
    this.recent = [...this.recent, new Set(hand.map((card) => card.id))].slice(-this.gap);
    return hand;
  }
}

/**
 * The posts dealt for a day: deterministic in (day, pools), replayed day by
 * day from DEAL_EPOCH. Normal and team posts are dealt from separate decks.
 * Every candidate of the day's quality gate picks its posts from this hand.
 */
export const dealHand = (
  day: string,
  posts: readonly JobDef[],
  teamPosts: readonly JobDef[]
): DealtHand => {
  const normal = new Deck('post', posts, REPEAT_GAP_DAYS);
  const team = new Deck('team', teamPosts, TEAM_REPEAT_GAP_DAYS);
  const target = utcMillis(day);
  const epoch = utcMillis(DEAL_EPOCH);
  let hand: DealtHand = { posts: [], teamPosts: [] };
  for (let at = Math.min(epoch, target); at <= target; at += MS_PER_DAY) {
    hand = { posts: normal.deal(MAX_POSTS_PER_SHIFT - 1), teamPosts: team.deal(1) };
  }
  return hand;
};

// ---------------------------------------------------------------------------
// Daily generation
// ---------------------------------------------------------------------------

const statusFor = (workerId: string, mods: DayModifiers): WorkerStatus => {
  if (workerId === mods.burntOutId) return 'burntOut';
  if (workerId === mods.firedUpId) return 'firedUp';
  return 'normal';
};

/** Every skill build of 1-5 per skill summing to GENERATED_SKILL_SUM. */
const SKILL_BUILDS: readonly Record<Skill, number>[] = (() => {
  const out: Record<Skill, number>[] = [];
  for (let muscle = 1; muscle <= 5; muscle++) {
    for (let brains = 1; brains <= 5; brains++) {
      const charm = GENERATED_SKILL_SUM - muscle - brains;
      if (charm >= 1 && charm <= 5) out.push({ muscle, brains, charm });
    }
  }
  return out;
})();

const pickOne = <T>(rng: Rng, items: readonly T[]): T | undefined => items[randomInt(rng, items.length)];

/** A random item not in `used` when there is one, else any; records it. */
const pickFresh = <T>(rng: Rng, items: readonly T[], used: Set<T>): T | undefined => {
  const fresh = items.filter((item) => !used.has(item));
  const item = pickOne(rng, fresh.length > 0 ? fresh : items);
  if (item !== undefined) used.add(item);
  return item;
};

const quirkOf = (trait: TraitDef, feedback: string): WorkerDef['quirk'] => ({
  id: trait.id,
  text: trait.text,
  tag: trait.tag,
  mod: trait.mod,
  feedback,
});

/** The 3 regulars, with today's CV line (rotates by day) and status. */
const buildRegulars = (day: string, mods: DayModifiers, content: ContentPack): ShiftWorker[] => {
  const n = shiftNumberFor(day) - 1;
  return content.regulars.map((reg): ShiftWorker => {
    const trait = content.traits.find((t) => t.id === reg.traitId);
    if (trait === undefined) throw new Error(`Regular "${reg.id}" has unknown trait "${reg.traitId}"`);
    const rng = mulberry32(hashString(`${day}:regular:${reg.id}`));
    const bio = reg.bios[((n % reg.bios.length) + reg.bios.length) % reg.bios.length] ?? '';
    return {
      id: reg.id,
      name: reg.name,
      role: reg.role,
      bio,
      skills: { ...reg.skills },
      quirk: quirkOf(trait, pickOne(rng, trait.feedback) ?? ''),
      regular: true,
      status: statusFor(reg.id, mods),
    };
  });
};

/** Stable per-day id of the i-th generated applicant (0-based): a01..a12. */
export const generatedId = (i: number): string => `a${String(i + 1).padStart(2, '0')}`;

/**
 * The 12 generated applicants: a01-a02 join the 9am lobby, a03-a12 are the
 * walk-in queue in order. Name (no repeat in a day), skills (1-5, sum 9),
 * trait (no repeat in a day, regulars' included, where possible), CV line
 * (2 in 3 a line hinting at the trait if one exists, else neutral; no repeat
 * where possible) and role text by top skill (ties at random).
 */
const buildGenerated = (rng: Rng, regulars: readonly ShiftWorker[], content: ContentPack): ShiftWorker[] => {
  const usedNames = new Set<string>(regulars.map((r) => r.name));
  const usedTraits = new Set<TraitDef>(
    content.traits.filter((t) => regulars.some((r) => r.quirk.id === t.id))
  );
  const usedLines = new Set<CvLineDef>();
  const neutral = content.cvLines.filter((line) => line.traitId === null);
  const out: ShiftWorker[] = [];
  for (let i = 0; i < GENERATED_PER_SHIFT; i++) {
    const name = pickFresh(rng, content.names, usedNames) ?? generatedId(i);
    const skills = { ...(pickOne(rng, SKILL_BUILDS) ?? { muscle: 3, brains: 3, charm: 3 }) };
    const trait = pickFresh(rng, content.traits, usedTraits);
    if (trait === undefined) throw new Error('Content has no traits');
    const hints = content.cvLines.filter((line) => line.traitId === trait.id);
    const useHint = rng() < 2 / 3 && hints.length > 0;
    const line = pickFresh(rng, useHint || neutral.length === 0 ? hints : neutral, usedLines);
    const top = Math.max(skills.muscle, skills.brains, skills.charm);
    const topSkill = pickOne(rng, SKILLS.filter((s) => skills[s] === top)) ?? 'muscle';
    const role = pickOne(rng, content.roles[topSkill]) ?? '';
    out.push({
      id: generatedId(i),
      name,
      role,
      bio: line?.text ?? '',
      skills,
      quirk: quirkOf(trait, pickOne(rng, trait.feedback) ?? ''),
      regular: false,
      status: 'normal',
    });
  }
  return out;
};

// Posts per shift 12, 13, 14.
const POST_COUNT_WEIGHTS = [1, 1, 1] as const;
// Patience 1 or 2.
const PATIENCE_WEIGHTS = [1, 3] as const;
// Posts at hour 0: 2 or 3.
const FIRST_HOUR_WEIGHTS = [1, 1] as const;

/**
 * 12-14 distinct posts from the day's hand, exactly 1 of them the team post.
 * Arrivals: 2-3 at hour 0, the rest spread over hours 1-6 with at most 3 per
 * hour. Patience 1-2. Sorted by arrival (stable).
 */
const pickPosts = (rng: Rng, hand: DealtHand): ShiftJob[] => {
  const normalCount = Math.min(
    hand.posts.length,
    MIN_POSTS_PER_SHIFT - 1 + weightedIndex(rng, POST_COUNT_WEIGHTS)
  );
  const chosen = shuffled(rng, [
    ...shuffled(rng, hand.posts).slice(0, normalCount),
    ...hand.teamPosts.slice(0, 1),
  ]);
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
  return jobs.sort((a, b) => a.arrives - b.arrives);
};

const checkContent = (content: ContentPack): void => {
  if (content.regulars.length !== REGULARS_PER_SHIFT) {
    throw new Error(`Need exactly ${REGULARS_PER_SHIFT} regulars, got ${content.regulars.length}`);
  }
  if (content.posts.length < MIN_POSTS_PER_SHIFT - 1) {
    throw new Error(`Need at least ${MIN_POSTS_PER_SHIFT - 1} normal posts, got ${content.posts.length}`);
  }
  if (content.teamPosts.length < 1) throw new Error('Need at least 1 team post');
  if (content.traits.length < 1) throw new Error('Need at least 1 trait');
  const regularNames = new Set(content.regulars.map((r) => r.name));
  const names = new Set(content.names.filter((name) => !regularNames.has(name)));
  if (names.size < GENERATED_PER_SHIFT) {
    throw new Error(`Need at least ${GENERATED_PER_SHIFT} names besides the regulars', got ${names.size}`);
  }
};

/** One generation attempt for a given salt, with no quality gate. */
export const generateCandidate = (
  day: string,
  salt: number,
  mods: DayModifiers,
  content: ContentPack,
  hand: DealtHand = dealHand(day, content.posts, content.teamPosts)
): Puzzle => {
  checkContent(content);
  const rng = mulberry32(hashString(`${day}:${salt}`));
  const regulars = buildRegulars(day, mods, content);
  const generated = buildGenerated(rng, regulars, content);
  const workers = [...regulars, ...generated.slice(0, LOBBY_SIZE - REGULARS_PER_SHIFT)];
  const walkIns = generated.slice(LOBBY_SIZE - REGULARS_PER_SHIFT);
  const jobs = pickPosts(rng, hand);
  const rules = CHEMISTRY_ENABLED ? content.chemistry : [];
  return {
    day,
    shiftNumber: shiftNumberFor(day),
    workers,
    walkIns,
    jobs,
    perfectScore: solvePerfect(workers, walkIns, jobs, rules),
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
export const generateReport = (day: string, mods: DayModifiers, content: ContentPack): GenerationReport => {
  let best: GenerationReport | null = null;
  let tries = 0;
  const hand = dealHand(day, content.posts, content.teamPosts);
  while (tries < MAX_GENERATION_TRIES && (best === null || !best.passed)) {
    const salt = tries;
    tries++;
    const puzzle = generateCandidate(day, salt, mods, content, hand);
    const stats = gateStats(puzzle);
    if (best === null || stats.penalty < best.stats.penalty) {
      best = { puzzle, salt, tries, passed: stats.penalty <= 0, stats };
    }
  }
  if (best === null) throw new Error('MAX_GENERATION_TRIES must be at least 1');
  return { ...best, tries };
};

/**
 * All generation logic. Deterministic in (day, mods, content). See
 * generateReport for the retry rule. Throws on content too small for a shift.
 */
export const generatePuzzleFrom = (day: string, mods: DayModifiers, content: ContentPack): Puzzle =>
  generateReport(day, mods, content).puzzle;

export const generatePuzzle = (day: string, mods: DayModifiers): Puzzle =>
  generatePuzzleFrom(day, mods, CONTENT);

// ---------------------------------------------------------------------------
// Community modifiers
// ---------------------------------------------------------------------------

/**
 * Most used of yesterday's regulars is burnt out, least used is fired up.
 * Pass the regulars' ids only. Ties go to the alphabetically lowest id. No
 * use at all, or everyone used equally, means no modifiers.
 */
export const computeModifiers = (prevWorkerIds: readonly string[], use: Record<string, number>): DayModifiers => {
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

const SQUARES: Record<Rating, string> = { great: '🟩', ok: '🟨', rejected: '🟥', missed: '⬛' };

/** The squares of one post: one per slot (sent, then unfilled); the team post is one square. */
const squaresFor = (job: ShiftJob, result: JobResult | undefined): string => {
  if (job.team) return SQUARES[result?.outcomes[0]?.rating ?? 'missed'];
  if (result === undefined) return SQUARES.missed.repeat(job.slots);
  const sent = result.outcomes.map((o) => SQUARES[o.rating]).join('');
  return sent + SQUARES.missed.repeat(Math.max(0, job.slots - result.outcomes.length));
};

/**
 * Spoiler-free result summary: "Now Hiring #n · score/perfect ★★☆", then one
 * row per arrival hour with the squares of each post in arrival order.
 */
export const buildShareText = (puzzle: Puzzle, result: ShiftResult): string => {
  const byJob = new Map(result.jobs.map((r) => [r.jobId, r]));
  const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
  const lines = [`${GAME_NAME} #${puzzle.shiftNumber} · ${result.score}/${result.perfectScore} ${stars}`];
  const hours = [...new Set(puzzle.jobs.map((job) => job.arrives))].sort((a, b) => a - b);
  for (const hour of hours) {
    const squares = puzzle.jobs
      .filter((job) => job.arrives === hour)
      .map((job) => squaresFor(job, byJob.get(job.id)))
      .join('');
    lines.push(`${hourLabel(hour)} ${squares}`);
  }
  return lines.join('\n');
};
