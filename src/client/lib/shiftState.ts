// Pure play-state logic for one shift. The rules themselves live in
// src/shared/engine.ts; this module only tracks what the player is doing.
//
// v3 hides every job's needs during play, so nothing here may tell the
// player how well a team fits before that team is back from the job.
import { canAssign, scoreShift, workerFreeAt } from '../../shared/engine';
import type {
  Assignment,
  JobResult,
  Puzzle,
  ScoringMove,
  ShiftJob,
  ShiftWorker,
} from '../../shared/types';

export const LAST_HOUR = 7;

/** Hour index at which the shift closes (5pm). */
export const CLOSING_HOUR = LAST_HOUR + 1;

/**
 * What is saved on the device during a shift. `peek` is the job Open To
 * Work read the requirements of (client only, never sent), so a reload
 * does not give the move back.
 */
export type SavedProgress = { hour: number; assignments: Assignment[]; peek?: string };

export type PlayState = {
  hour: number;
  assignments: Assignment[];
  /** The job whose team is being built, or null. */
  selectedJobId: string | null;
  /** The team being built for the selected job; [0] is the leader. */
  draftWorkerIds: string[];
  /** "Next hour" was pressed once while jobs were about to expire. */
  armed: boolean;
  /** Jobs that expired unassigned at the last hour change. */
  expiredCount: number;
  /** The job whose requirements Open To Work read, or null. */
  peekJobId: string | null;
};

export type PlayAction =
  | { type: 'selectJob'; jobId: string }
  | { type: 'closeJob' }
  | { type: 'toggleWorker'; workerId: string }
  | { type: 'sendTeam'; move?: ScoringMove }
  | { type: 'peek'; jobId: string }
  | { type: 'undoJob'; jobId: string }
  | { type: 'arm' }
  | { type: 'nextHour' };

/**
 * A finished job: a team that is back, or a job that left with no team.
 * Holds the engine's result and the hour it finished.
 */
export type ReturnedJob = {
  job: ShiftJob;
  result: JobResult;
  backAt: number;
};

export const initialPlayState = (saved: SavedProgress | null): PlayState => ({
  hour: saved?.hour ?? 0,
  assignments: saved?.assignments ?? [],
  selectedJobId: null,
  draftWorkerIds: [],
  armed: false,
  expiredCount: 0,
  peekJobId: saved?.peek ?? null,
});

/** The progress to save: the clock, the teams and any requirements read. */
export const progressOf = (
  state: Pick<PlayState, 'hour' | 'assignments' | 'peekJobId'>
): SavedProgress =>
  state.peekJobId === null
    ? { hour: state.hour, assignments: state.assignments }
    : { hour: state.hour, assignments: state.assignments, peek: state.peekJobId };

/** Where the wildcard's move went: the job's id, or null while unused. */
export type MoveUse = { move: ScoringMove | 'requirements'; jobId: string } | null;

/**
 * Whether the day's wildcard has used its move, and on which job. A scoring
 * move counts once its team is sent (calling the team back this hour gives
 * it back); reading the requirements counts at once and for good.
 */
export const moveUseOf = (
  wildcard: ShiftWorker | undefined,
  assignments: Assignment[],
  peekJobId: string | null
): MoveUse => {
  if (wildcard?.move === undefined) return null;
  if (wildcard.move === 'requirements') {
    return peekJobId === null ? null : { move: 'requirements', jobId: peekJobId };
  }
  const used = assignments.find((a) => a.move !== undefined);
  return used?.move === undefined ? null : { move: used.move, jobId: used.jobId };
};

export const findAssignment = (
  assignments: Assignment[],
  jobId: string
): Assignment | undefined => assignments.find((a) => a.jobId === jobId);

const isOpen = (job: ShiftJob, hour: number): boolean =>
  job.arrives <= hour && hour < job.arrives + job.patience;

/** Hours left before the job leaves, counting the current hour. */
export const hoursLeft = (job: ShiftJob, hour: number): number =>
  job.arrives + job.patience - hour;

/** Hour the team on `assignment` comes back (may be after closing). */
export const backAt = (job: ShiftJob, assignment: Assignment): number =>
  assignment.hour + job.duration;

/**
 * Jobs whose team is back by `hour` (rule 15), newest first, with the
 * engine's rating, pay and outcome line. Teams still out are left out, so
 * nothing about them leaks. Empty if the engine rejects the assignments.
 */
export const returnedJobs = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): ReturnedJob[] => {
  const back = assignments.flatMap((a) => {
    const job = puzzle.jobs.find((j) => j.id === a.jobId);
    return job && backAt(job, a) <= hour ? [{ job, at: backAt(job, a) }] : [];
  });
  if (back.length === 0) return [];
  let results: JobResult[];
  try {
    results = scoreShift(puzzle, assignments).jobs;
  } catch {
    return [];
  }
  return back
    .flatMap(({ job, at }) => {
      const result = results.find((r) => r.jobId === job.id);
      return result ? [{ job, result, backAt: at }] : [];
    })
    .sort((x, y) => y.backAt - x.backAt);
};

/**
 * Finished jobs for the reports sheet, newest first: teams that are back
 * and jobs that left with no team (stamped MISSED). Teams still out are
 * left out, so nothing about them leaks.
 */
export const reportJobs = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): ReturnedJob[] => {
  const left = puzzle.jobs.filter(
    (job) =>
      !findAssignment(assignments, job.id) &&
      job.arrives + job.patience <= hour
  );
  if (left.length === 0) return returnedJobs(puzzle, hour, assignments);
  let results: JobResult[];
  try {
    results = scoreShift(puzzle, assignments).jobs;
  } catch {
    return returnedJobs(puzzle, hour, assignments);
  }
  const missed = left.flatMap((job) => {
    const result = results.find((r) => r.jobId === job.id);
    return result ? [{ job, result, backAt: job.arrives + job.patience }] : [];
  });
  return [...returnedJobs(puzzle, hour, assignments), ...missed].sort(
    (x, y) => y.backAt - x.backAt
  );
};

/** Pay from teams that are back. Teams still out count for nothing yet. */
export const earnedSoFar = (returned: ReturnedJob[]): number =>
  returned.reduce((sum, r) => sum + r.result.earned, 0);

export const isFree = (
  puzzle: Puzzle,
  assignments: Assignment[],
  workerId: string,
  hour: number
): boolean => workerFreeAt(puzzle, assignments, workerId) <= hour;

/** Unassigned jobs that are gone once this hour ends. */
export const expiringJobs = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): ShiftJob[] =>
  puzzle.jobs.filter(
    (job) =>
      !findAssignment(assignments, job.id) &&
      isOpen(job, hour) &&
      (hour >= LAST_HOUR || hoursLeft(job, hour) <= 1)
  );

/**
 * Expiring jobs with no team while someone is still free. These make "Next
 * hour" ask for a second tap. Fit is never checked: that would give away
 * the hidden needs.
 */
export const unstaffedExpiring = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): ShiftJob[] => {
  const anyoneFree = puzzle.workers.some((w) =>
    isFree(puzzle, assignments, w.id, hour)
  );
  return anyoneFree ? expiringJobs(puzzle, hour, assignments) : [];
};

/** The draft team as an assignment for the selected job, or null. */
export const draftAssignment = (state: PlayState, move?: ScoringMove): Assignment | null => {
  if (state.selectedJobId === null || state.draftWorkerIds.length === 0) return null;
  const base: Assignment = {
    jobId: state.selectedJobId,
    workerIds: state.draftWorkerIds,
    hour: state.hour,
  };
  return move === undefined ? base : { ...base, move };
};

export const makePlayReducer =
  (puzzle: Puzzle) =>
  (state: PlayState, action: PlayAction): PlayState => {
    switch (action.type) {
      case 'selectJob': {
        // Assigned tickets are undone with undoJob, never selected.
        if (findAssignment(state.assignments, action.jobId)) return state;
        const job = puzzle.jobs.find((j) => j.id === action.jobId);
        if (!job || !isOpen(job, state.hour)) return state;
        return {
          ...state,
          selectedJobId:
            state.selectedJobId === action.jobId ? null : action.jobId,
          draftWorkerIds: [],
          armed: false,
        };
      }
      case 'closeJob':
        return { ...state, selectedJobId: null, draftWorkerIds: [] };
      case 'toggleWorker': {
        const { workerId } = action;
        const job = puzzle.jobs.find((j) => j.id === state.selectedJobId);
        if (!job) return state;
        if (state.draftWorkerIds.includes(workerId)) {
          return {
            ...state,
            draftWorkerIds: state.draftWorkerIds.filter(
              (id) => id !== workerId
            ),
            armed: false,
          };
        }
        // Any free worker can join; there is no crew-size cap (rule 7).
        if (!isFree(puzzle, state.assignments, workerId, state.hour)) {
          return state;
        }
        return {
          ...state,
          draftWorkerIds: [...state.draftWorkerIds, workerId],
          armed: false,
        };
      }
      case 'sendTeam': {
        // canAssign also checks the move: today's wildcard's, unused, with
        // Mogger alone or Larper on the team.
        const next = draftAssignment(state, action.move);
        if (next === null || !canAssign(puzzle, state.assignments, next)) {
          return state;
        }
        return {
          ...state,
          assignments: [...state.assignments, next],
          selectedJobId: null,
          draftWorkerIds: [],
          armed: false,
        };
      }
      case 'undoJob': {
        const existing = findAssignment(state.assignments, action.jobId);
        // Only this hour's teams can be called back.
        if (!existing || existing.hour !== state.hour) return state;
        return {
          ...state,
          assignments: state.assignments.filter(
            (a) => a.jobId !== action.jobId
          ),
          armed: false,
        };
      }
      case 'peek': {
        // Read the requirements: once a shift, on an open job, for good.
        if (puzzle.workers.every((w) => w.move !== 'requirements')) return state;
        if (state.peekJobId !== null) return state;
        const job = puzzle.jobs.find((j) => j.id === action.jobId);
        if (!job || !isOpen(job, state.hour) || findAssignment(state.assignments, job.id)) {
          return state;
        }
        return { ...state, peekJobId: job.id };
      }
      case 'arm':
        return { ...state, armed: true };
      case 'nextHour': {
        if (state.hour >= LAST_HOUR) return state;
        return {
          hour: state.hour + 1,
          assignments: state.assignments,
          selectedJobId: null,
          draftWorkerIds: [],
          armed: false,
          expiredCount: expiringJobs(puzzle, state.hour, state.assignments)
            .length,
          peekJobId: state.peekJobId,
        };
      }
    }
  };
