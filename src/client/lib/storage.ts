import { canAssign } from '../../shared/engine';
import type { Assignment, Puzzle } from '../../shared/types';
import { LAST_HOUR, type SavedProgress } from './shiftState';

const PREFIX = 'ojd:v1:';
const COACH_KEY = `${PREFIX}coach`;

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isHour = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= LAST_HOUR;

const isAssignment = (v: unknown): v is Assignment =>
  isRec(v) &&
  typeof v.jobId === 'string' &&
  typeof v.workerId === 'string' &&
  isHour(v.hour);

/**
 * Reads the saved progress for the puzzle's day and replays it through the
 * engine. Anything that does not replay cleanly is discarded.
 */
export const loadProgress = (puzzle: Puzzle): SavedProgress | null => {
  try {
    const raw = localStorage.getItem(`${PREFIX}${puzzle.day}`);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRec(parsed) || !isHour(parsed.hour)) return null;
    const list: unknown = parsed.assignments;
    if (!Array.isArray(list) || !list.every(isAssignment)) return null;
    const ordered = [...list].sort((a, b) => a.hour - b.hour);
    const replayed: Assignment[] = [];
    for (const a of ordered) {
      if (a.hour > parsed.hour) return null;
      const next = { jobId: a.jobId, workerId: a.workerId, hour: a.hour };
      if (!canAssign(puzzle, replayed, next)) return null;
      replayed.push(next);
    }
    return { hour: parsed.hour, assignments: replayed };
  } catch {
    return null;
  }
};

export const saveProgress = (day: string, progress: SavedProgress): void => {
  try {
    localStorage.setItem(`${PREFIX}${day}`, JSON.stringify(progress));
  } catch {
    // Storage can be blocked in the iframe; the shift still plays.
  }
};

export const coachSeen = (): boolean => {
  try {
    return localStorage.getItem(COACH_KEY) === '1';
  } catch {
    return false;
  }
};

export const markCoachSeen = (): void => {
  try {
    localStorage.setItem(COACH_KEY, '1');
  } catch {
    // Ignore: the tips will simply show again next time.
  }
};
