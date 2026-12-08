import { CHEMISTRY_ENABLED } from '../../shared/config';
import { teamKey } from '../../shared/engine';

/*
 * REDIS KEY LAYOUT (every key in the app is built here)
 *
 * Per-day game data carries a schema version {V}, so data written under
 * other rules is never read back or mixed into the counts:
 *
 *   v15c every post's client is a parody of a real company (Oragle);
 *        with chemistry (CHEMISTRY_ENABLED true)
 *   v15  the same without chemistry (CHEMISTRY_ENABLED false)
 *   v14c/v14 2 posts at 9am, then 1 or 2 an hour (live hours), patience
 *        mostly 2, 2 stars from 70%.
 *   v13c/v13 every character has a first name and a type, with ghosting:
 *        up to 3 posts an hour, 2-3 at 9am.
 *   v12c/v12 named each character by their type ("Networker"). A frozen
 *        puzzle holds its applicants, so they are never read: the day
 *        characters got first names was rebuilt. Older:
 *   v12c ghosting (a wide miss gets no email and keeps the trait hidden),
 *        with chemistry (CHEMISTRY_ENABLED true)
 *   v12  ghosting, without chemistry (CHEMISTRY_ENABLED false)
 *   v11c/v11 had no ghosting: every rejection revealed the trait. Older:
 *   v11c "Recruiting Heaven", every character one consistent person, with
 *        chemistry (CHEMISTRY_ENABLED true)
 *   v11  "Recruiting Heaven", every character one consistent person,
 *        without chemistry (CHEMISTRY_ENABLED false)
 *   v10c/v10 dealt each generated applicant a random trait and a CV line
 *        from a shared pool. A frozen puzzle holds its applicants, so they
 *        are never read: the day characters got a fixed trait and CV lines
 *        of their own was rebuilt.
 *   v9c/v9 stored posts without `wants` (the "What they want" lines a
 *        post now shows instead of its needs), so they are never read:
 *        the day the listings shipped was rebuilt with them.
 *   v8c/v8 had no Big Tech post. Their puzzles hold 12 to 14 posts without
 *        one and a perfect score worked out without it, so they are never
 *        read: the day Big Tech posts shipped was rebuilt with one.
 *   v7c/v7 hired by shortfall (0 great, 1 hired at 60% pay, 2+ rejected),
 *        with no luck. Their puzzles carry no roll seeds and a perfect
 *        score worked out under that rule, and their results hold no fit
 *        or roll, so they are never read: the day hiring became a roll
 *        against the fit % was rebuilt.
 *   v6c/v6 dealt generated applicants a random skill build and had the
 *        regulars' old skills. A frozen puzzle holds its applicants, so
 *        they are never read: the day characters got fixed skills, a
 *        stage and an age was rebuilt.
 *   v5c/v5 were the same game before the post, CV and feedback texts were
 *        rewritten. A frozen puzzle holds its texts, so they are never
 *        read: the day of the rewrite was rebuilt with the new lines.
 *   v4c/v4 were "Now Hiring" with first-name applicants (Eddie, Zed,
 *        Marisol). Their frozen puzzles hold the old names, so they are
 *        never read: the day the cast shipped got a fresh puzzle and post.
 *   v1-v3 were the odd-jobs game and are never read.
 *
 * The version follows the flag on purpose. A frozen puzzle carries its own
 * rule list and perfectScore, and every stored result was scored against it,
 * so a day's puzzle, plays and stats must all come from the same setting.
 * Switching CHEMISTRY_ENABLED therefore starts every day afresh under the
 * other version (new puzzle, empty stats, players may play it once more)
 * instead of mixing scores made with and without chemistry. Switching back
 * finds the earlier data untouched.
 *
 *   puzzle:{V}:{day}            string  frozen Puzzle JSON. Written once with
 *                                       set-if-not-exists, then always re-read.
 *   stats:{V}:{day}             hash    players -> count, scoreSum -> sum of scores.
 *   picks:{V}:{day}             hash    `${jobId}|${teamKey}` -> count, where
 *                                       teamKey is the sorted applicant ids sent
 *                                       joined with "+" (e.g. "a03+ada"), or
 *                                       `${jobId}|missed` for a post nobody was
 *                                       sent to. Post ids are kebab-case and
 *                                       never contain "|".
 *   use:{V}:{day}               hash    applicantId -> number of sends. Each
 *                                       applicant counts once per send.
 *   played:{V}:{day}:{userId}   hash    single field `data` -> JSON
 *                                       { result, assignments }. Written with
 *                                       hSetNX, so the first submission wins and
 *                                       doubles as the double-submit guard.
 *   shared:{V}:{day}:{userId}   string  counter; 1 = share comment claimed/posted.
 *
 * The day's Reddit post belongs to the theme, not to the flag: these two
 * carry the FIXED theme version v5, whatever CHEMISTRY_ENABLED or {V} says, so
 * switching the flag never creates a second post for a day, and a subreddit
 * that already has an older post recorded for a day (an odd-jobs post under
 * the unversioned `day:post:{day}`, or a "Now Hiring" post under
 * `day:post:v4:{day}`) gets its own "Recruiting Heaven" post for it.
 *
 *   day:post:v5:{day}           string  post id (t3_...) of that day's post.
 *   lock:post:v5:{day}          string  counter used as a short-lived lock while
 *                                       the day's post is being created (60 s TTL).
 *   opening:v5:{day}            string  counter; 1 = the app's opening comment on
 *                                       that day's post was claimed or posted.
 *
 * Unversioned (the same in every version):
 *
 *   post:day:{postId}           string  day (YYYY-MM-DD) a post belongs to. Old
 *                                       odd-jobs posts still resolve their day.
 *   user:{userId}               hash    streak, bestStreak, lastDay. A second
 *                                       play on the same day (another version)
 *                                       does not move the streak. Also the
 *                                       career: careerFees, careerHires,
 *                                       careerShifts, careerDay (last day
 *                                       counted), careerDayFees (what it added).
 *   career:claim:{day}:{userId} string  counter; 1 = this day's shift was added
 *                                       to the career (once per player per day,
 *                                       whatever the version). 3-day TTL.
 *
 * Per-day, versioned like stats:
 *
 *   scores:{V}:{day}            hash    score -> players with that score, for
 *                                       "You beat N% of today's recruiters".
 * {day} is the UTC date string, {userId} is context.userId (t2_...).
 * Modifiers for day D come from D-1's puzzle and use counts of its 3 regulars
 * under the same version; with no such puzzle for D-1 there are none (so the
 * first day of a new version has no burnt out or fired up regular).
 */

/** Version of the per-day game data: follows CHEMISTRY_ENABLED (see above). */
const V = CHEMISTRY_ENABLED ? 'v15c' : 'v15';
/** Version of the day's post keys: the theme, never the chemistry flag. */
const POST_V = 'v5';

export const PLAYED_FIELD = 'data';
export const MISSED = 'missed';
/** Separates the job id from the team key in a picks field. */
export const PICK_SEPARATOR = '|';

export const puzzleKey = (day: string): string => `puzzle:${V}:${day}`;
export const scoresKey = (day: string): string => `scores:${V}:${day}`;
export const careerClaimKey = (day: string, userId: string): string =>
  `career:claim:${day}:${userId}`;
export const statsKey = (day: string): string => `stats:${V}:${day}`;
export const picksKey = (day: string): string => `picks:${V}:${day}`;
export const useKey = (day: string): string => `use:${V}:${day}`;
export const playedKey = (day: string, userId: string): string =>
  `played:${V}:${day}:${userId}`;
export const sharedKey = (day: string, userId: string): string =>
  `shared:${V}:${day}:${userId}`;

export const postDayKey = (postId: string): string => `post:day:${postId}`;
export const dayPostKey = (day: string): string =>
  `day:post:${POST_V}:${day}`;
export const postLockKey = (day: string): string =>
  `lock:post:${POST_V}:${day}`;
export const openingKey = (day: string): string =>
  `opening:${POST_V}:${day}`;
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
