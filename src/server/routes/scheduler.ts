import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { ensureTodaysPost } from '../core/post';

export const scheduler = new Hono();

/** Cron "5 0 * * *" (00:05 UTC): creates the day's post if it is missing. */
scheduler.post('/daily-post', async (c) => {
  try {
    const postId = await ensureTodaysPost();
    return c.json<TaskResponse>({ status: 'ok', postId }, 200);
  } catch (error) {
    console.error('Daily post task failed:', error);
    return c.json<TaskResponse>({ status: 'error' }, 500);
  }
});
