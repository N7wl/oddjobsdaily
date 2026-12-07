import { context, reddit, redis } from '@devvit/web/server';
import { GAME_NAME } from '../../shared/config';
import { shortDate, todayUtc } from './day';
import { dayPostKey, postDayKey, postLockKey } from './keys';
import { getOrCreatePuzzle } from './puzzle';

const LOCK_SECONDS = 60;

export const postTitle = (day: string, shiftNumber: number): string =>
  `${GAME_NAME} #${shiftNumber} - ${shortDate(day)}`;

export const postUrl = (postId: string): string =>
  `https://reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}`;

/**
 * Creates the day's post unless one is already recorded, and freezes the
 * day's puzzle. Returns the post id (t3_...).
 */
export const ensurePostForDay = async (day: string): Promise<string> => {
  const puzzle = await getOrCreatePuzzle(day);
  const existing = await redis.get(dayPostKey(day));
  if (existing) return existing;

  // Menu, install trigger and cron can overlap: only the first caller posts.
  const lock = postLockKey(day);
  if ((await redis.incrBy(lock, 1)) !== 1) {
    const other = await redis.get(dayPostKey(day));
    if (other) return other;
    throw new Error(`Post for ${day} is already being created`);
  }
  await redis.expire(lock, LOCK_SECONDS);

  try {
    const title = postTitle(day, puzzle.shiftNumber);
    const post = await reddit.submitCustomPost({
      title,
      entry: 'default',
      textFallback: {
        text: `${title}. Open this post in the Reddit app or on new Reddit to play today's shift.`,
      },
    });
    await Promise.all([
      redis.set(postDayKey(post.id), day),
      redis.set(dayPostKey(day), post.id),
    ]);
    return post.id;
  } finally {
    await redis.del(lock);
  }
};

/** URL of today's post (UTC), or null while it has not been created yet. */
export const todaysPostUrl = async (): Promise<string | null> => {
  const postId = await redis.get(dayPostKey(todayUtc()));
  return postId ? postUrl(postId) : null;
};

export const ensureTodaysPost = (): Promise<string> =>
  ensurePostForDay(todayUtc());
