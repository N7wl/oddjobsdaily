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

/** The first post of an hour pops about this many seconds in. */
export const POP_FIRST_S = 1;
/** Every post of an hour has popped by this many seconds in. */
export const POP_BY_S = 20;
/** Seconds between one pop and the next, at most. */
const POP_GAP_S = 3.5;

/** A number in [0, 1) fixed by the post and a purpose. */
const unit = (job: ShiftJob, what: string): number => mulberry32(hashString(`${job.roll}:${job.id}:${what}`))();

/** The posts of `job`'s hour that pop before it, and how many pop that hour. */
const placeInHour = (jobs: readonly ShiftJob[], job: ShiftJob): { k: number; n: number } => {
  const same = jobs.filter((j) => j.arrives === job.arrives);
  return { k: Math.max(0, same.findIndex((j) => j.id === job.id)), n: Math.max(1, same.length) };
};

/**
 * When a post pops up, in seconds into its arrival hour. The posts of one
 * hour pop one at a time, in puzzle order, early in the hour so a fast player
 * never moves on before seeing them: the first about POP_FIRST_S in, the
 * rest a few seconds apart (each at a point of its own gap, hashed per post),
 * all before POP_BY_S.
 */
export const popSecond = (jobs: readonly ShiftJob[], job: ShiftJob): number => {
  const { k, n } = placeInHour(jobs, job);
  const u = unit(job, 'pop');
  if (k === 0) return POP_FIRST_S + 0.3 * u;
  const gap = Math.min(POP_GAP_S, (POP_BY_S - POP_FIRST_S - 3) / (n - 1));
  return POP_FIRST_S + 0.3 + gap * (k - 0.15 + 0.3 * u);
};

/** When a post pops, as a share of its arrival hour (0 to 1). */
export const popShare = (jobs: readonly ShiftJob[], job: ShiftJob): number => popSecond(jobs, job) / HOUR_SECONDS;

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
