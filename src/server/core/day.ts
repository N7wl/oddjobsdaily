import { context, redis } from '@devvit/web/server';
import { dayString } from '../../shared/engine';
import { postDayKey } from './keys';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const toDate = (day: string): Date => new Date(`${day}T00:00:00Z`);

export const todayUtc = (): string => dayString(new Date());

export const previousDay = (day: string): string =>
  dayString(new Date(toDate(day).getTime() - DAY_MS));

/** "Dec 7" for "2026-12-07" (UTC). */
export const shortDate = (day: string): string => {
  const date = toDate(day);
  return `${MONTHS[date.getUTCMonth()] ?? ''} ${date.getUTCDate()}`;
};

/** The day stored for the current post, else today UTC. */
export const dayForRequest = async (): Promise<string> => {
  const { postId } = context;
  const stored = postId ? await redis.get(postDayKey(postId)) : undefined;
  return stored || todayUtc();
};
