// Pure game engine. No Devvit imports. Used by client and server.
// v4 "Now Hiring" (recruiter theme): docs/RECRUITER_SPEC.md is the rule book
// (R1-R6 rules, W1-W3 walk-ins, C1 chemistry, S1-S2 scoring).
// Chemistry: generation freezes the day's rules into puzzle.chemistry (only
// when CHEMISTRY_ENABLED); everything else reads puzzle.chemistry only.
// NOTE: relative imports inside src/shared must keep the explicit `.ts`
// extension so `node --test` can load these files directly.
import { gradeFor } from './career.ts';
import { CHEMISTRY_ENABLED, GAME_NAME } from './config.ts';
import { CONTENT } from './content/index.ts';
import { NO_REPLY_LINES } from './content/noReply.ts';
import { hashString, mulberry32, randomInt, shuffled, weightedIndex } from './rng.ts';
import type { Rng } from './rng.ts';
import type {
  CharacterDef,
  ApplicantState,
  Assignment,
  ChemistryHit,
  ChemistryRule,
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
 * real one as CONTENT). `characters` is the cast, grouped by top skill.
 */
export type ContentPack = {
  characters: Record<Skill, CharacterDef[]>;
  traits: TraitDef[];
  regulars: RegularDef[];
  posts: JobDef[];
  teamPosts: JobDef[];
  /** Big Tech posts (tier 'big'). A pack without any deals none. */
  bigPosts?: JobDef[];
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
/** Arrivals per hour are capped; hour 0 always gets exactly FIRST_HOUR_POSTS. */
export const MAX_ARRIVALS_PER_HOUR = 2;
export const MAX_GENERATION_TRIES = 16;
/** R2: a character's skills are 1-5 and sum to this. */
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

/**
 * R3 fit: how much of what the post needs these skills cover, as a whole
 * percentage: round(100 * sum of min(skill, need) / sum of needs) over the
 * needed skills. Skill above a need does not make up for a gap elsewhere.
 * 100 when the post needs nothing.
 */
export const fitFor = (skills: Record<Skill, number>, job: JobDef): number => {
  let needed = 0;
  let met = 0;
  for (const skill of SKILLS) {
    const need = job.needs[skill];
    if (need === undefined) continue;
    needed += need;
    met += Math.min(Math.max(0, skills[skill]), need);
  }
  return needed > 0 ? Math.round((100 * met) / needed) : 100;
};

/**
 * The seed of a post's rolls for a day. It comes from the day and the post id
 * alone (its own hash, not the day's generation stream), so adding it changes
 * nothing else about the day.
 */
export const rollSeedFor = (day: string, jobId: string): number => hashString(`roll:${day}:${jobId}`);

/**
 * R3 roll: a whole number 0-99 for these applicants on this post, from the
 * post's seed and the sorted applicant ids. The same send rolls the same
 * number for every player, every time. A post without a seed (hand-built in
 * tests and previews) falls back to one from its id.
 */
export const rollFor = (job: ShiftJob, workerIds: readonly string[]): number => {
  const seed = job.roll ?? hashString(`roll:${job.id}`);
  return Math.floor(mulberry32(hashString(`${seed}:${teamKey(workerIds)}`))() * 100);
};

/**
 * R3 ghosting: a rejection whose roll missed by a wide margin gets no email
 * at all. The rejected rolls run from `fit` to 99; the top quarter of that
 * range ghosts (4 x (roll - fit) >= 3 x (100 - fit)), so about one rejection
 * in four is a ghosting at any fit. Decided by the roll alone, so the same
 * send ghosts for every player. A ghosting pays like any rejection (0); only
 * the trait stays hidden, since nobody said why.
 */
export const ghostedFor = (fit: number, roll: number): boolean =>
  roll >= fit && 4 * (roll - fit) >= 3 * (100 - fit);

/** What became of one judged send: its fit, its roll, the rating and whether it was a ghosting. */
export type SendOutcome = { fit: number; roll: number; rating: WorkedRating; ghosted: boolean };

/**
 * R3: the one place a send is decided. `members` are judged together (one
 * applicant on a normal post, all three on the team post). The fit % is the
 * chance of a hire: hired when the roll is below the fit, so 100 always
 * hires and 0 never does. 'great' = hired at 100% fit, 'ok' = hired on a
 * roll below 100%, 'rejected' otherwise. Scoring and the solver's pay tables
 * all come through here, so the perfect score is the best shift under the
 * day's luck.
 */
export const outcomeFor = (members: readonly ShiftWorker[], job: ShiftJob): SendOutcome => {
  const fit = fitFor(combinedSkills(members, job), job);
  const roll = rollFor(
    job,
    members.map((m) => m.id)
  );
  const rating: WorkedRating = roll >= fit ? 'rejected' : fit >= 100 ? 'great' : 'ok';
  return { fit, roll, rating, ghosted: ghostedFor(fit, roll) };
};

export const isHired = (rating: Rating): boolean => rating === 'great' || rating === 'ok';

/** R3: a hire ('great' or 'ok') pays the full fee; rejected and missed pay 0. */
export const earnedFor = (pay: number, rating: Rating): number => (isHired(rating) ? pay : 0);

/**
 * S1: 3 stars from this share of perfect, in percent; then 2, then 1. Perfect
 * is the best shift with the day's luck known, so nobody is expected to reach
 * it: the shares are set so that a sensible player who cannot see the luck
 * (sensible.ts) averages about 2 stars over 60 days (2.02 with chemistry on
 * and 2.12 off before Big Tech posts; 1.77 and 1.93 with them, as the perfect
 * plan nearly always lands that fee; at 2 posts an hour with 2 at 9am, the
 * 2-star share went from 75 to 70: 1.85 and 1.93; see the balance report).
 */
export const STAR_SHARES = [90, 70, 50] as const;

/** S1 stars for a score against the perfect score (see STAR_SHARES). 0 when perfect is 0. */
export const starsFor = (score: number, perfectScore: number): 0 | 1 | 2 | 3 => {
  if (perfectScore <= 0) return 0;
  // Whole-number comparison of score / perfectScore against the shares.
  if (score * 100 >= perfectScore * STAR_SHARES[0]) return 3;
  if (score * 100 >= perfectScore * STAR_SHARES[1]) return 2;
  if (score * 100 >= perfectScore * STAR_SHARES[2]) return 1;
  return 0;
};

/** True for a Big Tech post (JobDef.tier 'big'); a post without a tier is normal. */
export const isBigTech = (job: Pick<JobDef, 'tier'>): boolean => job.tier === 'big';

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

/** One accepted send and its (already decided) outcomes, one per member. */
type Send = {
  assignment: Assignment;
  job: ShiftJob;
  jobIndex: number;
  members: ShiftWorker[];
  end: number;
  ratings: WorkedRating[];
  /** Fit and roll behind each rating (the team post: the same for all three). */
  judged: SendOutcome[];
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

/**
 * R3/R4: each member's outcome for a send. The team post is judged once, all
 * three together; on a normal post each applicant is judged alone, so who
 * else was sent never changes an applicant's roll.
 */
const outcomesFor = (members: readonly ShiftWorker[], job: ShiftJob): SendOutcome[] => {
  if (job.team) {
    const outcome = outcomeFor(members, job);
    return members.map(() => outcome);
  }
  return members.map((m) => outcomeFor([m], job));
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
        } else if (seat.knownAt === undefined && send.judged[i]?.ghosted !== true) {
          // A ghosting comes back without a word: the trait stays hidden.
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
      const judged = outcomesFor(members, job);
      sends.push({
        assignment: next,
        job,
        jobIndex: jobIndex.get(job.id) ?? 0,
        members,
        end,
        ratings: judged.map((o) => o.rating),
        judged,
      });
    }
  }
  return { sends, seats, problem: null };
};

/** {worker} is the first name given, {team} every name (spec content rules). */
const fillLine = (template: string, worker: string, team: string): string =>
  template.split('{worker}').join(worker).split('{team}').join(team);

/** The "no reply" line of a ghosting: fixed per post and applicant. */
export const noReplyLine = (jobId: string, workerId: string): string =>
  NO_REPLY_LINES[hashString(`ghost:${jobId}:${workerId}`) % NO_REPLY_LINES.length] ?? 'No reply.';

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
    const judged = send.judged[i];
    const ghosted = judged?.ghosted === true;
    const line = isHired(rating)
      ? fillLine(rating === 'great' ? job.lines.great : job.lines.ok, job.team ? lead : member.name, team)
      : ghosted
        ? fillLine(noReplyLine(job.id, member.id), job.team ? lead : member.name, team)
        : fillLine(member.quirk.feedback, member.name, team);
    return {
      workerId: member.id,
      rating,
      earned,
      line,
      fit: judged?.fit ?? 0,
      roll: judged?.roll ?? 0,
      ghosted,
    };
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
 * post's earned for it (chemistry included, never below 0), `base` = the
 * hired applicants' pay before chemistry.
 */
type Option = { mask: number; hired: number; gain: number; hires: number; base: number };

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
   * Pairs of applicants with a positive rule between them (`plus` = the sum
   * of their positive bonuses), for the solver's chemistry bound.
   */
  plusPairs: { mask: number; plus: number }[];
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
  jobs.forEach((job) => {
    const out: Option[] = [];
    if (job.team) {
      let bestBase = 0;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          for (let c = b + 1; c < n; c++) {
            const members = [applicants[a], applicants[b], applicants[c]].filter((m) => m !== undefined);
            const base = earnedFor(job.pay, outcomeFor(members, job).rating);
            const gain = Math.max(0, base + bonusOf(a, b) + bonusOf(a, c) + bonusOf(b, c));
            if (base <= 0 && gain <= 0) continue;
            const mask = (1 << a) | (1 << b) | (1 << c);
            out.push({ mask, hired: base > 0 ? mask : 0, gain, hires: base > 0 ? TEAM_SIZE : 0, base });
            bestBase = Math.max(bestBase, base);
          }
        }
      }
      slotValues.push(bestBase > 0 ? [bestBase / TEAM_SIZE, bestBase / TEAM_SIZE, bestBase / TEAM_SIZE] : []);
    } else {
      const row = applicants.map((a) => earnedFor(job.pay, outcomeFor([a], job).rating));
      for (let x = 0; x < n; x++) {
        const gx = row[x] ?? 0;
        if (gx > 0) out.push({ mask: 1 << x, hired: 1 << x, gain: gx, hires: 1, base: gx });
        if (job.slots < 2) continue;
        for (let y = x + 1; y < n; y++) {
          const gy = row[y] ?? 0;
          const gain = Math.max(0, gx + gy + bonusOf(x, y));
          const hired = (gx > 0 ? 1 << x : 0) | (gy > 0 ? 1 << y : 0);
          const hires = (gx > 0 ? 1 : 0) + (gy > 0 ? 1 : 0);
          // A rejected partner must add pay; two rejected must pay at all.
          if (hires < 2 && gain <= gx + gy) continue;
          out.push({ mask: (1 << x) | (1 << y), hired, gain, hires, base: gx + gy });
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
  });
  return { options, slotValues, plusPairs };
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

/** `work`: sets of sends the solver built (0 for the greedy player). */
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
  return greedyOn(applicants, workers.length, jobs, payTables(applicants, jobs, chemistry).options);
};

/** greedyPlay on ready-made pay tables. `lobby`: how many applicants start in the lobby. */
const greedyOn = (
  applicants: readonly ShiftWorker[],
  lobby: number,
  jobs: readonly ShiftJob[],
  options: readonly Option[][]
): SolveResult => {
  const queue = applicants.length - lobby;
  let free = 0;
  for (let i = 0; i < lobby; i++) free |= 1 << i;
  let queued = 0;
  const pulls = new Array<number>(HOURS_PER_SHIFT + 4).fill(0);
  const returns = new Array<number>(HOURS_PER_SHIFT + 4).fill(0);
  const done = jobs.map(() => false);
  const plan: Assignment[] = [];
  let score = 0;
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    free |= returns[hour] ?? 0;
    const arriving = Math.min(pulls[hour] ?? 0, queue - queued);
    for (let k = 0; k < arriving; k++) free |= 1 << (lobby + queued + k);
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
 * that reaches it. `work` counts the sets of sends built (a clock-free
 * measure of effort).
 *
 * Moves. It only makes the sends listed by payTables (everything else is
 * dominated). A hired applicant leaves for good; a rejected one (only ever
 * sent for a chemistry bonus) is back when the interview ends.
 *
 * States. A state at the start of an hour, after that hour's walk-ins and
 * returns, is: the hour, the posts still to decide, how many walk-ins have
 * come (W2 takes them in queue order), how many hires end in each of the
 * next two hours (each pulls one walk-in while the queue lasts; which pull
 * gets which walk-in does not matter, they arrive together), the applicants
 * free in the lobby, and those coming back in one and in two hours.
 * Applicants who are in no worthwhile send on any post still reachable never
 * matter again, and posts no remaining applicant has a worthwhile send on
 * are as good as gone: both are dropped so equivalent states merge.
 *
 * Inside an hour it builds every set of disjoint sends on the open posts
 * (each open post gets a send or waits / expires), post by post, trimming
 * each set to what still matters and merging sets that lead to the same
 * future (best pay wins).
 *
 * Search. Best first over the reached states, by pay so far plus an upper
 * bound on the rest; each state taken is followed to the end of the shift
 * first, so a good whole plan is known early. Anything that cannot beat the
 * best whole plan found is dropped; the search stops when nothing waiting
 * can beat it, so the score is exact. The bound on the rest is the smaller
 * of two bounds on hired pay, plus a bound on chemistry:
 *  - head count: every hire uses a different applicant, so at most the best
 *    slot values of the reachable posts, one per applicant still around;
 *  - seats: the rest of the shift with identities forgotten (seatBound);
 *  - chemistry: see chemistryBound.
 */
export const solvePlan = (
  workers: ShiftWorker[],
  walkIns: ShiftWorker[],
  jobs: ShiftJob[],
  chemistry: readonly ChemistryRule[] = []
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
  // Chemistry bound tables.
  // hiredPairs: pairs with a positive rule, and the posts on which a send
  // holding both hires at least one of them.
  const hiredPairs = tables.plusPairs.map(({ mask, plus }) => {
    let posts = 0;
    options.forEach((list, j) => {
      if (list.some((o) => o.hires > 0 && (o.mask & mask) === mask)) posts |= 1 << j;
    });
    return { mask, plus, posts };
  });
  // idleSends: per post, the sends that hire nobody (they pay by rules only), best first.
  const idleSends: { j: number; sends: Option[] }[] = [];
  options.forEach((list, j) => {
    const sends = list.filter((o) => o.hires === 0);
    if (sends.length > 0) idleSends.push({ j, sends });
  });
  // Head bound tables: per post, who can be hired there and for how much,
  // best first. A normal post: single applicants. The team post: triples,
  // each worth three thirds of its pay.
  const hireable: { mask: number; value: number }[][] = jobs.map((job, j) => {
    const list: { mask: number; value: number }[] = [];
    for (const o of options[j] ?? []) {
      if (job.team && o.hires > 0) list.push({ mask: o.mask, value: o.base / TEAM_SIZE });
      if (!job.team && o.hires === 1 && o.mask === o.hired) list.push({ mask: o.mask, value: o.base });
    }
    return list.sort((x, y) => y.value - x.value);
  });
  const slotCount = jobs.map((job) => job.slots);
  const isTeam = jobs.map((job) => job.team);
  const picked: number[] = [];
  const teamBest = new Map<number, number>();
  /**
   * Upper bound on the hired pay still to come (no chemistry), by head count.
   * `remaining`: posts still reachable from hour `h` on. `capacity`:
   * applicants who could still be hired. Every hire uses a different
   * applicant, so at most the best `capacity` slot values of the remaining
   * posts, where a post's slot values are the best pays of the applicants
   * who can still be sent to it: `now` (free at hour h) for a post closing
   * after this hour, `soon` (in the lobby by hour h + 1 at the latest) for
   * one closing after the next, `later` (anyone still around) otherwise.
   */
  const headBoundAmong = (remaining: number, capacity: number, h: number, now: number, soon: number, later: number): number => {
    picked.length = 0;
    for (let rest = remaining; rest !== 0; rest &= rest - 1) {
      const j = lowestBitIndex(rest);
      const last = lastHour[j] ?? 0;
      const who = last <= h ? now : last === h + 1 ? soon : later;
      const list = hireable[j] ?? [];
      if (isTeam[j] === true) {
        // The best triple among `who` (remembered: the list of triples is long).
        const key = j * 2 ** applicants.length + who;
        let value = teamBest.get(key);
        if (value === undefined) {
          value = 0;
          for (let i = 0; i < list.length; i++) {
            const entry = list[i];
            if (entry === undefined || (entry.mask & ~who) !== 0) continue;
            value = entry.value;
            break;
          }
          teamBest.set(key, value);
        }
        if (value > 0) picked.push(value, value, value);
        continue;
      }
      let left = slotCount[j] ?? 1;
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        if (entry === undefined || (entry.mask & who) === 0) continue;
        picked.push(entry.value);
        if (--left <= 0) break;
      }
    }
    if (picked.length > capacity) {
      picked.sort((x, y) => y - x);
      picked.length = Math.max(0, capacity);
    }
    let total = 0;
    for (const value of picked) total += value;
    return total;
  };
  /** The same bound with every applicant counted as able to take every post (cheaper, looser). */
  const headBound = (remaining: number, capacity: number): number => {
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
  /**
   * Upper bound on what chemistry can still add on top of hired pay.
   * `around`: applicants in the lobby, coming back, or still queued.
   * A send that hires someone adds at most the positive rules between its
   * pairs, and each such pair meets that way at most once (then one of the
   * two is gone), on a remaining post where that can happen. A send that
   * hires nobody pays by rules only and can repeat on other posts (everyone
   * comes back): at most each remaining post's best such send among the
   * applicants around.
   */
  const chemistryBound = (remaining: number, around: number): number => {
    let total = 0;
    for (const { mask, plus, posts } of hiredPairs) {
      if ((mask & ~around) === 0 && (posts & remaining) !== 0) total += plus;
    }
    for (const { j, sends } of idleSends) {
      if ((remaining & (1 << j)) === 0) continue;
      for (const send of sends) {
        if ((send.mask & ~around) !== 0) continue;
        total += send.gain;
        break;
      }
    }
    return total;
  };

  // Seat bound: the shift with identities forgotten. Every applicant counts
  // as a seat that can take any slot at that slot's best pay; only time and
  // head count remain: a post takes seats inside its window, a hire's seat
  // is empty until the interview ends and is then refilled from the queue.
  // fills[j]: the ways to fill post j (seats used, best pay for that many).
  const fills: { seats: number; pay: number }[][] = jobs.map((job, j) => {
    const values = tables.slotValues[j] ?? [];
    if (values.length === 0) return [];
    let pay = 0;
    const out: { seats: number; pay: number }[] = [];
    values.forEach((value, k) => {
      pay += value;
      if (!job.team) out.push({ seats: k + 1, pay });
    });
    // The team post is all or nothing: three seats, the best triple's pay.
    if (job.team) out.push({ seats: TEAM_SIZE, pay: Math.round(pay) });
    return out;
  });
  // newAt[h]: posts (with a worthwhile send) that arrive at hour h.
  const newAt = new Array<number>(HOURS_PER_SHIFT + 1).fill(0);
  jobs.forEach((job, j) => {
    if ((options[j]?.length ?? 0) > 0 && job.arrives >= 0 && job.arrives < HOURS_PER_SHIFT) {
      newAt[job.arrives] = (newAt[job.arrives] ?? 0) | (1 << j);
    }
  });
  const seatMemo = new Map<number, number>();
  const seatRadix = queue + 1;
  const seatSpan = applicants.length + 1;
  /**
   * Most hired pay from the start of hour `h` on, identities forgotten.
   * `avail`: open posts not sent to yet (posts arriving later are all
   * available). `seats`: applicants free now. `n1`-`n3`: hires whose
   * interviews end in 1, 2, 3 hours; each brings a walk-in while the queue
   * (`q` left) lasts. Never below the true best: any real plan is a plan
   * here with the same sends, where each hire pays at most its slot's best.
   */
  const seatBound = (h: number, avail: number, seats: number, n1: number, n2: number, n3: number, q: number): number => {
    if (h >= HOURS_PER_SHIFT) return 0;
    if (n1 > q) n1 = q;
    if (n2 > q - n1) n2 = q - n1;
    if (n3 > q - n1 - n2) n3 = q - n1 - n2;
    if (seats + n1 + n2 + n3 === 0) return 0;
    const key =
      (((((h * 2 ** jobCount + avail) * seatSpan + seats) * seatRadix + n1) * seatRadix + n2) * seatRadix + n3) *
        seatRadix +
      q;
    const cached = seatMemo.get(key);
    if (cached !== undefined) return cached;
    const open: number[] = [];
    for (let rest = avail; rest !== 0; rest &= rest - 1) open.push(lowestBitIndex(rest));
    const arrivingNext = newAt[h + 1] ?? 0;
    let best = 0;
    const go = (k: number, free: number, m1: number, m2: number, m3: number, carry: number, gain: number): void => {
      const j = open[k];
      if (j === undefined) {
        const arriving = Math.min(n1 + m1, q);
        const value = gain + seatBound(h + 1, carry | arrivingNext, free + arriving, n2 + m2, n3 + m3, 0, q - arriving);
        if (value > best) best = value;
        return;
      }
      go(k + 1, free, m1, m2, m3, (lastHour[j] ?? 0) > h ? carry | (1 << j) : carry, gain);
      const duration = durations[j] ?? 1;
      const inShift = h + duration < HOURS_PER_SHIFT;
      for (const fill of fills[j] ?? []) {
        if (fill.seats > free) break;
        const pulls = inShift ? fill.seats : 0;
        go(
          k + 1,
          free - fill.seats,
          m1 + (duration === 1 ? pulls : 0),
          m2 + (duration === 2 ? pulls : 0),
          m3 + (duration === 3 ? pulls : 0),
          carry,
          gain + fill.pay
        );
      }
    };
    go(0, seats, 0, 0, 0, 0, 0);
    seatMemo.set(key, best);
    return best;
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

  /**
   * A set of sends made so far within one hour. Two sets that leave the same
   * applicants free, the same posts sent to, the same pulls and the same
   * returns lead to the same next state, so only the best-paying one is kept.
   */
  type Node = {
    free: number;
    /** Posts sent to this hour, and open posts decided so far that close after it (post bits). */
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
      parent: node,
      last: { j, option },
    };
  };

  /** The next `count` applicants in the queue after `queued` have come (applicant bits). */
  const queueMask = (queued: number, count: number = queue): number => {
    const n = Math.min(count, queue - queued);
    return n <= 0 ? 0 : ((1 << n) - 1) << (lobby + queued);
  };

  /** Upper bound on the pay from state `s` on (see headBound, seatBound, chemistryBound). */
  const stateBound = (s: State): number => {
    const here = s.present | s.b1 | s.b2;
    const hereCount = bitCount(here);
    const queueLeft = queue - s.queued;
    const around = here | queueMask(s.queued);
    // In the lobby by the next hour at the latest: here now, back then, or pulled
    // by a hire ending then (pending, or made this hour by someone free now).
    const soon = s.present | s.b1 | queueMask(s.queued, s.p1 + bitCount(s.present));
    const byHead = headBoundAmong(s.reachable, hereCount + queueLeft, s.hour, s.present, soon, around);
    const bySeat = seatBound(s.hour, s.reachable & (openAt[s.hour] ?? 0), hereCount, s.p1, s.p2, 0, queueLeft);
    return Math.min(byHead, bySeat) + chemistryBound(s.reachable, around);
  };

  /** A state the search has reached, with the best way found to get there. */
  type Reached = {
    state: State;
    /** Most pay collected before this state, over the ways found so far. */
    paid: number;
    /** Upper bound on the pay from this state on. */
    bound: number;
    /** The state before and that hour's sends (a Node chain); null at the start. */
    from: Reached | null;
    via: Node | null;
    /** `paid` when its sends were last tried (-1: never). */
    triedAt: number;
  };
  const reached = new Map<number | string, Reached>();

  // The search front: reached states waiting for their sends to be tried,
  // best first (a binary heap on paid + bound, later hours first on ties so
  // that whole shifts get finished and raise `best` early).
  type Waiting = { reach: number; paid: number; item: Reached };
  const front: Waiting[] = [];
  const ahead = (x: Waiting, y: Waiting): boolean =>
    x.reach > y.reach || (x.reach === y.reach && x.item.state.hour > y.item.state.hour);
  const pushFront = (entry: Waiting): void => {
    let at = front.length;
    front.push(entry);
    while (at > 0) {
      const up = (at - 1) >> 1;
      const parent = front[up];
      if (parent === undefined || !ahead(entry, parent)) break;
      front[at] = parent;
      at = up;
    }
    front[at] = entry;
  };
  const popFront = (): Waiting | undefined => {
    const top = front[0];
    const last = front.pop();
    if (top === undefined || last === undefined || front.length === 0) return top;
    let at = 0;
    for (;;) {
      let down = 2 * at + 1;
      const left = front[down];
      if (left === undefined) break;
      const right = front[down + 1];
      let child = left;
      if (right !== undefined && ahead(right, left)) {
        child = right;
        down++;
      }
      if (!ahead(child, last)) break;
      front[at] = child;
      at = down;
    }
    front[at] = last;
    return top;
  };

  // The best whole plan found so far: the greedy player's to begin with.
  const greedy = greedyOn(applicants, lobby, jobs, options);
  let best = greedy.score;
  /** The last sends of the best plan when the search beat the greedy one. */
  const ending: { last: { from: Reached; via: Node } | null } = { last: null };

  /**
   * Tries every worthwhile set of sends at a reached state. Any pay total on
   * the way is a real plan's score (stop sending there), so it can raise
   * `best`; next states that could still beat `best` join the front. Returns
   * the most promising of those (null when there is none).
   */
  const tryState = (origin: Reached): Reached | null => {
    const s = origin.state;
    const { hour, mask, queued } = s;
    const paidBefore = origin.paid;
    const queueLeft = queue - queued;
    // Applicants not free now who could still be hired: coming back, or queued.
    const waiting = s.b1 | s.b2 | queueMask(queued);
    const waitingCount = bitCount(waiting);
    const openNow = openAt[hour] ?? 0;
    const backCount = bitCount(s.b1 | s.b2);
    /**
     * Upper bound on a node's final score: pay so far plus a bound on
     * everything after it. Hired pay is at most the head-count bound and at
     * most the seat bound (applicants coming back count as free now, posts
     * left waiting as still open now: both only loosen it).
     */
    const reachOf = (node: Node): number => {
      const here = node.free | node.r1 | node.r2 | node.r3;
      const hereCount = bitCount(here);
      const remaining = s.reachable & ~node.placed;
      const around = here | waiting;
      const byHead = headBound(remaining, hereCount + waitingCount);
      const bySeat = seatBound(hour, remaining & openNow, hereCount + backCount, s.p1 + node.e1, s.p2 + node.e2, node.e3, queueLeft);
      return paidBefore + node.gain + Math.min(byHead, bySeat) + chemistryBound(remaining, around);
    };
    /**
     * Drops from a node what can no longer change anything, so that sets of
     * sends leading to the same future merge early. `expired`: open posts
     * already decided this hour that close after it; they count as handled.
     * Applicants (free or coming back) in no worthwhile send on a post still
     * to decide or still to come are dropped; pulls are capped by the queue.
     */
    const trim = (node: Node, expired: number): void => {
      node.placed |= expired;
      const left = s.reachable & ~node.placed;
      for (let rest = node.free | node.r1 | node.r2 | node.r3; rest !== 0; rest &= rest - 1) {
        const a = lowestBitIndex(rest);
        if (((usefulOn[a] ?? 0) & left) !== 0) continue;
        const bit = ~(1 << a);
        node.free &= bit;
        node.r1 &= bit;
        node.r2 &= bit;
        node.r3 &= bit;
      }
      if (node.e1 > queueLeft) node.e1 = queueLeft;
      if (node.e2 > queueLeft) node.e2 = queueLeft;
      if (node.e3 > queueLeft) node.e3 = queueLeft;
    };

    // The open posts, each with the sends its free applicants allow.
    type Open = { j: number; duration: number; inShift: boolean; list: Option[] };
    const open: Open[] = [];
    let expiring = 0;
    for (let rest = openNow & ~mask; rest !== 0; rest &= rest - 1) {
      const j = lowestBitIndex(rest);
      if ((lastHour[j] ?? 0) <= hour) expiring |= 1 << j;
      const list = (options[j] ?? []).filter((o) => (o.mask & ~s.present) === 0);
      if (list.length === 0) continue;
      const duration = durations[j] ?? 1;
      open.push({ j, duration, inShift: hour + duration < HOURS_PER_SHIFT, list });
    }

    // One layer per open post: every node either leaves the post waiting or
    // makes one of its sends. Each new node is trimmed to what still matters
    // and nodes with the same key merge (best pay wins). A node that cannot
    // beat `best` is dropped.
    let layer: Node[] = [
      { free: s.present, placed: 0, gain: 0, e1: 0, e2: 0, e3: 0, r1: 0, r2: 0, r3: 0, parent: null, last: null },
    ];
    let decided = 0;
    for (const { j, duration, inShift, list } of open) {
      decided |= 1 << j;
      const expired = expiring & decided;
      const next = new Map<number | string, Node>();
      const keep = (node: Node): void => {
        trim(node, expired);
        if (reachOf(node) <= best) return;
        const key = nodeKey(node);
        const existing = next.get(key);
        if (existing === undefined || node.gain > existing.gain) next.set(key, node);
      };
      for (const node of layer) {
        for (const option of list) {
          if ((option.mask & ~node.free) !== 0) continue;
          work++;
          keep(childOf(node, j, option, duration, inShift));
        }
        // Leaving the post waiting: the node itself (its sends above are built already).
        keep(node);
      }
      layer = [...next.values()];
    }

    for (const node of layer) {
      if (node.last === null) continue;
      const paid = paidBefore + node.gain;
      if (paid > best) {
        best = paid;
        ending.last = { from: origin, via: node };
      }
    }
    let onward: Reached | null = null;
    let onwardReach = 0;
    for (const node of layer) {
      const next = enter(
        hour + 1,
        mask | node.placed | expiring,
        queued,
        s.p1 + node.e1,
        s.p2 + node.e2,
        node.e3,
        node.free,
        s.b1 | node.r1,
        s.b2 | node.r2,
        node.r3
      );
      if (next === null) continue;
      const paid = paidBefore + node.gain;
      const key = keyOf(next);
      let item = reached.get(key);
      if (item === undefined) {
        item = { state: next, paid, bound: stateBound(next), from: origin, via: node, triedAt: -1 };
        reached.set(key, item);
      } else if (paid > item.paid) {
        item.paid = paid;
        item.from = origin;
        item.via = node;
      } else {
        continue;
      }
      const reach = paid + item.bound;
      if (reach <= best) continue;
      pushFront({ reach, paid, item });
      if (onward === null || reach > onwardReach || (reach === onwardReach && paid > onward.paid)) {
        onward = item;
        onwardReach = reach;
      }
    }
    return onward;
  };

  const start = enter(0, 0, 0, 0, 0, 0, (1 << lobby) - 1, 0, 0, 0);
  if (start !== null) {
    const first: Reached = { state: start, paid: 0, bound: stateBound(start), from: null, via: null, triedAt: -1 };
    reached.set(keyOf(start), first);
    pushFront({ reach: first.bound, paid: 0, item: first });
  }
  // Best first: once the most promising waiting state cannot beat `best`,
  // nothing can. A state reached again with more pay is tried again.
  // Each state taken from the front is followed to the end of the shift
  // through its most promising next state, so `best` rises early.
  for (let top = popFront(); top !== undefined && top.reach > best; top = popFront()) {
    if (top.paid < top.item.paid) continue;
    for (let item: Reached | null = top.item; item !== null && item.triedAt < item.paid; ) {
      if (item.paid + item.bound <= best) break;
      item.triedAt = item.paid;
      item = tryState(item);
    }
  }

  // The plan: the greedy one unless the search beat it, else walk back from
  // the last sends of the best plan to the start.
  const score = best;
  let plan: Assignment[] = greedy.plan;
  if (ending.last !== null) {
    const steps: { hour: number; sends: Placement[] }[] = [];
    let origin: Reached | null = ending.last.from;
    let via: Node | null = ending.last.via;
    while (origin !== null) {
      const sends: Placement[] = [];
      for (let node: Node | null = via; node !== null; node = node.parent) {
        if (node.last !== null) sends.push(node.last);
      }
      steps.push({ hour: origin.state.hour, sends: sends.reverse() });
      via = origin.via;
      origin = origin.from;
    }
    plan = [];
    for (const { hour, sends } of steps.reverse()) {
      for (const { j, option } of sends) {
        const job = jobs[j];
        if (job !== undefined) plan.push({ jobId: job.id, workerIds: idsOf(applicants, option.mask), hour });
      }
    }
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
/**
 * The greedy player must land in this share of perfect. The greedy player
 * knows the day's luck (it reads the same pay tables as the solver), so under
 * the roll rule it lands at 76-90% of perfect: the upper limit went from 0.82
 * to 0.9 with that rule, which still leaves a tenth of the day to planning.
 */
export const MIN_GREEDY_SHARE = 0.45;
export const MAX_GREEDY_SHARE = 0.9;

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
/** The Big Tech post (1 a day, pool of 10) does not repeat within 4 days either. */
export const BIG_REPEAT_GAP_DAYS = 3;
/** Dealing replays the decks from this day. Days before it start fresh. */
export const DEAL_EPOCH = '2026-12-01';

export type DealtHand = {
  /** Normal posts dealt for the day (13, or the whole pool if smaller), in deal order. */
  posts: JobDef[];
  /** The day's team post (1). */
  teamPosts: JobDef[];
  /** The day's Big Tech post (1, or none when the pack has no Big Tech posts). */
  bigPosts: JobDef[];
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
 * day from DEAL_EPOCH. Normal, team and Big Tech posts are dealt from
 * separate decks, so adding one kind never changes what another deals.
 * Every candidate of the day's quality gate picks its posts from this hand.
 */
export const dealHand = (
  day: string,
  posts: readonly JobDef[],
  teamPosts: readonly JobDef[],
  bigPosts: readonly JobDef[] = []
): DealtHand => {
  const normal = new Deck('post', posts, repeatGapFor(posts.length));
  const team = new Deck('team', teamPosts, TEAM_REPEAT_GAP_DAYS);
  const big = new Deck('big', bigPosts, BIG_REPEAT_GAP_DAYS);
  const target = utcMillis(day);
  const epoch = utcMillis(DEAL_EPOCH);
  let hand: DealtHand = { posts: [], teamPosts: [], bigPosts: [] };
  for (let at = Math.min(epoch, target); at <= target; at += MS_PER_DAY) {
    hand = { posts: normal.deal(NORMAL_HAND_SIZE), teamPosts: team.deal(1), bigPosts: big.deal(1) };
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

/**
 * Every skill build of 1-5 per skill summing to GENERATED_SKILL_SUM: the
 * builds a character may have (content.test.ts checks the cast against it).
 */
export const SKILL_BUILDS: readonly Record<Skill, number>[] = (() => {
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
      type: reg.type,
      look: reg.look,
      role: reg.role,
      stage: reg.stage,
      age: reg.age,
      about: reg.about,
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
 * walk-in queue in order. Each is a character from the cast and is that
 * character every day: their own skills (1-5, sum 9), stage, age and hidden
 * trait. The cast is shuffled and dealt from the top so that no two of the
 * 12 share a trait where possible (a character whose trait is already in
 * the day's deal is passed over while anybody else is left). A regular's
 * trait is held by one cast character too, and at most one of the 12 may be
 * such a twin where possible: that keeps every character about as likely to
 * turn up as any other, and a lobby from filling with repeats of the three
 * traits players know best. The CV line is one of
 * the character's own and the rejection line one of the trait's, both picked
 * by day and character (like a regular's), so who is dealt never depends on
 * which line shows.
 */
const buildGenerated = (
  day: string,
  rng: Rng,
  regulars: readonly ShiftWorker[],
  content: ContentPack
): ShiftWorker[] => {
  const regularNames = new Set<string>(regulars.map((r) => r.name));
  const deck = shuffled(
    rng,
    SKILLS.flatMap((s) => content.characters[s]).filter((c) => !regularNames.has(c.name))
  );
  const regularTraits = new Set<string>(regulars.map((r) => r.quirk.id));
  const dealt: CharacterDef[] = [];
  const usedTraits = new Set<string>();
  while (dealt.length < GENERATED_PER_SHIFT) {
    const left = deck.filter((c) => !dealt.includes(c));
    const fresh = left.filter((c) => !usedTraits.has(c.traitId));
    const twinDealt = dealt.some((c) => regularTraits.has(c.traitId));
    const character = fresh.find((c) => !twinDealt || !regularTraits.has(c.traitId)) ?? fresh[0] ?? left[0];
    if (character === undefined) throw new Error('Content has too few characters');
    dealt.push(character);
    usedTraits.add(character.traitId);
  }
  return dealt.map((character, i): ShiftWorker => {
    const trait = content.traits.find((t) => t.id === character.traitId);
    if (trait === undefined) {
      throw new Error(`Character "${character.name}" has unknown trait "${character.traitId}"`);
    }
    // keyed by type, which never changes, so renaming someone keeps their lines
    const lines = mulberry32(hashString(`${day}:character:${character.type}`));
    return {
      id: generatedId(i),
      name: character.name,
      type: character.type,
      look: character.look,
      role: character.role,
      stage: character.stage,
      age: character.age,
      about: character.about,
      bio: pickOne(lines, character.bios) ?? '',
      skills: { ...character.skills },
      quirk: quirkOf(trait, pickOne(lines, trait.feedback) ?? ''),
      regular: false,
      status: 'normal',
    };
  });
};

// Posts per shift 12, 13, 14.
const POST_COUNT_WEIGHTS = [1, 1, 1] as const;
// Patience 1 or 2 hours, mostly 2: a live post can pop late in its first hour.
const PATIENCE_WEIGHTS = [1, 4] as const;
/** Posts that open at 9am: always this many. */
export const FIRST_HOUR_POSTS = 2;
// New posts in each later hour, while any are left: 1 or 2, never 3.
const LATER_HOUR_WEIGHTS = [1, 1] as const;
/** The last hour a post can open (hour 6 = 3pm; none at 4pm). */
export const LAST_ARRIVAL_HOUR = HOURS_PER_SHIFT - 2;

/**
 * How many posts open at each hour 0..LAST_ARRIVAL_HOUR: FIRST_HOUR_POSTS at
 * hour 0, then 1 or 2 an hour until `total` runs out (never more than
 * MAX_ARRIVALS_PER_HOUR). An hour takes 2 whenever 1 would leave more posts
 * than the hours after it can hold, so every post opens by
 * LAST_ARRIVAL_HOUR. Hours after the posts run out get none.
 */
export const arrivalCounts = (rng: Rng, total: number): number[] => {
  const first = Math.min(total, FIRST_HOUR_POSTS);
  const counts: number[] = [first];
  let left = total - first;
  for (let hour = 1; hour <= LAST_ARRIVAL_HOUR; hour++) {
    const room = (LAST_ARRIVAL_HOUR - hour) * MAX_ARRIVALS_PER_HOUR;
    const drawn = 1 + weightedIndex(rng, LATER_HOUR_WEIGHTS);
    const count = Math.min(left, left - 1 > room ? MAX_ARRIVALS_PER_HOUR : drawn);
    counts.push(count);
    left -= count;
  }
  if (left > 0) throw new Error(`${total} posts do not fit in the shift`);
  return counts;
};

/**
 * 12-14 distinct posts from the day's hand, exactly 1 of them the team post
 * and exactly 1 the Big Tech post (it takes the place of a normal post; a
 * hand without one keeps that normal post).
 * Arrivals: exactly 2 at hour 0, then 1 or 2 an hour (arrivalCounts) until
 * they run out, none after hour 6. Patience 1-2. Sorted by arrival (stable).
 */
const pickPosts = (rng: Rng, hand: DealtHand): ShiftJob[] => {
  const bigPosts = hand.bigPosts.slice(0, 1);
  const normalCount = Math.min(
    hand.posts.length,
    MIN_POSTS_PER_SHIFT - 1 - bigPosts.length + weightedIndex(rng, POST_COUNT_WEIGHTS)
  );
  const chosen = shuffled(rng, [
    ...shuffled(rng, hand.posts).slice(0, normalCount),
    ...hand.teamPosts.slice(0, 1),
    ...bigPosts,
  ]);
  const hours = arrivalCounts(rng, chosen.length).flatMap((count, hour) => Array<number>(count).fill(hour));
  const jobs = chosen.map((job, index): ShiftJob => {
    const arrives = hours[index] ?? LAST_ARRIVAL_HOUR;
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
  const names = new Set(
    SKILLS.flatMap((s) => content.characters[s].map((c) => c.name)).filter((name) => !regularNames.has(name))
  );
  if (names.size < GENERATED_PER_SHIFT) {
    throw new Error(`Need at least ${GENERATED_PER_SHIFT} characters besides the regulars, got ${names.size}`);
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
  hand: DealtHand = dealHand(day, content.posts, content.teamPosts, content.bigPosts)
): Puzzle => {
  checkContent(content);
  const rng = mulberry32(hashString(`${day}:${salt}`));
  const regulars = buildRegulars(day, mods, content);
  const generated = buildGenerated(day, rng, regulars, content);
  const workers = [...regulars, ...generated.slice(0, LOBBY_SIZE - REGULARS_PER_SHIFT)];
  const walkIns = generated.slice(LOBBY_SIZE - REGULARS_PER_SHIFT);
  const jobs = pickPosts(rng, hand).map((job): ShiftJob => ({ ...job, roll: rollSeedFor(day, job.id) }));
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
  const hand = dealHand(day, content.posts, content.teamPosts, content.bigPosts);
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
/** A ghosting: a rejection that never got an email. */
const GHOSTED_SQUARE = '⬜';

const squareOf = (outcome: Outcome | undefined): string =>
  outcome === undefined ? SQUARES.missed : outcome.ghosted ? GHOSTED_SQUARE : SQUARES[outcome.rating];

/** The squares of one post: one per slot (sent, then unfilled); the team post is one square. */
const squaresFor = (job: ShiftJob, result: JobResult | undefined): string => {
  if (job.team) return squareOf(result?.outcomes[0]);
  if (result === undefined) return SQUARES.missed.repeat(job.slots);
  const sent = result.outcomes.map((o) => squareOf(o)).join('');
  return sent + SQUARES.missed.repeat(Math.max(0, job.slots - result.outcomes.length));
};

/**
 * Spoiler-free result summary: "Recruiting Heaven #n · score/perfect ★★☆", then one
 * row per arrival hour with the squares of each post in arrival order.
 */
/**
 * Spoiler-free share text. The first line carries the score, stars, the
 * day's grade and, when given, the player's rank title.
 */
export const buildShareText = (puzzle: Puzzle, result: ShiftResult, rankTitle?: string): string => {
  const byJob = new Map(result.jobs.map((r) => [r.jobId, r]));
  const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
  const grade = gradeFor(result.score, result.perfectScore).grade;
  const rank = rankTitle !== undefined && rankTitle !== '' ? ` · ${rankTitle}` : '';
  const lines = [
    `${GAME_NAME} #${puzzle.shiftNumber} · ${result.score}/${result.perfectScore} ${stars} · Grade ${grade}${rank}`,
  ];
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
