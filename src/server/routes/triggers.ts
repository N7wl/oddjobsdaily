import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { ensureTodaysPost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const postId = await ensureTodaysPost();
    return c.json<TriggerResponse>(
      { status: 'success', message: `Today's post is ${postId}` },
      200
    );
  } catch (error) {
    console.error('Error creating post on install:', error);
    return c.json<TriggerResponse>(
      { status: 'error', message: 'Failed to create post' },
      400
    );
  }
});
