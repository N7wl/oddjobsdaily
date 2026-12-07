// Pure play-state logic for one shift. The rules themselves live in
// src/shared/engine.ts; this module only tracks what the player is doing.
import { canAssign, previewRating } from '../../shared/engine';
import type { Assignment, Puzzle, Rating, ShiftJob } from '../../shared/types';

export const LAST_HOUR = 7;

export const PAY_PCT: Record<Rating, number> = {
  great: 1,
  ok: 0.6,
  messy: 0.3,
  disaster: 0,
  missed: 0,
};

export type SavedProgress = { hour: number; assignments: Assignment[] };

export type PlayState = {
  hour: number;
  assignments: Assignment[];
  selectedJobId: string | null;
  inspectedWorkerId: string | null;
  /** "Next hour" was pressed once while jobs were about to expire. */
  armed: boolean;
  /** Jobs that expired unassigned at the last hour change. */
  expiredCount: number;
};

export type PlayAction =
  | { type: 'tapJob'; jobId: string }
  | { type: 'tapWorker'; workerId: string }
  | { type: 'arm' }
  | { type: 'advance' };

export const initialPlayState = (saved: SavedProgress | null): PlayState => ({
  hour: saved?.hour ?? 0,
  assignments: saved?.assignments ?? [],
  selectedJobId: null,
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

/** First hour the worker is free again (0 when never sent). */
export const busyUntil = (
  puzzle: Puzzle,
  assignments: Assignment[],
  workerId: string
): number =>
  assignments.reduce((until, a) => {
    if (a.workerId !== workerId) return until;
    const job = puzzle.jobs.find((j) => j.id === a.jobId);
    return job ? Math.max(until, a.hour + job.duration) : until;
  }, 0);

export const isFree = (
  puzzle: Puzzle,
  assignments: Assignment[],
  workerId: string,
  hour: number
): boolean => busyUntil(puzzle, assignments, workerId) <= hour;

export const earnedSoFar = (
  puzzle: Puzzle,
  assignments: Assignment[]
): number =>
  assignments.reduce((sum, a) => {
    const job = puzzle.jobs.find((j) => j.id === a.jobId);
    if (!job) return sum;
    const rating = previewRating(puzzle, a.workerId, a.jobId);
    return sum + Math.round(job.pay * PAY_PCT[rating]);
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

/** Expiring jobs that some worker could still take right now. */
export const savableExpiring = (
  puzzle: Puzzle,
  hour: number,
  assignments: Assignment[]
): ShiftJob[] =>
  expiringJobs(puzzle, hour, assignments).filter((job) =>
    puzzle.workers.some((w) =>
      canAssign(puzzle, assignments, { jobId: job.id, workerId: w.id, hour })
    )
  );

export const makePlayReducer =
  (puzzle: Puzzle) =>
  (state: PlayState, action: PlayAction): PlayState => {
    switch (action.type) {
      case 'tapJob': {
        const existing = findAssignment(state.assignments, action.jobId);
        if (existing) {
          // Only this hour's assignments can be undone.
          if (existing.hour !== state.hour) return state;
          return {
            ...state,
            assignments: state.assignments.filter(
              (a) => a.jobId !== action.jobId
            ),
            armed: false,
          };
        }
        const job = puzzle.jobs.find((j) => j.id === action.jobId);
        if (!job || !isOpen(job, state.hour)) return state;
        return {
          ...state,
          selectedJobId:
            state.selectedJobId === action.jobId ? null : action.jobId,
          inspectedWorkerId: null,
          armed: false,
        };
      }
      case 'tapWorker': {
        const { workerId } = action;
        const sentNow = state.assignments.some(
          (a) => a.workerId === workerId && a.hour === state.hour
        );
        if (sentNow) {
          return {
            ...state,
            assignments: state.assignments.filter(
              (a) => !(a.workerId === workerId && a.hour === state.hour)
            ),
            armed: false,
          };
        }
        const free = isFree(puzzle, state.assignments, workerId, state.hour);
        if (state.selectedJobId === null || !free) {
          return {
            ...state,
            inspectedWorkerId:
              state.inspectedWorkerId === workerId ? null : workerId,
            armed: false,
          };
        }
        const next: Assignment = {
          jobId: state.selectedJobId,
          workerId,
          hour: state.hour,
        };
        if (!canAssign(puzzle, state.assignments, next)) return state;
        return {
          ...state,
          assignments: [...state.assignments, next],
          selectedJobId: null,
          inspectedWorkerId: null,
          armed: false,
        };
      }
      case 'arm':
        return { ...state, armed: true };
      case 'advance': {
        if (state.hour >= LAST_HOUR) return state;
        return {
          hour: state.hour + 1,
          assignments: state.assignments,
          selectedJobId: null,
          inspectedWorkerId: null,
          armed: false,
          expiredCount: expiringJobs(puzzle, state.hour, state.assignments)
            .length,
        };
      }
    }
  };
