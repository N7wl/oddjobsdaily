// Pure game engine. No Devvit imports. Used by client and server. See SPEC.md.
// NOTE: relative imports inside src/shared must keep the explicit `.ts`
// extension so `node --test` can load these files directly.
import type {
  Assignment,
  DayModifiers,
  Puzzle,
  Rating,
  ShiftJob,
  ShiftResult,
  ShiftWorker,
} from './types.ts';

export const LAUNCH_DAY = '2026-12-07';

const notImplemented = (): never => {
  throw new Error('not implemented');
};

export const dayString = (_date: Date): string => notImplemented();

export const shiftNumberFor = (_day: string): number => notImplemented();

export const generatePuzzle = (_day: string, _mods: DayModifiers): Puzzle =>
  notImplemented();

export const previewRating = (
  _puzzle: Puzzle,
  _workerId: string,
  _jobId: string
): Rating => notImplemented();

export const canAssign = (
  _puzzle: Puzzle,
  _current: Assignment[],
  _next: Assignment
): boolean => notImplemented();

/** Throws on illegal input. */
export const scoreShift = (
  _puzzle: Puzzle,
  _assignments: Assignment[]
): ShiftResult => notImplemented();

export const solvePerfect = (
  _workers: ShiftWorker[],
  _jobs: ShiftJob[]
): number => notImplemented();

export const computeModifiers = (
  _prevWorkerIds: string[],
  _use: Record<string, number>
): DayModifiers => notImplemented();

export const buildShareText = (_puzzle: Puzzle, _result: ShiftResult): string =>
  notImplemented();
