// Pure helpers for the feedback layer: report cards after "Next hour", the
// money counter and the pace meter. Everything is built from results the
// engine has already released (resultsUpTo), so nothing here can reveal
// anything about an open post or an interview that is still running.
import { maxPayOf } from '../../shared/engine.ts';
import type { JobResult, Outcome, Rating, ShiftJob } from '../../shared/types.ts';
import { crowdLine } from './liveHour.ts';

// Kept here rather than imported from format.ts, so this module stays small.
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

/** The colour a result flashes: rejected and missed share red. */
export type Tone = 'great' | 'ok' | 'bad';

export const toneFor = (rating: Rating): Tone =>
  rating === 'great' || rating === 'ok' ? rating : 'bad';

export const hired = (rating: Rating): boolean => rating === 'great' || rating === 'ok';

/** A finished post: heard back from, or closed with nobody sent. */
export type Report = {
  job: ShiftJob;
  result: JobResult;
  /** Hour it was heard back from, or closed. */
  at: number;
};

/** The hour a result became known: interview end, or the post's closing hour. */
export const reportHour = (job: ShiftJob, result: JobResult): number =>
  result.hour === null ? job.arrives + job.patience : result.hour + job.duration;

/** Engine results paired with their posts, in the order given (puzzle order). */
export const reportsOf = (jobs: readonly ShiftJob[], results: readonly JobResult[]): Report[] =>
  results.flatMap((result) => {
    const job = jobs.find((j) => j.id === result.jobId);
    return job ? [{ job, result, at: reportHour(job, result) }] : [];
  });

/**
 * One report card. `earned` and `possible` are what the card adds to the
 * header's total and to the pace meter when it comes up; over a post's
 * cards they add up to the post's earned (chemistry included) and to the
 * most the post could pay.
 */
export type ReportCard = {
  key: string;
  job: ShiftJob;
  result: JobResult;
  at: number;
  rating: Rating;
  earned: number;
  possible: number;
  /** The amount on the card and the full fee it is measured against. */
  shown: number;
  fee: number;
  /** The outcome line (hire line, trait feedback or the missed line). */
  line: string;
  /** Ids of the applicants this card is about (three on a team card). */
  workerIds: string[];
  /** Ids whose hidden trait this card reveals (rejected applicants, never a ghosting). */
  revealedIds: string[];
  /** A rejection that got no email: an empty inbox, the trait stays hidden. */
  ghosted: boolean;
  /** Last card of its post: chemistry lines and empty openings go here. */
  lastOfPost: boolean;
  /** Ids of walk-ins who take a seat because of this card's hires. */
  walkInIds: string[];
} & (
  | { kind: 'applicant'; outcome: Outcome }
  | { kind: 'team' }
  | { kind: 'missed' }
);

const cardsOfReport = ({ job, result, at }: Report): ReportCard[] => {
  const possible = maxPayOf(job);
  if (result.outcomes.length === 0) {
    return [
      {
        kind: 'missed',
        key: `${job.id}:missed`,
        job,
        result,
        at,
        rating: 'missed',
        earned: result.earned,
        possible,
        shown: 0,
        fee: possible,
        line: crowdLine(job),
        workerIds: [],
        revealedIds: [],
        ghosted: false,
        lastOfPost: true,
        walkInIds: [],
      },
    ];
  }
  if (job.team) {
    // One result for all three: the post's earned, never three amounts.
    const rating = result.outcomes[0]?.rating ?? 'rejected';
    const ghosted = result.outcomes[0]?.ghosted === true;
    const shown = result.earned;
    return [
      {
        kind: 'team',
        key: `${job.id}:team`,
        job,
        result,
        at,
        rating,
        earned: result.earned,
        possible,
        shown,
        fee: job.pay,
        line: result.line,
        workerIds: result.outcomes.map((o) => o.workerId),
        revealedIds: hired(rating) || ghosted ? [] : result.outcomes.map((o) => o.workerId),
        ghosted,
        lastOfPost: true,
        walkInIds: [],
      },
    ];
  }
  const lastIndex = result.outcomes.length - 1;
  const before = result.outcomes.slice(0, lastIndex).reduce((sum, o) => sum + o.earned, 0);
  return result.outcomes.map((outcome, i): ReportCard => {
    const last = i === lastIndex;
    return {
      kind: 'applicant',
      key: `${job.id}:${outcome.workerId}`,
      job,
      result,
      at,
      outcome,
      rating: outcome.rating,
      // The last card settles the post: chemistry and unfilled openings.
      earned: last ? result.earned - before : outcome.earned,
      possible: last ? possible - job.pay * lastIndex : job.pay,
      shown: outcome.earned,
      fee: job.pay,
      line: outcome.line,
      workerIds: [outcome.workerId],
      revealedIds: hired(outcome.rating) || outcome.ghosted ? [] : [outcome.workerId],
      ghosted: outcome.ghosted,
      lastOfPost: last,
      walkInIds: [],
    };
  });
};

/**
 * The roll behind a card: the fit % and the number rolled. One for the whole
 * team on the team post. Null on a post nobody was sent to.
 */
export const cardRoll = (card: ReportCard): { fit: number; roll: number } | null => {
  if (card.kind === 'missed') return null;
  const outcome = card.kind === 'applicant' ? card.outcome : card.result.outcomes[0];
  return outcome ? { fit: outcome.fit, roll: outcome.roll } : null;
};

/** How many people a card hired (each hire may bring a walk-in). */
const hiresOn = (card: ReportCard): number => (hired(card.rating) ? card.workerIds.length : 0);

/**
 * Report cards for the hour that just started: everything heard back at
 * `hour` (one card per applicant on a normal post, one for the team post),
 * then every post that closed at `hour` with nobody sent. Posts keep the
 * order given (puzzle order). `arrivalIds` are the walk-ins who took a seat
 * this hour, in queue order; they are handed to the hire cards in turn.
 */
export const cardsFor = (
  reports: readonly Report[],
  hour: number,
  arrivalIds: readonly string[]
): ReportCard[] => {
  const fresh = reports.filter((r) => r.at === hour);
  const sent = fresh.filter((r) => r.result.outcomes.length > 0);
  const missed = fresh.filter((r) => r.result.outcomes.length === 0);
  const cards = [...sent, ...missed].flatMap(cardsOfReport);
  const queue = [...arrivalIds];
  const withWalkIns = cards.map((card) => ({ ...card, walkInIds: queue.splice(0, hiresOn(card)) }));
  // Anyone left over (should not happen) still gets a mention, on the last hire card.
  if (queue.length > 0) {
    for (let i = withWalkIns.length - 1; i >= 0; i--) {
      const card = withWalkIns[i];
      if (card !== undefined && hiresOn(card) > 0) {
        card.walkInIds = [...card.walkInIds, ...queue];
        break;
      }
    }
  }
  return withWalkIns;
};

/**
 * How many report cards came up before `hour` this shift: the place in the
 * day of the first card of `hour`, so each card's wording can differ from
 * the ones before it.
 */
export const cardsBefore = (reports: readonly Report[], hour: number): number =>
  reports.filter((r) => r.at < hour).reduce((sum, r) => sum + cardsOfReport(r).length, 0);

/** Money earned against the most every finished post could pay. */
export type Pace = { earned: number; possible: number };

/**
 * Pace over finished posts only (heard back, or closed with nobody sent).
 * Open posts and running interviews add nothing, so the meter never hints
 * at how they will go.
 */
export const paceOf = (reports: readonly Report[]): Pace =>
  reports.reduce(
    (acc, r) => ({ earned: acc.earned + r.result.earned, possible: acc.possible + maxPayOf(r.job) }),
    { earned: 0, possible: 0 }
  );

/** What the cards after `index` hold back until each one is shown. */
export const withheld = (cards: readonly ReportCard[], index: number): Pace =>
  cards
    .slice(index + 1)
    .reduce((acc, c) => ({ earned: acc.earned + c.earned, possible: acc.possible + c.possible }), {
      earned: 0,
      possible: 0,
    });

export const minusPace = (a: Pace, b: Pace): Pace => ({
  earned: a.earned - b.earned,
  possible: a.possible - b.possible,
});

/** Share of the bar to fill, 0 to 1. Empty until a post is finished. */
export const paceFraction = (p: Pace): number =>
  p.possible > 0 ? Math.max(0, Math.min(1, p.earned / p.possible)) : 0;

/**
 * Whole percent of the fees earned, rounded down so 100% means all of it.
 * Integer maths, so 29 of 100 is 29 and not 28.999...
 */
export const pacePercent = (p: Pace): number =>
  p.possible > 0 ? Math.max(0, Math.min(100, Math.floor((p.earned * 100) / p.possible))) : 0;

const NOTHING_OVER = 'No results yet';

/** "37% of the fees so far", or a plain note before any post is finished. */
export const paceLabel = (p: Pace): string =>
  p.possible > 0 ? `${pacePercent(p)}% of the fees so far` : NOTHING_OVER;

/** The meter's value text: the exact amounts, then the percent on show. */
export const paceValueText = (p: Pace): string =>
  p.possible > 0
    ? `${money(p.earned)} of ${money(p.possible)} so far, ${pacePercent(p)}%`
    : NOTHING_OVER;

/** "+$30" for a report's pay, "+$0" for nothing, "-$10" for a loss. */
export const plusMoney = (n: number): string => (n < 0 ? `-${money(-n)}` : `+${money(n)}`);

/** A report card's money: what was earned, and the full fee beside it. */
export type CardMoney = { earned: string; of: string | null };

/**
 * "+$40", or "+$0" and "of $40". A hire earns the full fee, so it shows just
 * "+$40"; missed and rejected show "+$0" and "of $40".
 */
export const cardMoney = (earned: number, fee: number, rating: Rating): CardMoney => ({
  earned: plusMoney(earned),
  of: hired(rating) ? null : `of ${money(fee)}`,
});

/** The card's money as one line: "+$24 of $40" or "+$40". */
export const cardMoneyText = (m: CardMoney): string => (m.of === null ? m.earned : `${m.earned} ${m.of}`);

/** Ease-out cubic, for the count-up. */
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** The count-up's value at `progress` (0 to 1), in whole dollars. */
export const countValue = (from: number, to: number, progress: number): number => {
  const t = Math.max(0, Math.min(1, progress));
  return t >= 1 ? to : Math.round(from + (to - from) * easeOut(t));
};
