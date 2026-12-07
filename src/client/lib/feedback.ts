// Pure helpers for the feedback layer: report cards after "Next hour", the
// money counter and the pace meter. Nothing here may reveal anything about
// a job that is still open or a team that is still out (rules 14 and 15).
import type { Rating } from '../../shared/types';
import type { ReturnedJob } from './shiftState';

// Kept here rather than imported from format.ts, so the unit test can load
// this module on its own under Node.
const money = (n: number): string => `$${n}`;

/** How long a report card stays up before the next one, in ms. */
export const REPORT_CARD_MS = 2500;

/** The colour a result flashes: one per rating, disaster and missed share red. */
export type Tone = 'great' | 'ok' | 'messy' | 'bad';

export const toneFor = (rating: Rating): Tone =>
  rating === 'great' || rating === 'ok' || rating === 'messy' ? rating : 'bad';

/**
 * Report cards for the hour that just started: every team that came back
 * at `hour` and every job that left with no team at `hour`. Teams come
 * first, then missed jobs, each in arrival order.
 */
export const cardsFor = (reports: ReturnedJob[], hour: number): ReturnedJob[] =>
  reports
    .filter((r) => r.backAt === hour)
    .sort((a, b) => {
      const missedA = a.result.workerIds.length === 0 ? 1 : 0;
      const missedB = b.result.workerIds.length === 0 ? 1 : 0;
      return missedA - missedB || a.job.arrives - b.job.arrives || (a.job.id < b.job.id ? -1 : 1);
    });

/** Money earned against the full pay of every job that is over. */
export type Pace = { earned: number; possible: number };

/**
 * Pace over finished jobs only (teams back, jobs that left with no team).
 * Jobs still open and teams still out add nothing, so the meter never
 * hints at what they pay or how they will go.
 */
export const paceOf = (reports: ReturnedJob[]): Pace =>
  reports.reduce(
    (acc, r) => ({ earned: acc.earned + r.result.earned, possible: acc.possible + r.job.pay }),
    { earned: 0, possible: 0 }
  );

/** What the cards after `index` hold back until each one is shown. */
export const withheld = (cards: ReturnedJob[], index: number): Pace =>
  paceOf(cards.slice(index + 1));

export const minusPace = (a: Pace, b: Pace): Pace => ({
  earned: a.earned - b.earned,
  possible: a.possible - b.possible,
});

/** Share of the bar to fill, 0 to 1. Empty until a job is over. */
export const paceFraction = (p: Pace): number =>
  p.possible > 0 ? Math.max(0, Math.min(1, p.earned / p.possible)) : 0;

/** "$74 of $210 so far", or a plain note before any job is over. */
export const paceLabel = (p: Pace): string =>
  p.possible > 0 ? `${money(p.earned)} of ${money(p.possible)} so far` : 'No jobs over yet';

/** "+$30" for a report's pay, "+$0" for nothing. */
export const plusMoney = (n: number): string => `+${money(n)}`;

/** Ease-out cubic, for the count-up. */
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** The count-up's value at `progress` (0 to 1), in whole dollars. */
export const countValue = (from: number, to: number, progress: number): number => {
  const t = Math.max(0, Math.min(1, progress));
  return t >= 1 ? to : Math.round(from + (to - from) * easeOut(t));
};
