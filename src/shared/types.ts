// Shared contract between engine, content, server and client.
// v4 = "Now Hiring" recruiter theme. See docs/RECRUITER_SPEC.md.
// Owned by the orchestrator: do not edit without agreement.
//
// Code keeps the old names (worker = applicant, job = job post, quirk =
// hidden trait) so the engine and server change as little as possible.

import type { Career } from './career.ts';

/** Shown on screen as Code (muscle), Logic (brains), Nepo (charm). See SKILL_LABELS. */
export type Skill = 'muscle' | 'brains' | 'charm';

/**
 * Visible on every job post as a chip (TAG_LABELS). Hidden traits are tied
 * to tags, so the chips are how a player guesses who will flop where.
 */
export type Tag =
  | 'startup'
  | 'legacy'
  | 'meetings'
  | 'office'
  | 'remote'
  | 'ai'
  | 'oncall'
  | 'clients';

export type Role = 'frontend' | 'backend' | 'data' | 'qa' | 'intern';

/** How big the company behind a post is: see JobDef.tier. */
export type Tier = 'normal' | 'big';

/**
 * One of the five Big Tech companies: fictional parodies of tech giants,
 * never a real name. `name` is the `client` of its big tech posts, `team`
 * the codename of the team that is hiring, `personality` one line about the
 * place, shown on the post's sheet.
 */
export type BigTechDef = { id: string; name: string; team: string; personality: string };

/**
 * R3: how a send ended. The fit % of the applicant(s) for the post is the
 * chance of a hire, decided by the post's roll for the day.
 * great = hired at 100% fit, full pay.
 * ok = hired on a roll (fit below 100%), full pay.
 * rejected = the roll missed, 0, the applicant comes back to the lobby.
 * missed = slot never filled before the post expired.
 */
export type Rating = 'great' | 'ok' | 'rejected' | 'missed';

export type WorkerStatus = 'normal' | 'burntOut' | 'firedUp';

/**
 * How old an applicant looks, set by their stage in life: students and fresh
 * graduates are young, a few years of work is mid, a long career is older
 * (the only band the portrait may draw with grey hair).
 */
export type Age = 'young' | 'mid' | 'older';

/**
 * A portrait hint that keeps the face in line with a first name: hair
 * styles and facial hair are picked from the set that suits it.
 */
export type Look = 'feminine' | 'masculine';

/**
 * A hidden trait. Never shown during play until the applicant has been
 * rejected and is back in the lobby (then `text` and the feedback line show).
 * `mod` applies to every needed skill on posts carrying `tag`.
 * `feedback` is the rejection line; it uses {worker} and reveals the trait.
 */
export type TraitDef = {
  id: string;
  text: string;
  tag: Tag;
  mod: 2 | -2;
  feedback: string[];
};

/**
 * One applicant for the day. Generated applicants are characters from the
 * cast (each with its own skills, trait and CV lines); regulars are fixed
 * and come every day.
 * `name` is a first name ("Sana"); `type` is the kind of job hunter they are
 * ("Networker"), printed as a small tag on their card; `look` steers the
 * portrait so the face suits the name. Both are absent on days stored
 * before characters had first names.
 * `role` is what they call themselves (flavour only, e.g. "Incoming CEO, ex-intern").
 * `stage` is where they are in life ("Fresh CS grad", 24 characters at
 * most) and `age` the band their portrait is drawn in; both are absent on
 * days stored before v7.
 * `about` is the character's description, shown on their full card (absent on
 * days stored before the cast existed).
 * `bio` is the CV line shown on their card.
 * `quirk` is the hidden trait, copied from TraitDef; `feedback` is the one
 * rejection line chosen for today.
 */
export type WorkerDef = {
  id: string;
  name: string;
  type?: string;
  look?: Look;
  role: string;
  stage?: string;
  age?: Age;
  about?: string;
  bio: string;
  skills: Record<Skill, number>;
  quirk: { id: string; text: string; tag: Tag; mod: 2 | -2; feedback: string };
  regular: boolean;
};

/**
 * A character a generated applicant can be, one consistent person: who they
 * are (stage in life, age band, fixed skills of 1-5 summing to 9), their
 * fixed hidden trait (`traitId`, a TraitDef id) and their own CV lines
 * (`bios`, three of them: each hints at the trait, one shows a day).
 */
export type CharacterDef = {
  name: string;
  type: string;
  look: Look;
  stage: string;
  age: Age;
  role: string;
  about: string;
  skills: Record<Skill, number>;
  traitId: string;
  bios: string[];
};

/** A regular: fixed person, fixed trait, a few CV lines to rotate through. */
export type RegularDef = Omit<WorkerDef, 'type' | 'look' | 'stage' | 'age' | 'about' | 'bio' | 'quirk' | 'regular'> & {
  type: string;
  look: Look;
  stage: string;
  age: Age;
  about: string;
  traitId: string;
  bios: string[];
};

/**
 * A job post. `tags` are VISIBLE during play; `needs` are never shown before
 * the interview is over (then as exact numbers in the report). What the
 * player reads instead is `blurb` ("The job", the joke) and `wants` ("What
 * they want": 2 or 3 short lines of corporate speak, each a clue to one
 * needed skill and how demanding the post is about it, in the vocabulary of
 * content/jargon.ts). A post without `wants` was built by hand or stored
 * before v10.
 * `slots`: how many people the post takes. Normal posts (team false) take
 * 1 or 2, and each applicant sent is judged ALONE against `needs`, earning
 * `pay` each when hired. The team post (team true) takes exactly 3, judged on
 * their COMBINED skill against `needs`, all hired or all rejected together,
 * earning `pay` once in total.
 * `lines` (great and ok are hire lines, missed when nobody was sent) use
 * {worker} (that applicant; on a team post the first one sent) and {team}
 * (every name sent, "A, B and C"). Rejection lines come from the trait.
 */
export type JobDef = {
  id: string;
  title: string;
  client: string;
  blurb: string;
  wants?: string[];
  role: Role;
  tags: Tag[];
  needs: Partial<Record<Skill, number>>;
  slots: 1 | 2 | 3;
  team: boolean;
  /**
   * 'big' = a Big Tech post: one opening at one of the five Big Tech
   * companies (`client` is the company's name, see BigTechDef), judged like any normal
   * post but paying 2.5 to 3 times as much and needing far more. Exactly one
   * a shift. Every content post says its tier; a post without one (built by
   * hand, or stored before the tier existed) is 'normal'.
   */
  tier?: Tier;
  duration: 1 | 2 | 3;
  pay: number;
  lines: { great: string; ok: string; missed: string };
};

export type ShiftWorker = WorkerDef & { status: WorkerStatus };

/**
 * A post as dealt for a day. `roll` seeds the day's hiring rolls on this post
 * (see rollFor in engine.ts); posts built by hand may leave it out.
 */
export type ShiftJob = JobDef & { arrives: number; patience: number; roll?: number };

export type DayModifiers = {
  burntOutId: string | null;
  firedUpId: string | null;
};

/**
 * Chemistry (only when CHEMISTRY_ENABLED): if one send to one post contains
 * an applicant with trait `a` and one with trait `b` (either order), the
 * post's earned changes by `bonus` (never below 0 for the post) and `line`
 * shows on the result screen. `line` uses {a} and {b} (the two names).
 */
export type ChemistryRule = { id: string; a: string; b: string; bonus: number; line: string };

export type ChemistryHit = { ruleId: string; workerIds: [string, string]; bonus: number; line: string };

/**
 * `workers`: the 5 applicants in the lobby at 9am (regulars first).
 * `walkIns`: the queue. Each hire, when the interview ends at hour h, brings
 * the next walk-in into the lobby, free from hour h (see RECRUITER_SPEC W1-W3).
 */
export type Puzzle = {
  day: string;
  shiftNumber: number;
  workers: ShiftWorker[];
  walkIns: ShiftWorker[];
  jobs: ShiftJob[];
  /**
   * The day's chemistry rules, frozen with the puzzle: scoring and
   * perfectScore use these and nothing else. Empty when chemistry is off.
   * Only rules whose two traits both occur among the day's applicants.
   */
  chemistry: ChemistryRule[];
  perfectScore: number;
};

/**
 * One send to one post, at one hour. Normal post: 1..slots applicants.
 * Team post: exactly 3. A post gets at most one send. `workerIds[0]` is the first picked.
 */
export type Assignment = { jobId: string; workerIds: string[]; hour: number };

/**
 * One applicant's interview result. `line` is filled (hire line or trait
 * feedback). `fit` is the hiring chance in percent (0-100) and `roll` the
 * number rolled (0-99): hired when roll < fit. On the team post all three
 * outcomes carry the team's fit and roll. `ghosted` marks a rejection that
 * got no email (engine ghostedFor): `line` is then a "no reply" line, and
 * the trait stays hidden.
 */
export type Outcome = {
  workerId: string;
  rating: Exclude<Rating, 'missed'>;
  earned: number;
  line: string;
  fit: number;
  roll: number;
  ghosted: boolean;
};

/**
 * One post's result. `outcomes` is empty when nobody was sent (then `line`
 * is the missed line). `missedSlots` = slots never filled. `earned` is the
 * post's total including chemistry (never below 0).
 */
export type JobResult = {
  jobId: string;
  workerIds: string[];
  hour: number | null;
  outcomes: Outcome[];
  missedSlots: number;
  chemistry: ChemistryHit[];
  earned: number;
  line: string;
};

export type ShiftResult = {
  score: number;
  perfectScore: number;
  stars: 0 | 1 | 2 | 3;
  jobs: JobResult[];
};

/** Where an applicant is at a given hour (engine applicantStates). */
export type ApplicantState = {
  workerId: string;
  /** queued = not arrived yet; lobby = free to send; interview = busy; hired = gone for good. */
  where: 'queued' | 'lobby' | 'interview' | 'hired';
  /** True once the applicant has come back rejected: trait and feedback may be shown. */
  traitKnown: boolean;
  /** Hour the applicant is free again (interview) or arrived (lobby); null when queued or hired. */
  freeAt: number | null;
};

/**
 * `picks[jobId][teamKey]` = count, where teamKey is the sorted worker ids
 * joined with "+", or 'missed'. `workerUse[workerId]` counts each applicant
 * once per send.
 */
export type CommunityStats = {
  day: string;
  players: number;
  avgScore: number;
  /** score -> players with that score today ("You beat N%"); plays stored before it existed are not in it. */
  scoreCounts: Record<string, number>;
  picks: Record<string, Record<string, number>>;
  workerUse: Record<string, number>;
  tomorrow: DayModifiers;
};

export type PlayerState = {
  username: string;
  streak: number;
  bestStreak: number;
  /** Lifetime career (src/shared/career.ts). Junior Recruiter with zero when there is no record. */
  career: Career;
  result: ShiftResult | null;
  assignments: Assignment[] | null;
};

export type ShiftResponse = {
  puzzle: Puzzle;
  player: PlayerState;
  community: CommunityStats | null;
  /** Today (UTC, YYYY-MM-DD). A puzzle for any other day is an archive shift. */
  today: string;
  /** Link to today's post, only on an archive shift and once today's post exists. */
  todayPostUrl: string | null;
};

/**
 * What the feed splash loads (GET /api/splash): small, and no spoilers.
 * `headline`: the day's Big Tech company (null on a day without one) and a
 * teaser line (shared/payoff.ts dailyHeadline). `clockedIn`: players who
 * have finished today's shift. `career` and `streak` are null when logged
 * out; `result` is the player's own shift once played.
 */
export type SplashResponse = {
  day: string;
  today: string;
  shiftNumber: number;
  headline: { company: string | null; teaser: string };
  clockedIn: number;
  streak: number | null;
  career: Career | null;
  result: ShiftResult | null;
  todayPostUrl: string | null;
};

export type SubmitRequest = { day: string; assignments: Assignment[] };

export type SubmitResponse = {
  result: ShiftResult;
  player: PlayerState;
  community: CommunityStats;
};

export type ShareResponse = { ok: boolean; message: string };

export type ApiError = { status: 'error'; message: string };
