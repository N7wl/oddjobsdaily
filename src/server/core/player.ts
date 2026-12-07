import { context, reddit, redis } from '@devvit/web/server';
import { scoreShift } from '../../shared/engine';
import type {
  Assignment,
  PlayerState,
  Puzzle,
  ShiftResult,
  SubmitResponse,
} from '../../shared/types';
import { previousDay, todayUtc } from './day';
import { HttpError } from './errors';
import {
  cleanAssignments,
  hasDistinctJobs,
  isStoredPlay,
  parseJson,
  toCount,
  type StoredPlay,
} from './guards';
import { PLAYED_FIELD, playedKey, userKey } from './keys';
import { getCommunity, recordPlay } from './stats';

export type Viewer = { userId: string | null; username: string };

export const getViewer = async (): Promise<Viewer> => {
  const username = await reddit.getCurrentUsername();
  return {
    userId: username && context.userId ? context.userId : null,
    username: username ?? 'anonymous',
  };
};

export const getStoredPlay = async (
  day: string,
  userId: string
): Promise<StoredPlay | null> => {
  const parsed = parseJson(
    await redis.hGet(playedKey(day, userId), PLAYED_FIELD)
  );
  return isStoredPlay(parsed) ? parsed : null;
};

type Streak = { streak: number; bestStreak: number; lastDay: string };

const readStreak = async (userId: string): Promise<Streak> => {
  const raw = await redis.hGetAll(userKey(userId));
  return {
    streak: toCount(raw.streak),
    bestStreak: toCount(raw.bestStreak),
    lastDay: raw.lastDay ?? '',
  };
};

/** A streak only shows while the last played day is today or yesterday (UTC). */
const liveStreak = (s: Streak, today: string): number =>
  s.lastDay === today || s.lastDay === previousDay(today) ? s.streak : 0;

/** Moves the streak for a shift finished today. No-op for older days. */
const bumpStreak = async (userId: string, day: string): Promise<void> => {
  const today = todayUtc();
  if (day !== today) return;
  const current = await readStreak(userId);
  if (current.lastDay === today) return;
  const streak = current.lastDay === previousDay(today) ? current.streak + 1 : 1;
  await redis.hSet(userKey(userId), {
    streak: String(streak),
    bestStreak: String(Math.max(current.bestStreak, streak)),
    lastDay: today,
  });
};

export const getPlayerState = async (
  viewer: Viewer,
  day: string
): Promise<PlayerState> => {
  if (!viewer.userId) {
    return {
      username: viewer.username,
      streak: 0,
      bestStreak: 0,
      result: null,
      assignments: null,
    };
  }
  const [play, streak] = await Promise.all([
    getStoredPlay(day, viewer.userId),
    readStreak(viewer.userId),
  ]);
  return {
    username: viewer.username,
    streak: liveStreak(streak, todayUtc()),
    bestStreak: streak.bestStreak,
    result: play?.result ?? null,
    assignments: play?.assignments ?? null,
  };
};

/**
 * Re-scores on the server. scoreShift is the legality check (post open at
 * that hour and sent to once; 1..slots applicants on a normal post, exactly 3
 * on the team post; every applicant arrived, not hired and not in an
 * interview) and throws on any illegal send; that message goes back to the
 * player as a 400.
 */
const score = (puzzle: Puzzle, assignments: Assignment[]): ShiftResult => {
  if (!hasDistinctJobs(assignments)) {
    throw new HttpError(400, 'A post can only be sent to once');
  }
  try {
    return scoreShift(puzzle, assignments);
  } catch (error) {
    throw new HttpError(
      400,
      error instanceof Error ? error.message : 'Illegal assignments'
    );
  }
};

/** Scores and stores a shift. The first submission for a day is final. */
export const submitShift = async (
  viewer: Viewer,
  puzzle: Puzzle,
  assignments: Assignment[]
): Promise<SubmitResponse> => {
  const { userId } = viewer;
  if (!userId) throw new HttpError(401, 'Log in to clock in');
  const { day } = puzzle;

  let play = await getStoredPlay(day, userId);
  if (!play) {
    const clean = cleanAssignments(assignments);
    const fresh: StoredPlay = {
      result: score(puzzle, clean),
      assignments: clean,
    };
    // hSetNX is atomic: only one request per player per day gets 1 back, and
    // only that request counts towards stats and the streak.
    const won = await redis.hSetNX(
      playedKey(day, userId),
      PLAYED_FIELD,
      JSON.stringify(fresh)
    );
    if (won === 1) {
      await Promise.all([recordPlay(day, fresh.result), bumpStreak(userId, day)]);
      play = fresh;
    } else {
      play = (await getStoredPlay(day, userId)) ?? fresh;
    }
  }

  const [player, community] = await Promise.all([
    getPlayerState(viewer, day),
    getCommunity(puzzle),
  ]);
  return { result: play.result, player, community };
};
