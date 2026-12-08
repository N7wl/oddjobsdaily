// Pure play-state logic for one shift. The rules themselves live in
// src/shared/engine.ts; this module only tracks what the player is doing and
// asks the engine who is where (applicantStates), what is legal (canAssign)
// and what has come back (resultsUpTo).
//
// Nothing here may tell the player how an interview will go before it ends.
import { allApplicants, applicantStates, canAssign, resultsUpTo } from '../../shared/engine.ts';
import type {
  ApplicantState,
  Assignment,
  JobResult,
  Puzzle,
  ShiftJob,
  ShiftWorker,
} from '../../shared/types.ts';

export const LAST_HOUR = 7;

/** Hour index at which the shift closes (5pm). */
export const CLOSING_HOUR = LAST_HOUR + 1;

/** Seats in the lobby. */
export const LOBBY_SEATS = 5;

/** What survives a reload. popped: posts of the current hour already on the map. */
export type SavedProgress = { hour: number; assignments: Assignment[]; popped?: string[] };

export type PlayState = {
  hour: number;
  assignments: Assignment[];
  /** The post being filled, or null. */
  selectedJobId: string | null;
  /** The applicants picked for the selected post, in tap order. */
  draftWorkerIds: string[];
  /** "Next hour" was pressed once while posts were about to expire. */
  armed: boolean;
};

export type PlayAction =
  | { type: 'selectJob'; jobId: string }
  | { type: 'closeJob' }
  | { type: 'toggleWorker'; workerId: string }
  | { type: 'send' }
  | { type: 'undoJob'; jobId: string }
  | { type: 'arm' }
  /** keep: the open post's sheet stays open, with its picks, if the post is still open. */
  | { type: 'nextHour'; keep?: boolean };

export const initialPlayState = (saved: SavedProgress | null): PlayState => ({
  hour: saved?.hour ?? 0,
  assignments: saved?.assignments ?? [],
  selectedJobId: null,
  draftWorkerIds: [],
  armed: false,
});

export const findAssignment = (
  assignments: readonly Assignment[],
  jobId: string
): Assignment | undefined => assignments.find((a) => a.jobId === jobId);

/** On the board and still taking people at `hour`. */
export const isOpen = (job: ShiftJob, hour: number): boolean =>
  job.arrives <= hour && hour < job.arrives + job.patience;

/** Hours left before the post closes, counting the current hour. */
export const hoursLeft = (job: ShiftJob, hour: number): number =>
  job.arrives + job.patience - hour;

/** Hour the people sent with `assignment` are heard back from (may be 5pm or later). */
export const backAt = (job: ShiftJob, assignment: Assignment): number =>
  assignment.hour + job.duration;

// ---------------------------------------------------------------------------
// Applicants: who is where, and who sits in which seat
// ---------------------------------------------------------------------------

/** Engine applicantStates, keyed by applicant id. */
export const statesAt = (
  puzzle: Puzzle,
  assignments: readonly Assignment[],
  hour: number
): Map<string, ApplicantState> =>
  new Map(applicantStates(puzzle, assignments, hour).map((s) => [s.workerId, s]));

/** In the building: free in the lobby, or away at an interview. */
const isPresent = (state: ApplicantState | undefined): boolean =>
  state !== undefined && (state.where === 'lobby' || state.where === 'interview');

/** Free to send right now. */
export const isFree = (states: Map<string, ApplicantState>, workerId: string): boolean =>
  states.get(workerId)?.where === 'lobby';

/**
 * One step of seating. Everyone still present keeps their seat, a seat whose
 * applicant left (hired) empties, and newcomers take the empty seats from the
 * left. If there are more newcomers than empty seats the row grows.
 */
export const seatLobby = (
  seats: readonly (string | null)[],
  present: readonly string[]
): (string | null)[] => {
  const next: (string | null)[] = seats.map((id) => (id !== null && present.includes(id) ? id : null));
  for (const id of present) {
    if (next.includes(id)) continue;
    const empty = next.indexOf(null);
    if (empty === -1) next.push(id);
    else next[empty] = id;
  }
  return next;
};

/**
 * The lobby's seats at `hour`: an applicant id, or null for an empty seat.
 * Seats are stable: a walk-in takes a seat a hired applicant left.
 */
export const lobbySeats = (
  puzzle: Puzzle,
  assignments: readonly Assignment[],
  hour: number
): (string | null)[] => {
  const everyone = allApplicants(puzzle);
  let seats: (string | null)[] = Array.from({ length: LOBBY_SEATS }, () => null);
  for (let h = 0; h <= hour; h++) {
    const states = statesAt(puzzle, assignments, h);
    const present = everyone.filter((w) => isPresent(states.get(w.id))).map((w) => w.id);
    seats = seatLobby(seats, present);
  }
  return seats;
};

/** Walk-ins who took a seat exactly at `hour` (queue order). None at 9am. */
export const arrivalsAt = (
  puzzle: Puzzle,
  assignments: readonly Assignment[],
  hour: number
): ShiftWorker[] => {
  if (hour <= 0) return [];
  const before = statesAt(puzzle, assignments, hour - 1);
  const now = statesAt(puzzle, assignments, hour);
  return allApplicants(puzzle).filter(
    (w) => before.get(w.id)?.where === 'queued' && isPresent(now.get(w.id))
  );
};

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

/**
 * open: taking people now. sent: people sent this hour (can still be called
 * back). out: interview running. done: heard back, or closed with nobody
 * sent. Posts that have not opened yet are never shown.
 */
export type PostState = 'open' | 'sent' | 'out' | 'done';

export type BoardItem = {
  job: ShiftJob;
  state: PostState;
  assignment: Assignment | null;
  /** The engine's result, only on a done post. */
  result: JobResult | null;
  /** Hour a done post was heard back from or closed. */
  doneAt: number | null;
};

/**
 * Everything the board shows at `hour`, in arrival order. Posts that have not
 * opened yet are left out. A post whose interview is still
 * running carries no result, so nothing about it leaks.
 */
export const boardItems = (
  puzzle: Puzzle,
  hour: number,
  assignments: readonly Assignment[]
): BoardItem[] => {
  const results = resultsUpTo(puzzle, assignments, hour);
  return puzzle.jobs.flatMap((job): BoardItem[] => {
    const assignment = findAssignment(assignments, job.id) ?? null;
    const result = results.find((r) => r.jobId === job.id) ?? null;
    if (result !== null) {
      const doneAt = assignment !== null ? backAt(job, assignment) : job.arrives + job.patience;
      return [{ job, state: 'done', assignment, result, doneAt }];
    }
    if (assignment !== null) {
      const state: PostState = assignment.hour === hour ? 'sent' : 'out';
      return [{ job, state, assignment, result: null, doneAt: null }];
    }
    if (isOpen(job, hour)) return [{ job, state: 'open', assignment: null, result: null, doneAt: null }];
    return [];
  });
};

/** Open posts with nobody sent that are gone once this hour ends. */
export const expiringJobs = (
  puzzle: Puzzle,
  hour: number,
  assignments: readonly Assignment[]
): ShiftJob[] =>
  puzzle.jobs.filter(
    (job) =>
      !findAssignment(assignments, job.id) &&
      isOpen(job, hour) &&
      (hour >= LAST_HOUR || hoursLeft(job, hour) <= 1)
  );

/**
 * Expiring posts with nobody sent while someone is still free. These make
 * "Next hour" ask for a second tap. Fit is never checked.
 */
export const unfilledExpiring = (
  puzzle: Puzzle,
  hour: number,
  assignments: readonly Assignment[]
): ShiftJob[] => {
  const states = applicantStates(puzzle, assignments, hour);
  return states.some((s) => s.where === 'lobby') ? expiringJobs(puzzle, hour, assignments) : [];
};

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

/** The picked applicants as a send for the selected post, or null. */
export const draftAssignment = (state: PlayState): Assignment | null =>
  state.selectedJobId === null || state.draftWorkerIds.length === 0
    ? null
    : { jobId: state.selectedJobId, workerIds: state.draftWorkerIds, hour: state.hour };

export type SendHint = {
  /** The Send button's text: what it does, or what is still missing. */
  button: string;
  /** A line beside the button. */
  note: string;
};

/**
 * Words for the Send row. Whether the send is legal is the engine's call
 * (canAssign); this only says what the post still wants.
 */
export const sendHint = (job: ShiftJob, names: readonly string[]): SendHint => {
  const picked = names.length;
  const missing = job.slots - picked;
  if (job.team) {
    if (picked === 0) return { button: `Pick ${job.slots} people`, note: 'A team post takes exactly three.' };
    if (missing > 0) {
      return { button: `Pick ${missing} more`, note: `${picked} of ${job.slots} picked. They are judged together.` };
    }
    return { button: 'Send team', note: 'All three are judged together.' };
  }
  if (picked === 0) {
    return {
      button: job.slots === 1 ? 'Pick someone' : `Pick 1 or ${job.slots}`,
      note: job.slots === 1 ? 'Tap the person to send.' : 'Tap who to send. Each is judged alone.',
    };
  }
  if (missing > 0) {
    return {
      button: `Send ${picked}`,
      note: `${missing === 1 ? '1 opening stays' : `${missing} openings stay`} empty. You can add someone.`,
    };
  }
  return { button: picked === 1 ? 'Send' : `Send ${picked}`, note: picked === 1 ? 'Ready to go.' : 'Each is judged alone.' };
};

export const makePlayReducer =
  (puzzle: Puzzle) =>
  (state: PlayState, action: PlayAction): PlayState => {
    switch (action.type) {
      case 'selectJob': {
        // A post with people on it is undone with undoJob, never selected.
        if (findAssignment(state.assignments, action.jobId)) return state;
        const job = puzzle.jobs.find((j) => j.id === action.jobId);
        if (!job || !isOpen(job, state.hour)) return state;
        return { ...state, selectedJobId: action.jobId, draftWorkerIds: [], armed: false };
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
            draftWorkerIds: state.draftWorkerIds.filter((id) => id !== workerId),
            armed: false,
          };
        }
        if (!isFree(statesAt(puzzle, state.assignments, state.hour), workerId)) return state;
        if (state.draftWorkerIds.length >= job.slots) {
          // One opening: a new tap swaps the pick. More: the post is full.
          if (job.slots !== 1) return state;
          return { ...state, draftWorkerIds: [workerId], armed: false };
        }
        return { ...state, draftWorkerIds: [...state.draftWorkerIds, workerId], armed: false };
      }
      case 'send': {
        const next = draftAssignment(state);
        if (next === null || !canAssign(puzzle, state.assignments, next)) return state;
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
        // Only this hour's sends can be called back.
        if (!existing || existing.hour !== state.hour) return state;
        return {
          ...state,
          assignments: state.assignments.filter((a) => a.jobId !== action.jobId),
          armed: false,
        };
      }
      case 'arm':
        return { ...state, armed: true };
      case 'nextHour': {
        if (state.hour >= LAST_HOUR) return state;
        const hour = state.hour + 1;
        const job = puzzle.jobs.find((j) => j.id === state.selectedJobId);
        const keep = action.keep === true && job !== undefined && isOpen(job, hour);
        return {
          hour,
          assignments: state.assignments,
          selectedJobId: keep ? state.selectedJobId : null,
          draftWorkerIds: keep ? state.draftWorkerIds : [],
          armed: false,
        };
      }
    }
  };
