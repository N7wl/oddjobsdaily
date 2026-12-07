// Pure helpers for the feedback layer: report cards after "Next hour", the
// money counter and the pace meter. Nothing here may reveal anything about
// a job that is still open or a team that is still out (rules 14 and 15).
import type { Rating, ScoringMove } from '../../shared/types';
import type { ReturnedJob } from './shiftState';

// Kept here rather than imported from format.ts, so the unit test can load
// this module on its own under Node.
const money = (n: number): string => `$${n}`;

/** Words in a piece of text, for timing how long it takes to read. */
export const wordCount = (text: string): number =>
  text.split(/\s+/).filter((w) => w.length > 0).length;

/** Report card timing: a base, plus time per word, within bounds (ms). */
export const REPORT_CARD_BASE_MS = 1500;
export const REPORT_CARD_PER_WORD_MS = 250;
export const REPORT_CARD_MIN_MS = 3500;
export const REPORT_CARD_MAX_MS = 8000;

/**
 * How long a report card stays up before the next one: 1.5 s plus 250 ms
 * per word of its title and outcome line, from 3.5 s to 8 s.
 */
export const reportCardMs = (title: string, line: string): number =>
  Math.max(
    REPORT_CARD_MIN_MS,
    Math.min(
      REPORT_CARD_MAX_MS,
      REPORT_CARD_BASE_MS + REPORT_CARD_PER_WORD_MS * (wordCount(title) + wordCount(line))
    )
  );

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
 * The most a finished job could have paid: its pay, or double for a job
 * Larper announced (it pays double when great).
 */
export const possiblePay = (pay: number, move: ScoringMove | undefined): number =>
  move === 'announce' ? pay * 2 : pay;

/**
 * Pace over finished jobs only (teams back, jobs that left with no team).
 * Jobs still open and teams still out add nothing, so the meter never
 * hints at what they pay or how they will go.
 */
export const paceOf = (reports: ReturnedJob[]): Pace =>
  reports.reduce(
    (acc, r) => ({
      earned: acc.earned + r.result.earned,
      possible: acc.possible + possiblePay(r.job.pay, r.result.move),
    }),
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

/**
 * Whole percent of the pay earned, rounded down so 100% means all of it.
 * Integer maths, so 29 of 100 is 29 and not 28.999...
 */
export const pacePercent = (p: Pace): number =>
  p.possible > 0 ? Math.max(0, Math.min(100, Math.floor((p.earned * 100) / p.possible))) : 0;

const NOTHING_OVER = 'No jobs over yet';

/** "37% of the pay so far", or a plain note before any job is over. */
export const paceLabel = (p: Pace): string =>
  p.possible > 0 ? `${pacePercent(p)}% of the pay so far` : NOTHING_OVER;

/** The meter's value text: the exact amounts, then the percent on show. */
export const paceValueText = (p: Pace): string =>
  p.possible > 0
    ? `${money(p.earned)} of ${money(p.possible)} so far, ${pacePercent(p)}%`
    : NOTHING_OVER;

/** "+$30" for a report's pay, "+$0" for nothing. */
export const plusMoney = (n: number): string => `+${money(n)}`;

/** A report card's money: what was earned, and the job's full pay beside it. */
export type CardMoney = { earned: string; of: string | null };

/**
 * "+$27" and "of $90". A great result earns the full pay, so it shows just
 * "+$90"; missed and disaster show "+$0" and "of $90". A mogged job is
 * great ("+$90"). An announced job shows only what it earned: the doubled
 * pay when great ("+$180"), "+$0" when not.
 */
export const cardMoney = (
  earned: number,
  pay: number,
  rating: Rating,
  move?: ScoringMove
): CardMoney => ({
  earned: plusMoney(earned),
  of: rating === 'great' || move === 'announce' ? null : `of ${money(pay)}`,
});

/** The card's money as one line: "+$27 of $90" or "+$90". */
export const cardMoneyText = (m: CardMoney): string => (m.of === null ? m.earned : `${m.earned} ${m.of}`);

/** Ease-out cubic, for the count-up. */
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** The count-up's value at `progress` (0 to 1), in whole dollars. */
export const countValue = (from: number, to: number, progress: number): number => {
  const t = Math.max(0, Math.min(1, progress));
  return t >= 1 ? to : Math.round(from + (to - from) * easeOut(t));
};
