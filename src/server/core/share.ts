import { context, reddit, redis } from '@devvit/web/server';
import { buildShareText } from '../../shared/engine';
import type { Puzzle, ShareResponse } from '../../shared/types';
import { HttpError } from './errors';
import { sharedKey } from './keys';
import { getCareer, getStoredPlay, type Viewer } from './player';

const SHARED_TTL_SECONDS = 60 * 60 * 24 * 14;

/**
 * Posts the comment from the player's own account (user actions, needs
 * `permissions.reddit.asUser: ["SUBMIT_COMMENT"]`). Until the app is approved,
 * Reddit runs `runAs: 'USER'` from the app account for everyone except the app
 * owner; in that case, or if the call fails, the comment says whose shift it is.
 */
const postComment = async (
  postId: NonNullable<typeof context.postId>,
  username: string,
  text: string
): Promise<void> => {
  const attributed = `u/${username}'s shift:\n\n${text}`;
  try {
    const comment = await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    if (comment.authorName.toLowerCase() !== username.toLowerCase()) {
      await comment.edit({ text: attributed });
    }
  } catch (error) {
    console.error('Share as user failed, using the app account:', error);
    await reddit.submitComment({ id: postId, text: attributed, runAs: 'APP' });
  }
};

/** Comments the player's spoiler-free result on the current post, once a day. */
export const shareShift = async (
  viewer: Viewer,
  puzzle: Puzzle
): Promise<ShareResponse> => {
  const { postId } = context;
  const { userId, username } = viewer;
  if (!userId) throw new HttpError(401, 'Log in to share');
  if (!postId) throw new HttpError(400, 'Open a shift post to share');

  const play = await getStoredPlay(puzzle.day, userId);
  if (!play) return { ok: false, message: 'Finish your shift first' };

  const key = sharedKey(puzzle.day, userId);
  if ((await redis.incrBy(key, 1)) !== 1) {
    return { ok: true, message: 'Already shared' };
  }
  try {
    const { title } = await getCareer(userId);
    await postComment(postId, username, buildShareText(puzzle, play.result, title));
    await redis.expire(key, SHARED_TTL_SECONDS);
  } catch (error) {
    await redis.del(key);
    throw error;
  }
  return { ok: true, message: 'Posted to the comments' };
};
