/*
 * REDIS KEY LAYOUT (every key in the app is built here)
 *
 *   puzzle:{day}            string  frozen Puzzle JSON. Written once with
 *                                   set-if-not-exists, then always re-read.
 *   post:day:{postId}       string  day (YYYY-MM-DD) a post belongs to.
 *   day:post:{day}          string  post id (t3_...) of that day's post.
 *   lock:post:{day}         string  counter used as a short-lived lock while
 *                                   the day's post is being created (60 s TTL).
 *   stats:{day}             hash    players -> count, scoreSum -> sum of scores.
 *   picks:{day}             hash    `${jobId}|${workerId or 'missed'}` -> count.
 *   use:{day}               hash    workerId -> number of jobs assigned.
 *   played:{day}:{userId}   hash    single field `data` -> JSON
 *                                   { result, assignments }. Written with
 *                                   hSetNX, so the first submission wins and
 *                                   doubles as the double-submit guard.
 *   user:{userId}           hash    streak, bestStreak, lastDay.
 *   shared:{day}:{userId}   string  counter; 1 = share comment claimed/posted.
 *
 * {day} is the UTC date string, {userId} is context.userId (t2_...).
 */

export const PLAYED_FIELD = 'data';
export const MISSED = 'missed';

export const puzzleKey = (day: string): string => `puzzle:${day}`;
export const postDayKey = (postId: string): string => `post:day:${postId}`;
export const dayPostKey = (day: string): string => `day:post:${day}`;
export const postLockKey = (day: string): string => `lock:post:${day}`;
export const statsKey = (day: string): string => `stats:${day}`;
export const picksKey = (day: string): string => `picks:${day}`;
export const useKey = (day: string): string => `use:${day}`;
export const playedKey = (day: string, userId: string): string =>
  `played:${day}:${userId}`;
export const userKey = (userId: string): string => `user:${userId}`;
export const sharedKey = (day: string, userId: string): string =>
  `shared:${day}:${userId}`;

export const pickField = (jobId: string, workerId: string | null): string =>
  `${jobId}|${workerId ?? MISSED}`;
