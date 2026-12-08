import { context, reddit, redis } from '@devvit/web/server';
import { GAME_NAME } from '../../shared/config';
import { openingPrompt } from '../../shared/payoff';
import { shortDate, todayUtc } from './day';
import { dayPostKey, openingKey, postDayKey, postLockKey } from './keys';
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
    await postOpeningComment(day, post.id);
    return post.id;
  } finally {
    await redis.del(lock);
  }
};

const isPostId = (id: string): id is `t3_${string}` => id.startsWith('t3_');

/**
 * The app's first comment on a day's post: a spoiler-free prompt in the
 * game's voice that changes with the day (shared/payoff.ts openingPrompt),
 * pinned when the app may. Once per day (the opening key). Never throws: a
 * failed or forbidden call is logged and the post goes on without it; the
 * claim is released so the menu action can try again.
 */
export const postOpeningComment = async (day: string, postId: string): Promise<void> => {
  const key = openingKey(day);
  try {
    if (!isPostId(postId)) throw new Error(`Not a post id: ${postId}`);
    if ((await redis.incrBy(key, 1)) !== 1) return;
    try {
      const puzzle = await getOrCreatePuzzle(day);
      const comment = await reddit.submitComment({ id: postId, text: openingPrompt(puzzle), runAs: 'APP' });
      try {
        await comment.distinguish(true);
      } catch (error) {
        console.error('Could not pin the opening comment:', error);
      }
    } catch (error) {
      await redis.del(key);
      throw error;
    }
  } catch (error) {
    console.error(`Opening comment for ${day} failed:`, error);
  }
};

/** URL of today's post (UTC), or null while it has not been created yet. */
export const todaysPostUrl = async (): Promise<string | null> => {
  const postId = await redis.get(dayPostKey(todayUtc()));
  return postId ? postUrl(postId) : null;
};

export const ensureTodaysPost = (): Promise<string> =>
  ensurePostForDay(todayUtc());
