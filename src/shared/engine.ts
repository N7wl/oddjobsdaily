// Pure game engine. No Devvit imports. Used by client and server.
// v4 "Now Hiring" (recruiter theme): docs/RECRUITER_SPEC.md is the rule book
// (R1-R6 rules, W1-W3 walk-ins, C1 chemistry, S1-S2 scoring).
// Chemistry: generation freezes the day's rules into puzzle.chemistry (only
// when CHEMISTRY_ENABLED); everything else reads puzzle.chemistry only.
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
// C1: chemistry
// ---------------------------------------------------------------------------
// Scoring, the solver and the greedy player only ever read the rules frozen
// in the puzzle (puzzle.chemistry), never CHEMISTRY_ENABLED, so a stored
// puzzle always scores consistently with its own perfectScore.

/** {a} and {b} are the two applicants' names. */
const fillChemistryLine = (template: string, a: string, b: string): string =>
  template.split('{a}').join(a).split('{b}').join(b);

/**
 * The rules one pair of applicants triggers: one hit per rule whose traits a
 * and b they carry between them (either way round). `workerIds` is
 * [applicant with trait a, applicant with trait b].
 */
const pairHits = (rules: readonly ChemistryRule[], x: ShiftWorker, y: ShiftWorker): ChemistryHit[] => {
  const hits: ChemistryHit[] = [];
  for (const rule of rules) {
    let first: ShiftWorker | null = null;
    let second: ShiftWorker | null = null;
    if (x.quirk.id === rule.a && y.quirk.id === rule.b) {
      first = x;
      second = y;
    } else if (x.quirk.id === rule.b && y.quirk.id === rule.a) {
      first = y;
      second = x;
    }
    if (first === null || second === null) continue;
    hits.push({
      ruleId: rule.id,
      workerIds: [first.id, second.id],
      bonus: rule.bonus,
      line: fillChemistryLine(rule.line, first.name, second.name),
    });
  }
  return hits;
};

/**
 * C1: the chemistry hits of one send, whatever the ratings: every pair of
 * applicants sent together (one pair on a 2-slot post, three on the team
 * post), each pair at most once per rule. In pair order, then rule order.
 */
export const chemistryHits = (
  rules: readonly ChemistryRule[],
  members: readonly ShiftWorker[]
): ChemistryHit[] => {
  const hits: ChemistryHit[] = [];
  for (let i = 0; i < members.length; i++) {
    for (let k = i + 1; k < members.length; k++) {
      const x = members[i];
      const y = members[k];
      if (x !== undefined && y !== undefined) hits.push(...pairHits(rules, x, y));
    }
  }
  return hits;
};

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
 * C1: `chemistry` lists the hits among those sent and `earned` includes their
 * bonuses, never below 0; outcomes carry no bonus.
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
  const chemistry = chemistryHits(rules, members);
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
  const rules = puzzle.chemistry;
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
  const rules = puzzle.chemistry;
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

/**
 * One send worth making. `mask` = everyone sent, `hired` = those who get
 * hired (they leave and pull walk-ins; the rest come back), `gain` = the
 * post's earned for it (chemistry included, never below 0).
 */
type Option = { mask: number; hired: number; gain: number; hires: number };

const bitCount = (mask: number): number => {
  let count = 0;
  for (let m = mask; m !== 0; m &= m - 1) count++;
  return count;
};

const lowestBitIndex = (mask: number): number => 31 - Math.clz32(mask & -mask);

type PayTables = {
  /** Every send worth making on each post, best first (see payTables). */
  options: Option[][];
  /**
   * Per post, the most each hired slot can pay before chemistry: a normal
   * post's best single pays (one per slot), the team post three thirds of
   * its best triple.
   */
  slotValues: number[][];
  /**
   * Chemistry bound, part 1: pairs of applicants with a positive rule between
   * them (`plus` = the sum of their positive bonuses). A send in which one of
   * the two is hired can collect it only once: after that one of them is gone.
   */
  plusPairs: { mask: number; plus: number }[];
  /**
   * Chemistry bound, part 2: per post, the most a send with nobody hired can
   * pay (rules only). Those sends can repeat: everyone comes back.
   */
  repeatCap: number[];
};

/**
 * Sends worth making, per post, best first (pay, then fewer hires, then
 * queue order).
 *
 * Normal post (each judged alone): one hired applicant; two hired applicants
 * (always kept: both leave and pull walk-ins, even when a negative rule eats
 * into the pay); a hired applicant with a rejected one only when a positive
 * rule makes it pay more than the hired one alone; two rejected applicants
 * only when a positive rule makes it pay at all. Team post: any hired triple;
 * a rejected triple only when rules make it pay.
 *
 * Everything else is dominated: a rejected applicant who adds no pay earns
 * nothing and pulls no walk-in, so the same send without them (or no send)
 * is never worse and leaves them free.
 */
const payTables = (
  applicants: readonly ShiftWorker[],
  jobs: readonly ShiftJob[],
  rules: readonly ChemistryRule[]
): PayTables => {
  const n = applicants.length;
  const pairBonus = (x: number, y: number): number => {
    const a = applicants[x];
    const b = applicants[y];
    if (a === undefined || b === undefined) return 0;
    let total = 0;
    for (const hit of pairHits(rules, a, b)) total += hit.bonus;
    return total;
  };
  const bonus: number[][] = applicants.map((_, x) => applicants.map((_, y) => (x < y ? pairBonus(x, y) : 0)));
  const bonusOf = (x: number, y: number): number => bonus[x]?.[y] ?? 0;

  const plusPairs: { mask: number; plus: number }[] = [];
  for (let x = 0; x < n; x++) {
    for (let y = x + 1; y < n; y++) {
      const a = applicants[x];
      const b = applicants[y];
      if (a === undefined || b === undefined) continue;
      let plus = 0;
      for (const hit of pairHits(rules, a, b)) plus += Math.max(0, hit.bonus);
      if (plus > 0) plusPairs.push({ mask: (1 << x) | (1 << y), plus });
    }
  }

  const options: Option[][] = [];
  const slotValues: number[][] = [];
  const repeatCap: number[] = [];
  jobs.forEach((job) => {
    const out: Option[] = [];
    let cap = 0;
    if (job.team) {
      let bestBase = 0;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          for (let c = b + 1; c < n; c++) {
            const members = [applicants[a], applicants[b], applicants[c]].filter((m) => m !== undefined);
            const base = earnedFor(job.pay, ratingFor(shortfallFor(combinedSkills(members, job), job)));
            const gain = Math.max(0, base + bonusOf(a, b) + bonusOf(a, c) + bonusOf(b, c));
            if (base <= 0 && gain <= 0) continue;
            const mask = (1 << a) | (1 << b) | (1 << c);
            out.push({ mask, hired: base > 0 ? mask : 0, gain, hires: base > 0 ? TEAM_SIZE : 0 });
            bestBase = Math.max(bestBase, base);
            if (base <= 0) cap = Math.max(cap, gain);
          }
        }
      }
      slotValues.push(bestBase > 0 ? [bestBase / TEAM_SIZE, bestBase / TEAM_SIZE, bestBase / TEAM_SIZE] : []);
    } else {
      const row = applicants.map((a) => earnedFor(job.pay, ratingFor(shortfallFor(combinedSkills([a], job), job))));
      for (let x = 0; x < n; x++) {
        const gx = row[x] ?? 0;
        if (gx > 0) out.push({ mask: 1 << x, hired: 1 << x, gain: gx, hires: 1 });
        if (job.slots < 2) continue;
        for (let y = x + 1; y < n; y++) {
          const gy = row[y] ?? 0;
          const gain = Math.max(0, gx + gy + bonusOf(x, y));
          const hired = (gx > 0 ? 1 << x : 0) | (gy > 0 ? 1 << y : 0);
          const hires = (gx > 0 ? 1 : 0) + (gy > 0 ? 1 : 0);
          // A rejected partner must add pay; two rejected must pay at all.
          if (hires < 2 && gain <= gx + gy) continue;
          out.push({ mask: (1 << x) | (1 << y), hired, gain, hires });
          if (hires === 0) cap = Math.max(cap, gain);
        }
      }
      slotValues.push(
        row
          .filter((g) => g > 0)
          .sort((p, q) => q - p)
          .slice(0, job.slots)
      );
    }
    options.push(out.sort((p, q) => q.gain - p.gain || p.hires - q.hires || p.mask - q.mask));
    repeatCap.push(cap);
  });
  return { options, slotValues, plusPairs, repeatCap };
};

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

/** `work`: next states the solver built (0 for the greedy player); see solvePlanWithin. */
export type SolveResult = { score: number; plan: Assignment[]; work: number };

/**
 * A simple greedy player with full knowledge (quality gate only). Each hour,
 * after walk-ins arrive and rejected applicants return, each open post in
 * puzzle (arrival) order takes the best-paying send it can make from the free
 * applicants (see payTables for the sends considered: it fills a second slot
 * with anyone who gets hired, never sends a rejection that adds no pay, and
 * knows the chemistry rules). Ties go to fewer hires, then queue order.
 */
export const greedyPlay = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[] = []
): SolveResult => {
  const applicants = [...workers, ...walkIns];
  const { options } = payTables(applicants, jobs, chemistry);
  let free = 0;
  workers.forEach((_, i) => {
    free |= 1 << i;
  });
  let queued = 0;
  const pulls = new Array<number>(HOURS_PER_SHIFT + 4).fill(0);
  const returns = new Array<number>(HOURS_PER_SHIFT + 4).fill(0);
  const done = jobs.map(() => false);
  const plan: Assignment[] = [];
  let score = 0;
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    free |= returns[hour] ?? 0;
    const arriving = Math.min(pulls[hour] ?? 0, walkIns.length - queued);
    for (let k = 0; k < arriving; k++) free |= 1 << (workers.length + queued + k);
    queued += arriving;
    jobs.forEach((job, j) => {
      if (done[j] === true) return;
      if (hour < job.arrives || hour >= job.arrives + job.patience) return;
      const option = (options[j] ?? []).find((o) => (o.mask & ~free) === 0);
      if (option === undefined) return;
      free &= ~option.mask;
      done[j] = true;
      score += option.gain;
      const end = hour + job.duration;
      if (end < HOURS_PER_SHIFT) {
        pulls[end] = (pulls[end] ?? 0) + option.hires;
        returns[end] = (returns[end] ?? 0) | (option.mask & ~option.hired);
      }
      plan.push({ jobId: job.id, workerIds: idsOf(applicants, option.mask), hour });
    });
  }
  return { score, plan, work: 0 };
};

/** The greedy player's sends (see greedyPlay). */
export const greedyPlan = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[] = []
): Assignment[] => greedyPlay(workers, walkIns, jobs, chemistry).plan;

/** The greedy player's score (see greedyPlay). */
export const greedyScore = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[] = []
): number => greedyPlay(workers, walkIns, jobs, chemistry).score;

// ---------------------------------------------------------------------------
// Exact solver
// ---------------------------------------------------------------------------

const MAX_SOLVER_JOBS = 24;
const MAX_SOLVER_APPLICANTS = 20;

/**
 * Exact best score with full knowledge (S1), chemistry included, with a plan
 * that reaches it.
 *
 * It only makes the sends listed by payTables (everything else is dominated).
 * A hired applicant leaves for good; a rejected one (only ever sent for a
 * chemistry bonus) is back when the interview ends. A state at the start of
 * an hour, after that hour's walk-ins and returns, is: the hour, the posts
 * still to decide, how many walk-ins have come (W2 takes them in queue
 * order), how many hires end in each of the next two hours (each pulls one
 * walk-in while the queue lasts; which pull gets which walk-in does not
 * matter, they arrive together), the applicants free in the lobby, and those
 * coming back in one and in two hours. Values are memoized exactly.
 *
 * Applicants who are in no worthwhile send on any post still reachable never
 * matter again, and posts no remaining applicant has a worthwhile send on
 * are as good as gone: both are dropped so equivalent states merge.
 *
 * Inside an hour it builds every set of disjoint sends on the open posts
 * (each open post gets a send or waits / expires), post by post, merging
 * sets that lead to the same next state (same applicants left, posts sent
 * to, pulls and returns) and keeping the best-paying one. Branch and bound
 * over the next states, most promising first: it stops when pay so far plus
 * an upper bound on the rest cannot beat the best already found, so each
 * state's value stays exact. The bound: every hire uses a different applicant, so hired pay is
 * at most the best slot values of the posts still reachable, one per
 * applicant who could still be hired (in the lobby, coming back, or still
 * queued); chemistry adds at most each reachable post's best bonus.
 */
export const solvePlan = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[] = []
): SolveResult => solve(workers, walkIns, jobs, chemistry, Infinity);

/** Thrown inside the solver when it has done more work than allowed. */
class WorkLimitError extends Error {}

/**
 * solvePlan, giving up (null) once the search has built more than
 * `workLimit` next states. The count is deterministic (no clock), so the
 * same inputs always give up at the same point. Generation uses it to skip
 * candidates that are too expensive to solve exactly.
 */
export const solvePlanWithin = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[],
  workLimit: number
): SolveResult | null => {
  try {
    return solve(workers, walkIns, jobs, chemistry, workLimit);
  } catch (error) {
    if (error instanceof WorkLimitError) return null;
    throw error;
  }
};

const solve = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[],
  workLimit: number
): SolveResult => {
  let work = 0;
  const applicants = [...workers, ...walkIns];
  const lobby = workers.length;
  const queue = walkIns.length;
  const jobCount = jobs.length;
  if (jobCount > MAX_SOLVER_JOBS) throw new Error(`solvePerfect supports at most ${MAX_SOLVER_JOBS} posts`);
  if (applicants.length > MAX_SOLVER_APPLICANTS) {
    throw new Error(`solvePerfect supports at most ${MAX_SOLVER_APPLICANTS} applicants`);
  }
  if (jobCount === 0 || lobby === 0) return { score: 0, plan: [], work: 0 };

  const tables = payTables(applicants, jobs, chemistry);
  const { options } = tables;
  // usefulOn[a]: posts on which applicant a is part of a worthwhile send.
  const usefulOn = applicants.map((_, a) => {
    let posts = 0;
    options.forEach((list, j) => {
      if (list.some((o) => (o.mask & (1 << a)) !== 0)) posts |= 1 << j;
    });
    return posts;
  });
  // futureUseful[k]: posts some applicant at queue position k or later is useful on.
  const futureUseful = new Array<number>(applicants.length + 1).fill(0);
  for (let a = applicants.length - 1; a >= 0; a--) futureUseful[a] = (futureUseful[a + 1] ?? 0) | (usefulOn[a] ?? 0);
  const durations = jobs.map((job) => job.duration);
  const lastHour = jobs.map((job) => Math.min(HOURS_PER_SHIFT - 1, job.arrives + job.patience - 1));

  // openAt[h]: posts that can be sent to at hour h and have a worthwhile send.
  // goneAt[h]: posts whose window closed before hour h.
  const openAt: number[] = [];
  const goneAt: number[] = [];
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    let open = 0;
    let gone = 0;
    jobs.forEach((job, j) => {
      if ((options[j]?.length ?? 0) === 0) return;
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

  // Bound tables: slot values of every post best first; chemistry tables.
  const slotValues: { j: number; value: number }[] = [];
  tables.slotValues.forEach((values, j) => {
    for (const value of values) slotValues.push({ j, value });
  });
  slotValues.sort((x, y) => y.value - x.value);
  const repeatPosts: { j: number; cap: number }[] = [];
  tables.repeatCap.forEach((cap, j) => {
    if (cap > 0) repeatPosts.push({ j, cap });
  });
  const { plusPairs } = tables;
  /**
   * Upper bound on the pay still to come. `remaining`: posts still
   * reachable. `capacity`: applicants who could still be hired. `around`:
   * those applicants (in the lobby, coming back, or still queued).
   * Hired pay: every hire uses a different applicant, so at most the best
   * `capacity` slot values of the remaining posts. Chemistry: a pair with a
   * positive rule collects it at most once in a send where one of them is
   * hired (then one is gone); sends with nobody hired pay at most each
   * remaining post's repeatCap.
   */
  const boundOf = (remaining: number, capacity: number, around: number): number => {
    let total = 0;
    let left = capacity;
    for (const { j, value } of slotValues) {
      if (left <= 0) break;
      if ((remaining & (1 << j)) === 0) continue;
      total += value;
      left--;
    }
    for (const { mask, plus } of plusPairs) {
      if ((mask & ~around) === 0) total += plus;
    }
    for (const { j, cap } of repeatPosts) {
      if ((remaining & (1 << j)) !== 0) total += cap;
    }
    return total;
  };

  // Pending pulls never exceed the lobby size (present + pending <= lobby).
  const radix = lobby + 1;
  const numericKeys =
    HOURS_PER_SHIFT * 2 ** jobCount * (queue + 1) * radix * radix * 2 ** applicants.length <
    Number.MAX_SAFE_INTEGER;

  type State = {
    hour: number;
    mask: number;
    reachable: number;
    queued: number;
    p1: number;
    p2: number;
    /** Free in the lobby now. */
    present: number;
    /** Coming back (rejected) in one hour, in two hours. */
    b1: number;
    b2: number;
  };

  /**
   * The state at the start of `hour`: returns (b0) and the walk-ins due now
   * (p0) arrive; pending pulls are capped by what is left in the queue; dead
   * applicants and posts are dropped.
   */
  const enter = (
    hour: number,
    handled: number,
    queued: number,
    p0: number,
    p1: number,
    p2: number,
    present: number,
    b0: number,
    b1: number,
    b2: number
  ): State | null => {
    if (hour >= HOURS_PER_SHIFT) return null;
    present |= b0;
    const arriving = Math.min(p0, queue - queued);
    for (let k = 0; k < arriving; k++) present |= 1 << (lobby + queued + k);
    queued += arriving;
    const c1 = Math.min(p1, queue - queued);
    const c2 = Math.min(p2, queue - queued - c1);
    let earnable = 0;
    for (let rest = present | b1 | b2; rest !== 0; rest &= rest - 1) earnable |= usefulOn[lowestBitIndex(rest)] ?? 0;
    earnable &= futureAt[hour] ?? 0;
    // Nobody here or coming back has a worthwhile send left, and nobody is on the way.
    if (earnable === 0 && c1 + c2 === 0) return null;
    // Any hire (or a pending one) can bring the rest of the queue.
    earnable |= futureUseful[lobby + queued] ?? 0;
    const mask = handled | (goneAt[hour] ?? 0) | ((futureAt[hour] ?? 0) & ~earnable);
    const reachable = (futureAt[hour] ?? 0) & ~mask;
    if (reachable === 0) return null;
    for (let rest = present | b1 | b2; rest !== 0; rest &= rest - 1) {
      const a = lowestBitIndex(rest);
      if (((usefulOn[a] ?? 0) & reachable) !== 0) continue;
      present &= ~(1 << a);
      b1 &= ~(1 << a);
      b2 &= ~(1 << a);
    }
    return { hour, mask, reachable, queued, p1: c1, p2: c2, present, b1, b2 };
  };

  const keyOf = (s: State): number | string => {
    if (!numericKeys || (s.b1 | s.b2) !== 0) {
      return `${s.hour}|${s.reachable}|${s.queued}|${s.p1}|${s.p2}|${s.present}|${s.b1}|${s.b2}`;
    }
    let key = s.hour * 2 ** jobCount + s.reachable;
    key = key * (queue + 1) + s.queued;
    key = (key * radix + s.p1) * radix + s.p2;
    return key * 2 ** applicants.length + s.present;
  };

  type Placement = { j: number; option: Option };
  const memo = new Map<number | string, number>();
  const choices = new Map<number | string, Placement[]>();

  /**
   * A set of sends made so far within one hour. Two sets that leave the same
   * applicants free, the same posts sent to, the same pulls and the same
   * returns lead to the same next state, so only the best-paying one is kept.
   */
  type Node = {
    free: number;
    /** Posts sent to this hour (post bits). */
    placed: number;
    gain: number;
    /** Hires made this hour ending in 1, 2, 3 hours (walk-in pulls). */
    e1: number;
    e2: number;
    e3: number;
    /** Applicants rejected this hour, back in 1, 2, 3 hours. */
    r1: number;
    r2: number;
    r3: number;
    /** gain + an upper bound on everything after this node. */
    potential: number;
    parent: Node | null;
    last: Placement | null;
  };
  const nodeKeysNumeric = 2 ** (applicants.length + jobCount) * radix ** 3 < Number.MAX_SAFE_INTEGER;
  const nodeKey = (n: Node): number | string => {
    if (!nodeKeysNumeric || (n.r1 | n.r2 | n.r3) !== 0) {
      return `${n.free}|${n.placed}|${n.e1}|${n.e2}|${n.e3}|${n.r1}|${n.r2}|${n.r3}`;
    }
    return ((n.free * 2 ** jobCount + n.placed) * radix + n.e1) * radix * radix + n.e2 * radix + n.e3;
  };
  const childOf = (node: Node, j: number, option: Option, duration: number, inShift: boolean): Node => {
    const pulls = inShift ? option.hires : 0;
    const back = inShift ? option.mask & ~option.hired : 0;
    return {
      free: node.free & ~option.mask,
      placed: node.placed | (1 << j),
      gain: node.gain + option.gain,
      e1: node.e1 + (duration === 1 ? pulls : 0),
      e2: node.e2 + (duration === 2 ? pulls : 0),
      e3: node.e3 + (duration === 3 ? pulls : 0),
      r1: node.r1 | (duration === 1 ? back : 0),
      r2: node.r2 | (duration === 2 ? back : 0),
      r3: node.r3 | (duration === 3 ? back : 0),
      potential: 0,
      parent: node,
      last: { j, option },
    };
  };

  const valueOf = (s: State | null): number => {
    if (s === null) return 0;
    const key = keyOf(s);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const { hour, mask, queued } = s;
    const queueLeft = queue - queued;
    // Applicants not free now who could still be hired: coming back, or queued.
    const waiting = s.b1 | s.b2 | (queueLeft <= 0 ? 0 : (2 ** queueLeft - 1) * 2 ** (lobby + queued));
    const waitingCount = bitCount(waiting);
    /** Sets node.potential given the open posts decided so far that expire this hour. */
    const rate = (node: Node, expired: number): number => {
      const here = node.free | node.r1 | node.r2 | node.r3;
      node.potential =
        node.gain + boundOf(s.reachable & ~(node.placed | expired), bitCount(here) + waitingCount, here | waiting);
      return node.potential;
    };
    const nextOf = (node: Node): State | null =>
      enter(
        hour + 1,
        mask | node.placed,
        queued,
        s.p1 + node.e1,
        s.p2 + node.e2,
        node.e3,
        node.free,
        s.b1 | node.r1,
        s.b2 | node.r2,
        node.r3
      );

    // The open posts, each with the sends its free applicants allow.
    type Open = { j: number; duration: number; inShift: boolean; list: Option[] };
    const open: Open[] = [];
    let expiring = 0;
    for (let rest = (openAt[hour] ?? 0) & ~mask; rest !== 0; rest &= rest - 1) {
      const j = lowestBitIndex(rest);
      if ((lastHour[j] ?? 0) <= hour) expiring |= 1 << j;
      const list = (options[j] ?? []).filter((o) => (o.mask & ~s.present) === 0);
      if (list.length === 0) continue;
      const duration = durations[j] ?? 1;
      open.push({ j, duration, inShift: hour + duration < HOURS_PER_SHIFT, list });
    }

    const root: Node = {
      free: s.present,
      placed: 0,
      gain: 0,
      e1: 0,
      e2: 0,
      e3: 0,
      r1: 0,
      r2: 0,
      r3: 0,
      potential: 0,
      parent: null,
      last: null,
    };
    // Seed: the greedy set of sends (each post in turn takes its best send).
    // Its exact value lets the search below drop weak sets as it builds them.
    let seed = root;
    for (const { j, duration, inShift, list } of open) {
      const free = seed.free;
      const option = list.find((o) => (o.mask & ~free) === 0);
      if (option !== undefined) seed = childOf(seed, j, option, duration, inShift);
    }
    let best = seed.gain + valueOf(nextOf(seed));
    let bestNode: Node = seed;

    // One layer per open post: every node either leaves the post waiting or
    // makes one of its sends; nodes with the same key merge (best pay wins).
    // A node whose pay plus the bound on the rest cannot beat `best` is dropped.
    let layer: Node[] = [root];
    let decided = 0;
    for (const { j, duration, inShift, list } of open) {
      decided |= 1 << j;
      const expired = expiring & decided;
      const next = new Map<number | string, Node>();
      for (const node of layer) {
        // Leaving the post waiting keeps the node (its key is unique in the layer).
        if (rate(node, expired) > best) next.set(nodeKey(node), node);
        for (const option of list) {
          if ((option.mask & ~node.free) !== 0) continue;
          const child = childOf(node, j, option, duration, inShift);
          work++;
          if (rate(child, expired) <= best) continue;
          const childKey = nodeKey(child);
          const existing = next.get(childKey);
          if (existing === undefined || child.gain > existing.gain) next.set(childKey, child);
        }
      }
      layer = [...next.values()];
    }
    if (work > workLimit) throw new WorkLimitError();

    // Each node left is one distinct next state. Try them most promising
    // first; stop when the potential cannot beat the best found, so the
    // state's value stays exact.
    for (const node of layer) rate(node, expiring);
    layer.sort((x, y) => y.potential - x.potential || y.gain - x.gain);
    for (const node of layer) {
      if (node.potential <= best) break;
      const value = node.gain + valueOf(nextOf(node));
      if (value > best) {
        best = value;
        bestNode = node;
      }
    }
    const bestChoice: Placement[] = [];
    for (let node: Node | null = bestNode; node !== null; node = node.parent) {
      if (node.last !== null) bestChoice.push(node.last);
    }
    memo.set(key, best);
    choices.set(key, bestChoice.reverse());
    return best;
  };

  /** The state after `chosen` sends at state `s` (plan replay). */
  const after = (s: State, chosen: readonly Placement[]): State | null => {
    let free = s.present;
    let placed = 0;
    const pulls = [0, 0, 0, 0];
    const back = [0, 0, 0, 0];
    for (const { j, option } of chosen) {
      const duration = durations[j] ?? 1;
      free &= ~option.mask;
      placed |= 1 << j;
      if (s.hour + duration < HOURS_PER_SHIFT) {
        pulls[duration] = (pulls[duration] ?? 0) + option.hires;
        back[duration] = (back[duration] ?? 0) | (option.mask & ~option.hired);
      }
    }
    return enter(
      s.hour + 1,
      s.mask | placed,
      s.queued,
      s.p1 + (pulls[1] ?? 0),
      s.p2 + (pulls[2] ?? 0),
      pulls[3] ?? 0,
      free,
      s.b1 | (back[1] ?? 0),
      s.b2 | (back[2] ?? 0),
      back[3] ?? 0
    );
  };

  const start = enter(0, 0, 0, 0, 0, 0, (1 << lobby) - 1, 0, 0, 0);
  const score = valueOf(start);

  // Replay the stored choices to get a plan that reaches the score.
  const plan: Assignment[] = [];
  let state = start;
  while (state !== null) {
    const s: State = state;
    const chosen = choices.get(keyOf(s)) ?? [];
    for (const { j, option } of chosen) {
      const job = jobs[j];
      if (job !== undefined) plan.push({ jobId: job.id, workerIds: idsOf(applicants, option.mask), hour: s.hour });
    }
    state = after(s, chosen);
  }
  return { score, plan, work };
};

/** Exact best possible score (S1), chemistry included. See solvePlan. */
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
  /** Sum of maxPayOf over the posts (chemistry bonuses not counted). */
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
  const greedy = greedyScore(puzzle.workers, puzzle.walkIns, puzzle.jobs, puzzle.chemistry);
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

/** Normal posts dealt a day; every gate candidate picks its posts from them. */
export const NORMAL_HAND_SIZE = MAX_POSTS_PER_SHIFT - 1;
/**
 * A normal post dealt on day D is not dealt again on D+1 .. D+gap. The gap
 * is REPEAT_GAP_DAYS (3, as v3) when the pool is big enough for it: 4 days
 * of 13 posts without a repeat need 52. A smaller pool (the spec's minimum
 * is 45) gets SMALL_POOL_REPEAT_GAP_DAYS (2).
 */
export const REPEAT_GAP_DAYS = 3;
export const SMALL_POOL_REPEAT_GAP_DAYS = 2;
/** The repeat gap for a normal-post pool of this size. */
export const repeatGapFor = (poolSize: number): number =>
  poolSize >= (REPEAT_GAP_DAYS + 1) * NORMAL_HAND_SIZE ? REPEAT_GAP_DAYS : SMALL_POOL_REPEAT_GAP_DAYS;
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
  const normal = new Deck('post', posts, repeatGapFor(posts.length));
  const team = new Deck('team', teamPosts, TEAM_REPEAT_GAP_DAYS);
  const target = utcMillis(day);
  const epoch = utcMillis(DEAL_EPOCH);
  let hand: DealtHand = { posts: [], teamPosts: [] };
  for (let at = Math.min(epoch, target); at <= target; at += MS_PER_DAY) {
    hand = { posts: normal.deal(NORMAL_HAND_SIZE), teamPosts: team.deal(1) };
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

/**
 * `chemistry`: whether the day's puzzle carries chemistry rules. Defaults to
 * CHEMISTRY_ENABLED; tests pass it to cover both without touching the flag.
 */
export type GenerationOptions = { chemistry?: boolean };

/**
 * The rules frozen into a day's puzzle: none when chemistry is off, else the
 * content rules whose two traits both occur among the day's applicants.
 */
const dayChemistry = (
  enabled: boolean,
  content: ContentPack,
  applicants: readonly ShiftWorker[]
): ChemistryRule[] => {
  if (!enabled) return [];
  const traits = new Set(applicants.map((w) => w.quirk.id));
  return content.chemistry.filter((rule) => traits.has(rule.a) && traits.has(rule.b)).map((rule) => ({ ...rule }));
};

/** One generation attempt for a given salt, with no quality gate. */
export const generateCandidate = (
  day: string,
  salt: number,
  mods: DayModifiers,
  content: ContentPack,
  options: GenerationOptions = {},
  hand: DealtHand = dealHand(day, content.posts, content.teamPosts)
): Puzzle => {
  checkContent(content);
  const rng = mulberry32(hashString(`${day}:${salt}`));
  const regulars = buildRegulars(day, mods, content);
  const generated = buildGenerated(rng, regulars, content);
  const workers = [...regulars, ...generated.slice(0, LOBBY_SIZE - REGULARS_PER_SHIFT)];
  const walkIns = generated.slice(LOBBY_SIZE - REGULARS_PER_SHIFT);
  const jobs = pickPosts(rng, hand);
  const chemistry = dayChemistry(options.chemistry ?? CHEMISTRY_ENABLED, content, [...workers, ...walkIns]);
  return {
    day,
    shiftNumber: shiftNumberFor(day),
    workers,
    walkIns,
    jobs,
    chemistry,
    perfectScore: solvePerfect(workers, walkIns, jobs, chemistry),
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
  content: ContentPack,
  options: GenerationOptions = {}
): GenerationReport => {
  let best: GenerationReport | null = null;
  let tries = 0;
  const hand = dealHand(day, content.posts, content.teamPosts);
  while (tries < MAX_GENERATION_TRIES && (best === null || !best.passed)) {
    const salt = tries;
    tries++;
    const puzzle = generateCandidate(day, salt, mods, content, options, hand);
    const stats = gateStats(puzzle);
    if (best === null || stats.penalty < best.stats.penalty) {
      best = { puzzle, salt, tries, passed: stats.penalty <= 0, stats };
    }
  }
  if (best === null) throw new Error('MAX_GENERATION_TRIES must be at least 1');
  return { ...best, tries };
};

/**
 * All generation logic. Deterministic in (day, mods, content, options). See
 * generateReport for the retry rule. Throws on content too small for a shift.
 * puzzle.chemistry is filled only when chemistry is on (options.chemistry,
 * defaulting to CHEMISTRY_ENABLED).
 */
export const generatePuzzleFrom = (
  day: string,
  mods: DayModifiers,
  content: ContentPack,
  options: GenerationOptions = {}
): Puzzle => generateReport(day, mods, content, options).puzzle;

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
