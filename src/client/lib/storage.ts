import { canAssign } from '../../shared/engine';
import type { Assignment, Puzzle } from '../../shared/types';
import { isAssignment } from './api';
import { LAST_HOUR, type SavedProgress } from './shiftState';

// v3 (hidden needs, free team size): v1 and v2 progress is ignored, since it
// was played against puzzles with visible needs and capped crews. The tips
// key moves too, so returning players see the new tips once.
const PREFIX = 'ojd:v3:';
const COACH_KEY = `${PREFIX}coach`;

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isHour = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= LAST_HOUR;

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
      const plain: Assignment = {
        jobId: a.jobId,
        workerIds: [...a.workerIds],
        hour: a.hour,
      };
      const next: Assignment = a.move === undefined ? plain : { ...plain, move: a.move };
      if (!canAssign(puzzle, replayed, next)) return null;
      replayed.push(next);
    }
    // Requirements read on a job of this puzzle stay read.
    const peek = parsed.peek;
    if (typeof peek === 'string' && puzzle.jobs.some((j) => j.id === peek)) {
      return { hour: parsed.hour, assignments: replayed, peek };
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

/** Where Open To Work read the requirements this shift, from saved progress. */
export const savedPeek = (day: string): string | null => {
  try {
    const raw = localStorage.getItem(`${PREFIX}${day}`);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return isRec(parsed) && typeof parsed.peek === 'string' ? parsed.peek : null;
  } catch {
    return null;
  }
};

const introKey = (day: string): string => `${PREFIX}wildcard:${day}`;

/** The start-of-shift wildcard card shows once per day per player. */
export const wildcardIntroSeen = (day: string): boolean => {
  try {
    return localStorage.getItem(introKey(day)) === '1';
  } catch {
    // Storage blocked: show it, rather than never.
    return false;
  }
};

export const markWildcardIntroSeen = (day: string): void => {
  try {
    localStorage.setItem(introKey(day), '1');
  } catch {
    // Ignore: it will show again next time.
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
