// Shared contract between engine, content, server and client. See SPEC.md.
// Owned by the orchestrator: do not edit without agreement.

export type Skill = 'muscle' | 'brains' | 'charm';

export type Tag =
  | 'animals'
  | 'water'
  | 'heights'
  | 'kids'
  | 'tech'
  | 'food'
  | 'spooky'
  | 'crowds';

export type Rating = 'great' | 'ok' | 'messy' | 'disaster' | 'missed';

export type WorkerStatus = 'normal' | 'burntOut' | 'firedUp';

export type WorkerDef = {
  id: string;
  name: string;
  role: string;
  bio: string;
  skills: Record<Skill, number>;
  quirk: { text: string; tag: Tag; mod: 2 | -2 };
};

/**
 * `teamMax` is the intended crew size (1, 2 or 3), used only to write and
 * validate needs and pay. It is not a limit: any number of free workers can
 * be sent to any job, and the player never sees it.
 * `needs` and `tags` are hidden during play; the title and blurb must make
 * them clear in plain words. They are revealed on the result screen.
 * `why` (at most 90 characters) is shown only on the result screen and
 * explains the needs in a dry, funny way.
 * `lines` may use `{worker}` (the team leader's name: the first id in the
 * assignment's `workerIds`) and `{team}` (every member's name, e.g.
 * "Big Bruno and Pip"). The `missed` line uses neither.
 */
export type JobDef = {
  id: string;
  title: string;
  client: string;
  blurb: string;
  why: string;
  tags: Tag[];
  needs: Partial<Record<Skill, number>>;
  teamMax: 1 | 2 | 3;
  duration: 1 | 2 | 3 | 4;
  pay: number;
  lines: Record<Rating, string>;
};

/**
 * A wildcard's once-per-shift move. `mog` and `announce` change the score
 * and are stored on the assignment; `requirements` only shows a job's hidden
 * needs on the player's device and never reaches the server.
 */
export type WildcardMove = 'mog' | 'announce' | 'requirements';

/** The moves that change the score (see Assignment.move). */
export type ScoringMove = 'mog' | 'announce';

/**
 * One of the daily wildcards: a worker like the regulars (skills 1-5, total
 * 8 or 9, one quirk) plus a signature move. Every player gets the same
 * wildcard on the same day, chosen from the date alone.
 */
export type WildcardDef = WorkerDef & { move: WildcardMove };

/**
 * `move` is set only on the day's wildcard. Its status is always normal.
 * Puzzles frozen before wildcards existed have no worker with a move.
 */
export type ShiftWorker = WorkerDef & { status: WorkerStatus; move?: WildcardMove };

export type ShiftJob = JobDef & { arrives: number; patience: number };

export type DayModifiers = {
  burntOutId: string | null;
  firedUpId: string | null;
};

export type Puzzle = {
  day: string;
  shiftNumber: number;
  workers: ShiftWorker[];
  jobs: ShiftJob[];
  perfectScore: number;
};

/**
 * A whole team (1 to 5 distinct free workers, any job) is sent in one go.
 * `workerIds[0]` is the team leader. `move` is the wildcard's scoring move,
 * used on this job (at most once per shift): `mog` needs the wildcard
 * Mogger alone, `announce` needs the wildcard Larper on the team. Absent on
 * every ordinary assignment, including all made before wildcards existed.
 */
export type Assignment = {
  jobId: string;
  workerIds: string[];
  hour: number;
  move?: ScoringMove;
};

/**
 * `workerIds` is empty when the job was missed. `move` is copied from the
 * assignment: a mogged job is rated great; an announced job keeps its
 * rating and earns double pay when great, else nothing. `line` is then the
 * move's line instead of the job's own.
 */
export type JobResult = {
  jobId: string;
  workerIds: string[];
  hour: number | null;
  rating: Rating;
  earned: number;
  line: string;
  move?: ScoringMove;
};

export type ShiftResult = {
  score: number;
  perfectScore: number;
  stars: 0 | 1 | 2 | 3;
  jobs: JobResult[];
};

/**
 * `picks[jobId][teamKey]` = count, where teamKey is the team's sorted worker
 * ids joined with "+" (e.g. "bruno+pip"), or 'missed'.
 * `workerUse[workerId]` counts each team member once per job.
 */
export type CommunityStats = {
  day: string;
  players: number;
  avgScore: number;
  picks: Record<string, Record<string, number>>;
  workerUse: Record<string, number>;
  tomorrow: DayModifiers;
};

export type PlayerState = {
  username: string;
  streak: number;
  bestStreak: number;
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

export type SubmitRequest = { day: string; assignments: Assignment[] };

export type SubmitResponse = {
  result: ShiftResult;
  player: PlayerState;
  community: CommunityStats;
};

export type ShareResponse = { ok: boolean; message: string };

export type ApiError = { status: 'error'; message: string };
