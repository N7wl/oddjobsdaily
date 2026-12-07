import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { ensureTodaysPost, postUrl } from '../core/post';

export const menu = new Hono();

menu.post('/post-today', async (c) => {
  try {
    const postId = await ensureTodaysPost();
    return c.json<UiResponse>({ navigateTo: postUrl(postId) }, 200);
  } catch (error) {
    console.error("Error creating today's post:", error);
    return c.json<UiResponse>(
      { showToast: "Could not post today's shift" },
      400
    );
  }
});
