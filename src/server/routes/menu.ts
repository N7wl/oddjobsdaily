import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { todayUtc } from '../core/day';
import { ensureTodaysPost, postOpeningComment, postUrl } from '../core/post';

export const menu = new Hono();

menu.post('/post-today', async (c) => {
  try {
    const postId = await ensureTodaysPost();
    // A post made before the opening comment existed (or whose comment
    // failed) gets it now; once posted this does nothing.
    await postOpeningComment(todayUtc(), postId);
    return c.json<UiResponse>({ navigateTo: postUrl(postId) }, 200);
  } catch (error) {
    console.error("Error creating today's post:", error);
    return c.json<UiResponse>(
      { showToast: "Could not post today's shift" },
      400
    );
  }
});
