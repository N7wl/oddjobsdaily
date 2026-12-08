// Career ranks and the daily grade. Progression only: nothing here touches
// scoring, the fit %, the roll, the solver or the perfect score.
import type { ShiftResult } from './types.ts';

/** One rank: its title and the lifetime fees that earn it. */
export type RankDef = { title: string; minFees: number };

/**
 * The seven titles in order, by lifetime fees. Tuned against the sensible
 * player (src/shared/sensible.ts), who earns about $540 a shift ($450-690):
 * a first shift of $300-500 already makes Recruiter, and Chief Vibes Officer
 * takes about 28 days of daily play (about a month for a slightly weaker
 * player).
 */
export const RANKS: readonly RankDef[] = [
  { title: 'Junior Recruiter', minFees: 0 },
  { title: 'Recruiter', minFees: 250 },
  { title: 'Senior Recruiter', minFees: 1500 },
  { title: 'Lead Recruiter', minFees: 4000 },
  { title: 'Talent Partner', minFees: 7500 },
  { title: 'Head of People', minFees: 11000 },
  { title: 'Chief Vibes Officer', minFees: 15000 },
];

/** A player's lifetime record. `lastDay`/`lastFees`: the last day counted and what it added. */
export type CareerRecord = {
  fees: number;
  hires: number;
  shifts: number;
  lastDay: string;
  lastFees: number;
};

export const EMPTY_CAREER: CareerRecord = { fees: 0, hires: 0, shifts: 0, lastDay: '', lastFees: 0 };

/** What the client gets wherever the streak is returned. */
export type Career = {
  fees: number;
  hires: number;
  shifts: number;
  /** Index into RANKS. */
  rank: number;
  title: string;
  /** Next rank's title and fee threshold; null at the top. */
  nextTitle: string | null;
  nextAt: number | null;
  /** 0-1 of the way from this rank's threshold to the next (1 at the top). */
  progress: number;
  /** The last day added to the record and the fees it added. */
  lastDay: string;
  lastFees: number;
};

/** Index of the rank earned by `fees` lifetime. */
export const rankIndexFor = (fees: number): number => {
  let at = 0;
  RANKS.forEach((r, i) => {
    if (fees >= r.minFees) at = i;
  });
  return at;
};

export const rankTitleFor = (fees: number): string => RANKS[rankIndexFor(fees)]?.title ?? 'Junior Recruiter';

export const careerFrom = (record: CareerRecord): Career => {
  const rank = rankIndexFor(record.fees);
  const here = RANKS[rank] ?? { title: 'Junior Recruiter', minFees: 0 };
  const next = RANKS[rank + 1] ?? null;
  const progress =
    next === null ? 1 : Math.max(0, Math.min(1, (record.fees - here.minFees) / (next.minFees - here.minFees)));
  return {
    fees: record.fees,
    hires: record.hires,
    shifts: record.shifts,
    rank,
    title: here.title,
    nextTitle: next?.title ?? null,
    nextAt: next?.minFees ?? null,
    progress,
    lastDay: record.lastDay,
    lastFees: record.lastFees,
  };
};

/** People hired in a shift (each of a hired team counts). */
export const hiresIn = (result: ShiftResult): number =>
  result.jobs.reduce((sum, jr) => sum + jr.outcomes.filter((o) => o.rating !== 'rejected').length, 0);

/**
 * Once-per-day rule. Returns the record with this shift added, or null when
 * it must not count: an archive day (day is not today) or a day already
 * counted (a repeated play, or the same day under another data version).
 */
export const addShift = (
  record: CareerRecord,
  day: string,
  today: string,
  result: ShiftResult
): CareerRecord | null => {
  if (day !== today || record.lastDay === day) return null;
  return {
    fees: record.fees + result.score,
    hires: record.hires + hiresIn(result),
    shifts: record.shifts + 1,
    lastDay: day,
    lastFees: result.score,
  };
};

/**
 * The rank a result screen for `day` should show as "before": when `day` is
 * the last day counted, the record without it. null when the day did not
 * count (no promotion moment then).
 */
export const rankBefore = (career: Career, day: string): number | null =>
  career.lastDay === day ? rankIndexFor(career.fees - career.lastFees) : null;

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

/** Lowest share of the perfect score (percent) for each grade, best first. */
export const GRADES: readonly { grade: Grade; minPct: number; verdict: string }[] = [
  { grade: 'S', minPct: 95, verdict: 'Every seat filled with the right human. HR wants to clone you.' },
  { grade: 'A', minPct: 80, verdict: 'Strong quarter energy. The partners are saying your name in meetings.' },
  { grade: 'B', minPct: 65, verdict: 'Solid shift. Nobody cried in the lobby, mostly.' },
  { grade: 'C', minPct: 45, verdict: 'Some placements stuck. Some are already updating their LinkedIn.' },
  { grade: 'D', minPct: 0, verdict: 'Let us circle back on this one. Possibly forever.' },
];

/** The grade for a score against the perfect score (S at 95%+, D below 45%). */
export const gradeFor = (score: number, perfectScore: number): { grade: Grade; verdict: string } => {
  const pct = perfectScore > 0 ? (100 * score) / perfectScore : 0;
  const hit = GRADES.find((g) => pct >= g.minPct) ?? GRADES[GRADES.length - 1];
  return { grade: hit?.grade ?? 'D', verdict: hit?.verdict ?? '' };
};

/**
 * "You beat N% of today's recruiters": the share of the other players with a
 * lower score, from the day's score counts (score -> players). null when
 * nobody else is counted.
 */
export const beatPercent = (scoreCounts: Record<string, number>, score: number): number | null => {
  let total = 0;
  let below = 0;
  for (const [key, count] of Object.entries(scoreCounts)) {
    const s = Number(key);
    if (!Number.isFinite(s) || count <= 0) continue;
    total += count;
    if (s < score) below += count;
  }
  const others = total - 1;
  if (others <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((100 * below) / others)));
};
