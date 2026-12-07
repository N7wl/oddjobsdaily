// Pure play-state logic for one shift. The rules themselves live in
// src/shared/engine.ts; this module only tracks what the player is doing.
import {
  canAssign,
  earnedFor,
  previewRating,
  workerFreeAt,
} from '../../shared/engine';
import type { Assignment, Puzzle, ShiftJob } from '../../shared/types';

export const LAST_HOUR = 7;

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

/** Only the very next hour's arrivals; later jobs must stay hidden. */
export const previewJobs = (puzzle: Puzzle, hour: number): ShiftJob[] =>
  hour >= LAST_HOUR ? [] : puzzle.jobs.filter((j) => j.arrives === hour + 1);

export const isFree = (
  puzzle: Puzzle,
  assignments: Assignment[],
  workerId: string,
  hour: number
): boolean => workerFreeAt(puzzle, assignments, workerId) <= hour;

/** Predicted pay for everything sent so far. */
export const earnedSoFar = (
  puzzle: Puzzle,
  assignments: Assignment[]
): number =>
  assignments.reduce((sum, a) => {
    const job = puzzle.jobs.find((j) => j.id === a.jobId);
    if (!job) return sum;
    return (
      sum + earnedFor(job.pay, previewRating(puzzle, a.workerIds, a.jobId))
    );
  }, 0);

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

/** Every team of 1..max workers drawn from ids, in roster order. */
const teamsUpTo = (ids: string[], max: number): string[][] => {
  const out: string[][] = [];
  const walk = (rest: string[], team: string[]) => {
    rest.forEach((id, i) => {
      const next = [...team, id];
      out.push(next);
      if (next.length < max) walk(rest.slice(i + 1), next);
    });
  };
  walk(ids, []);
  return out;
};

/**
 * Expiring jobs that could still get a team earning more than $0 from the
 * workers free right now. These make "Next hour" ask for a second tap.
 */
export const savableExpiring = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): ShiftJob[] => {
  const free = puzzle.workers
    .map((w) => w.id)
    .filter((id) => isFree(puzzle, assignments, id, hour));
  if (free.length === 0) return [];
  return expiringJobs(puzzle, hour, assignments).filter((job) =>
    teamsUpTo(free, job.teamMax).some(
      (workerIds) =>
        canAssign(puzzle, assignments, { jobId: job.id, workerIds, hour }) &&
        earnedFor(job.pay, previewRating(puzzle, workerIds, job.id)) > 0
    )
  );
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
        if (
          state.draftWorkerIds.length >= job.teamMax ||
          !isFree(puzzle, state.assignments, workerId, state.hour)
        ) {
          return state;
        }
        return {
          ...state,
          draftWorkerIds: [...state.draftWorkerIds, workerId],
          armed: false,
        };
      }
      case 'sendTeam': {
        if (state.selectedJobId === null || state.draftWorkerIds.length === 0)
          return state;
        const next: Assignment = {
          jobId: state.selectedJobId,
          workerIds: state.draftWorkerIds,
          hour: state.hour,
        };
        if (!canAssign(puzzle, state.assignments, next)) return state;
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
