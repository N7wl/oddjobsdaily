// Client helpers for the daily wildcard: what its move is called, what it
// does in plain words, and whether it is still unused.
import { MOVES } from '../../shared/content';
import { wildcardOf } from '../../shared/engine';
import type { Puzzle, ShiftResult, ShiftWorker, WildcardMove } from '../../shared/types';
import type { MoveUse } from './shiftState';

export { wildcardOf };

/** The ribbon on the wildcard's badge, pick and card. */
export const WILDCARD_RIBBON = 'WILDCARD';

export type MoveNote = {
  move: WildcardMove;
  /** "Mog", "Thrilled to announce", "Read the requirements". */
  name: string;
  /** One plain sentence: what the move does. */
  does: string;
  /** "Not used yet." or "Used on The Haunted Piano." */
  status: string;
  used: boolean;
};

/** The wildcard's move, explained, with whether and where it was used. */
export const moveNoteFor = (
  puzzle: Puzzle,
  worker: ShiftWorker,
  use: MoveUse
): MoveNote | null => {
  if (worker.move === undefined) return null;
  const { name, does } = MOVES[worker.move];
  const title = use === null ? null : (puzzle.jobs.find((j) => j.id === use.jobId)?.title ?? 'a job');
  return {
    move: worker.move,
    name,
    does,
    status: title === null ? 'Not used yet. It works once a shift.' : `Used on ${title}.`,
    used: title !== null,
  };
};

/**
 * The result screen's line about today's wildcard: where its move was used,
 * or that it never was. `peekJobId` is where Open To Work read the
 * requirements, from this device's saved shift (the server never sees it).
 * Null on a shift with no wildcard.
 */
export const wildcardSummary = (
  puzzle: Puzzle,
  result: ShiftResult,
  peekJobId: string | null
): { name: string; line: string } | null => {
  const wildcard = wildcardOf(puzzle.workers);
  if (wildcard?.move === undefined) return null;
  const titleOf = (jobId: string): string =>
    puzzle.jobs.find((j) => j.id === jobId)?.title ?? 'a job';
  const { name } = wildcard;
  const never = `${name}'s move, ${MOVES[wildcard.move].name}, was never used.`;
  if (wildcard.move === 'requirements') {
    return {
      name,
      line: peekJobId === null ? never : `${name} read the requirements of ${titleOf(peekJobId)}.`,
    };
  }
  const used = result.jobs.find((jr) => jr.move !== undefined);
  if (used === undefined) return { name, line: never };
  const title = titleOf(used.jobId);
  if (used.move === 'mog') return { name, line: `${name} mogged ${title}. It counted as great.` };
  return {
    name,
    line:
      used.rating === 'great'
        ? `${name} announced ${title}. It went great and paid double.`
        : `${name} announced ${title} too early. It paid nothing.`,
  };
};
