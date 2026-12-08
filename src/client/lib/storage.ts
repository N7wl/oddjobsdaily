import { canAssign } from '../../shared/engine.ts';
import type { Assignment, Puzzle } from '../../shared/types.ts';
import { isAssignment } from './api.ts';
import { LAST_HOUR, type SavedProgress } from './shiftState.ts';

// v4 (Now Hiring, recruiter theme): progress saved by v3 and earlier is
// ignored, since it was played against different rules and puzzles. The tips
// key moved too; the tutorial that replaced the tips has its own key below.
export const STORAGE_PREFIX = 'nh:v4:';
const PREFIX = STORAGE_PREFIX;
/**
 * What the player has been shown once. `tour` is the guided first hire; it
 * has its own key (not the old tips' "coach"), so players who saw the old
 * tips get the tutorial once. `reply` and `ghost` are the two later tips.
 */
export type SeenKey = 'tour' | 'reply' | 'ghost';
export const SEEN_KEYS: Record<SeenKey, string> = {
  tour: `${PREFIX}tour`,
  reply: `${PREFIX}tip-reply`,
  ghost: `${PREFIX}tip-ghost`,
};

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
      const next: Assignment = {
        jobId: a.jobId,
        workerIds: [...a.workerIds],
        hour: a.hour,
      };
      if (!canAssign(puzzle, replayed, next)) return null;
      replayed.push(next);
    }
    // Posts of this hour that had already popped stay up; the clock restarts.
    const hour = parsed.hour;
    const poppedRaw: unknown = parsed.popped;
    const popped = Array.isArray(poppedRaw)
      ? puzzle.jobs.filter((j) => j.arrives === hour && poppedRaw.includes(j.id)).map((j) => j.id)
      : [];
    return { hour, assignments: replayed, popped };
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

export const wasSeen = (what: SeenKey): boolean => {
  try {
    return localStorage.getItem(SEEN_KEYS[what]) === '1';
  } catch {
    return false;
  }
};

export const markSeen = (what: SeenKey): void => {
  try {
    localStorage.setItem(SEEN_KEYS[what], '1');
  } catch {
    // Ignore: it will simply show again next time.
  }
};
