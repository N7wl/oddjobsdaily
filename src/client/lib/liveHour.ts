// Live hours: each hour of the shift runs on a real clock. The engine says
// which hour a post opens and how many hours it stays open; this module only
// decides when inside its first hour a post pops up on the map, and how many
// applicants it shows while it is open. Both are fixed per post (hashed from
// the post's day seed and id), so every player sees the same timing and the
// same numbers. Nothing here touches scoring.
import { hashString, mulberry32 } from '../../shared/rng.ts';
import type { ShiftJob } from '../../shared/types.ts';

/** Real seconds one hour of the shift lasts. */
export const HOUR_SECONDS = 90;

/** Pops fall in this part of the hour, so a late post still has time to be read. */
export const POP_FROM = 0.04;
export const POP_TO = 0.62;

/** A number in [0, 1) fixed by the post and a purpose. */
const unit = (job: ShiftJob, what: string): number => mulberry32(hashString(`${job.roll}:${job.id}:${what}`))();

/**
 * When, as a share of its arrival hour (0 to 1), a post pops up. The posts
 * of one hour pop one at a time: the hour's pop window is cut into one stretch
 * per post (in puzzle order) and each pops somewhere inside its own stretch.
 */
export const popShare = (jobs: readonly ShiftJob[], job: ShiftJob): number => {
  const same = jobs.filter((j) => j.arrives === job.arrives);
  const k = Math.max(0, same.findIndex((j) => j.id === job.id));
  const n = Math.max(1, same.length);
  const width = (POP_TO - POP_FROM) / n;
  return POP_FROM + width * (k + 0.15 + 0.7 * unit(job, 'pop'));
};

/**
 * On the map at `hour` with `share` of the hour gone: it opened in an earlier
 * hour, or it opens this hour and its moment has come (or it already popped
 * before a reload: `popped`).
 */
export const hasPopped = (
  jobs: readonly ShiftJob[],
  job: ShiftJob,
  hour: number,
  share: number,
  popped: ReadonlySet<string> = new Set()
): boolean => {
  if (job.arrives < hour) return true;
  if (job.arrives > hour) return false;
  return popped.has(job.id) || share >= popShare(jobs, job);
};

/** Seconds left before the post closes: the rest of this hour plus its later hours. */
export const secondsLeft = (job: ShiftJob, hour: number, share: number): number =>
  Math.max(0, Math.ceil((job.arrives + job.patience - hour - share) * HOUR_SECONDS));

/** "1:05 left", "0:09 left". */
export const timeLeftLabel = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} left`;

/** How many people applied by the time the post closes. */
export const finalApplicants = (job: ShiftJob): number => {
  const big = job.tier === 'big' ? 3 : 1;
  return Math.round((380 + 4600 * unit(job, 'crowd')) * big);
};

/** How many people have applied so far, at `hour` with `share` of it gone. Climbs while the post is open. */
export const applicantCount = (jobs: readonly ShiftJob[], job: ShiftJob, hour: number, share: number): number => {
  const start = popShare(jobs, job);
  const life = job.patience - start;
  const t = Math.min(1, Math.max(0, (hour - job.arrives + share - start) / life));
  const first = 3 + Math.floor(20 * unit(job, 'first'));
  return Math.round(first + (finalApplicants(job) - first) * t ** 1.7);
};

/** "1,204". */
export const countLabel = (n: number): string => n.toLocaleString('en-US');

const CROWD_LINES = [
  'Closed. {n} applicants. They hired the founder\'s cousin.',
  'Closed with {n} applicants. The job went to an internal candidate named "TBD".',
  '{n} people applied. They picked the one who replied "per my last email".',
  'Filled by someone from the {n} applicants who already worked there.',
  'Gone. {n} applicants, and the hiring manager went with his gym buddy.',
  '{n} applications. An AI screener read none of them and picked a LinkedIn influencer.',
  'Closed. {n} applicants. The role was quietly "put on hold" for a reorg.',
  '{n} applicants later, they rehired the guy they laid off in March.',
] as const;

/** The missed line: nobody was sent, so the crowd got it. Fixed per post. */
export const crowdLine = (job: ShiftJob): string => {
  const line = CROWD_LINES[Math.floor(unit(job, 'line') * CROWD_LINES.length)] ?? CROWD_LINES[0];
  return line.replace('{n}', countLabel(finalApplicants(job)));
};

export const CROWD_LINE_COUNT = CROWD_LINES.length;
