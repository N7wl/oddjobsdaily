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
  ShiftJob,
} from '../../shared/types';

export const LAST_HOUR = 7;

/** Hour index at which the shift closes (5pm). */
export const CLOSING_HOUR = LAST_HOUR + 1;

export type SavedProgress = { hour: number; assignments: Assignment[] };

export type PlayState = {
  hour: number;
  assignments: Assignment[];
  /** The job whose team is being built, or null. */
  selectedJobId: string | null;
  /** The team being built for the selected job; [0] is the leader. */
  draftWorkerIds: string[];
  /** Worker whose details show while no job is selected. */
  inspectedWorkerId: string | null;
  /** "Next hour" was pressed once while jobs were about to expire. */
  armed: boolean;
  /** Jobs that expired unassigned at the last hour change. */
  expiredCount: number;
};

export type PlayAction =
  | { type: 'selectJob'; jobId: string }
  | { type: 'toggleWorker'; workerId: string }
  | { type: 'sendTeam' }
  | { type: 'undoJob'; jobId: string }
  | { type: 'arm' }
  | { type: 'nextHour' };

/** A team out on a job sent in an earlier hour. */
export type AwayJob = { job: ShiftJob; assignment: Assignment };

/** A team that is back: its job, the engine's result and the hour it returned. */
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
  inspectedWorkerId: null,
  armed: false,
  expiredCount: 0,
});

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

/** Tickets on the board: open and unassigned, or assigned this very hour. */
export const boardJobs = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): ShiftJob[] =>
  puzzle.jobs.filter((job) => {
    const a = findAssignment(assignments, job.id);
    return a ? a.hour === hour : isOpen(job, hour);
  });

/** Teams sent in an earlier hour that are still out, soonest back first. */
export const awayJobs = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): AwayJob[] =>
  puzzle.jobs
    .flatMap((job) => {
      const a = findAssignment(assignments, job.id);
      return a && a.hour < hour && backAt(job, a) > hour
        ? [{ job, assignment: a }]
        : [];
    })
    .sort((x, y) => backAt(x.job, x.assignment) - backAt(y.job, y.assignment));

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

/** Pay from teams that are back. Teams still out count for nothing yet. */
export const earnedSoFar = (returned: ReturnedJob[]): number =>
  returned.reduce((sum, r) => sum + r.result.earned, 0);

/** Next hour's arrivals; later jobs must stay hidden. */
export const previewJobs = (puzzle: Puzzle, hour: number): ShiftJob[] =>
  hour >= LAST_HOUR ? [] : puzzle.jobs.filter((j) => j.arrives === hour + 1);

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
export const draftAssignment = (state: PlayState): Assignment | null =>
  state.selectedJobId === null || state.draftWorkerIds.length === 0
    ? null
    : {
        jobId: state.selectedJobId,
        workerIds: state.draftWorkerIds,
        hour: state.hour,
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
          inspectedWorkerId: null,
          armed: false,
        };
      }
      case 'toggleWorker': {
        const { workerId } = action;
        const job = puzzle.jobs.find((j) => j.id === state.selectedJobId);
        if (!job) {
          // No job picked: tapping a badge shows (or hides) its details.
          return {
            ...state,
            inspectedWorkerId:
              state.inspectedWorkerId === workerId ? null : workerId,
          };
        }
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
        const next = draftAssignment(state);
        if (next === null || !canAssign(puzzle, state.assignments, next)) {
          return state;
        }
        return {
          ...state,
          assignments: [...state.assignments, next],
          selectedJobId: null,
          draftWorkerIds: [],
          inspectedWorkerId: null,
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
      case 'arm':
        return { ...state, armed: true };
      case 'nextHour': {
        if (state.hour >= LAST_HOUR) return state;
        return {
          hour: state.hour + 1,
          assignments: state.assignments,
          selectedJobId: null,
          draftWorkerIds: [],
          inspectedWorkerId: null,
          armed: false,
          expiredCount: expiringJobs(puzzle, state.hour, state.assignments)
            .length,
        };
      }
    }
  };
