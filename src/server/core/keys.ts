import { teamKey } from '../../shared/engine';

/*
 * REDIS KEY LAYOUT (every key in the app is built here)
 *
 * Per-day game data carries a schema version (v4 = "Now Hiring" recruiter
 * theme: applicants, walk-ins, job posts), so no v1-v3 (odd-jobs) data is
 * ever read back or mixed into v4 counts.
 *
 *   puzzle:v4:{day}            string  frozen Puzzle JSON. Written once with
 *                                      set-if-not-exists, then always re-read.
 *   stats:v4:{day}             hash    players -> count, scoreSum -> sum of scores.
 *   picks:v4:{day}             hash    `${jobId}|${teamKey}` -> count, where
 *                                      teamKey is the sorted applicant ids sent
 *                                      joined with "+" (e.g. "a03+ada"), or
 *                                      `${jobId}|missed` for a post nobody was
 *                                      sent to. Post ids are kebab-case and
 *                                      never contain "|".
 *   use:v4:{day}               hash    applicantId -> number of sends. Each
 *                                      applicant counts once per send.
 *   played:v4:{day}:{userId}   hash    single field `data` -> JSON
 *                                      { result, assignments }. Written with
 *                                      hSetNX, so the first submission wins and
 *                                      doubles as the double-submit guard.
 *   shared:v4:{day}:{userId}   string  counter; 1 = share comment claimed/posted.
 *
 * Unversioned (the same in every version):
 *
 *   post:day:{postId}          string  day (YYYY-MM-DD) a post belongs to.
 *   day:post:{day}             string  post id (t3_...) of that day's post.
 *   lock:post:{day}            string  counter used as a short-lived lock while
 *                                      the day's post is being created (60 s TTL).
 *   user:{userId}              hash    streak, bestStreak, lastDay. A second
 *                                      play on the same day (v3 then v4) does
 *                                      not move the streak.
 *
 * {day} is the UTC date string, {userId} is context.userId (t2_...).
 * Modifiers for day D come from D-1's v4 puzzle and v4 use counts of its 3
 * regulars only; with no v4 puzzle for D-1 (the first v4 day) there are none.
 */

const V = 'v4';

export const PLAYED_FIELD = 'data';
export const MISSED = 'missed';
/** Separates the job id from the team key in a picks field. */
export const PICK_SEPARATOR = '|';

export const puzzleKey = (day: string): string => `puzzle:${V}:${day}`;
export const statsKey = (day: string): string => `stats:${V}:${day}`;
export const picksKey = (day: string): string => `picks:${V}:${day}`;
export const useKey = (day: string): string => `use:${V}:${day}`;
export const playedKey = (day: string, userId: string): string =>
  `played:${V}:${day}:${userId}`;
export const sharedKey = (day: string, userId: string): string =>
  `shared:${V}:${day}:${userId}`;

export const postDayKey = (postId: string): string => `post:day:${postId}`;
export const dayPostKey = (day: string): string => `day:post:${day}`;
export const postLockKey = (day: string): string => `lock:post:${day}`;
export const userKey = (userId: string): string => `user:${userId}`;

/** The picks field for a post and the applicants sent to it ([] when missed). */
export const pickField = (jobId: string, workerIds: string[]): string =>
  `${jobId}${PICK_SEPARATOR}${workerIds.length > 0 ? teamKey(workerIds) : MISSED}`;

/** Splits a picks field back into job id and choice (team key or 'missed'). */
export const parsePickField = (
  field: string
): { jobId: string; choice: string } | null => {
  const at = field.indexOf(PICK_SEPARATOR);
  if (at <= 0 || at === field.length - 1) return null;
  return { jobId: field.slice(0, at), choice: field.slice(at + 1) };
};
