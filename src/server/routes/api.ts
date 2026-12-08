import { Hono, type Context } from 'hono';
import type {
  ApiError,
  CommunityStats,
  ShareResponse,
  ShiftResponse,
  SplashResponse,
  SubmitResponse,
} from '../../shared/types';
import { dayForRequest, todayUtc } from '../core/day';
import { HttpError } from '../core/errors';
import { isSubmitRequest } from '../core/guards';
import { getPlayerState, getViewer, submitShift } from '../core/player';
import { todaysPostUrl } from '../core/post';
import { getOrCreatePuzzle } from '../core/puzzle';
import { shareShift } from '../core/share';
import { countClockedIn, getCommunity } from '../core/stats';
import { dailyHeadline } from '../../shared/payoff';

export const api = new Hono();

const fail = (c: Context, where: string, error: unknown) => {
  console.error(`${where} failed:`, error);
  if (error instanceof HttpError) {
    return c.json<ApiError>(
      { status: 'error', message: error.message },
      error.status
    );
  }
  return c.json<ApiError>(
    { status: 'error', message: 'Something went wrong. Try again.' },
    500
  );
};

api.get('/shift', async (c) => {
  try {
    const [day, viewer] = await Promise.all([dayForRequest(), getViewer()]);
    const puzzle = await getOrCreatePuzzle(day);
    const player = await getPlayerState(viewer, day);
    const community = player.result ? await getCommunity(puzzle) : null;
    // An old post stays playable as an archive shift that links to today's.
    const today = todayUtc();
    const todayPostUrl = day === today ? null : await todaysPostUrl();
    return c.json<ShiftResponse>({ puzzle, player, community, today, todayPostUrl });
  } catch (error) {
    return fail(c, 'GET /api/shift', error);
  }
});

/** The feed splash: today's headline, the crowd count and the player's own standing. */
api.get('/splash', async (c) => {
  try {
    const [day, viewer] = await Promise.all([dayForRequest(), getViewer()]);
    const puzzle = await getOrCreatePuzzle(day);
    const today = todayUtc();
    const [player, clockedIn, todayPostUrl] = await Promise.all([
      getPlayerState(viewer, day),
      countClockedIn(day),
      day === today ? Promise.resolve(null) : todaysPostUrl(),
    ]);
    const known = viewer.userId !== null;
    return c.json<SplashResponse>({
      day,
      today,
      shiftNumber: puzzle.shiftNumber,
      headline: dailyHeadline(puzzle),
      clockedIn,
      streak: known ? player.streak : null,
      career: known ? player.career : null,
      result: player.result,
      todayPostUrl,
    });
  } catch (error) {
    return fail(c, 'GET /api/splash', error);
  }
});

api.post('/submit', async (c) => {
  try {
    const body: unknown = await c.req.json().catch(() => undefined);
    if (!isSubmitRequest(body)) throw new HttpError(400, 'Invalid shift data');
    const [day, viewer] = await Promise.all([dayForRequest(), getViewer()]);
    if (!viewer.userId) throw new HttpError(401, 'Log in to clock in');
    if (body.day !== day) throw new HttpError(400, 'That shift has ended');
    const puzzle = await getOrCreatePuzzle(day);
    return c.json<SubmitResponse>(
      await submitShift(viewer, puzzle, body.assignments)
    );
  } catch (error) {
    return fail(c, 'POST /api/submit', error);
  }
});

api.get('/community', async (c) => {
  try {
    const puzzle = await getOrCreatePuzzle(await dayForRequest());
    return c.json<CommunityStats>(await getCommunity(puzzle));
  } catch (error) {
    return fail(c, 'GET /api/community', error);
  }
});

api.post('/share', async (c) => {
  try {
    const [day, viewer] = await Promise.all([dayForRequest(), getViewer()]);
    const puzzle = await getOrCreatePuzzle(day);
    const response = await shareShift(viewer, puzzle);
    return c.json<ShareResponse>(response, response.ok ? 200 : 400);
  } catch (error) {
    console.error('POST /api/share failed:', error);
    const message =
      error instanceof HttpError ? error.message : 'Could not post your shift';
    return c.json<ShareResponse>(
      { ok: false, message },
      error instanceof HttpError ? error.status : 500
    );
  }
});
