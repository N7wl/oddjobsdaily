import { redis } from '@devvit/web/server';
import { allApplicants, computeModifiers } from '../../shared/engine';
import type {
  CommunityStats,
  Puzzle,
  ShiftResult,
} from '../../shared/types';
import { toCount } from './guards';
import { parsePickField, pickField, picksKey, scoresKey, statsKey, useKey } from './keys';

/** Ids of the day's regulars: the only applicants community modifiers touch. */
export const regularIdsOf = (puzzle: Puzzle): string[] =>
  puzzle.workers.filter((w) => w.regular).map((w) => w.id);

/** Usage counts for exactly the given applicants (0 when never sent). */
export const loadWorkerUse = async (
  day: string,
  workerIds: string[]
): Promise<Record<string, number>> => {
  const raw = await redis.hGetAll(useKey(day));
  const use: Record<string, number> = {};
  for (const id of workerIds) use[id] = toCount(raw[id]);
  return use;
};

/**
 * Rebuilds picks[jobId][teamKey or 'missed'] from every field of the picks
 * hash. Every puzzle post gets an entry (possibly empty); fields for other
 * post ids are ignored.
 */
const buildPicks = (
  puzzle: Puzzle,
  rawPicks: Record<string, string>
): Record<string, Record<string, number>> => {
  const picks: Record<string, Record<string, number>> = {};
  for (const job of puzzle.jobs) picks[job.id] = {};
  for (const [field, value] of Object.entries(rawPicks)) {
    const parsed = parsePickField(field);
    if (!parsed) continue;
    const forJob = picks[parsed.jobId];
    const count = toCount(value);
    if (forJob && count > 0) forJob[parsed.choice] = count;
  }
  return picks;
};

/** How many players have finished the day's shift (0 when none). */
export const countClockedIn = async (day: string): Promise<number> =>
  toCount(await redis.hGet(statsKey(day), 'players'));

export const getCommunity = async (puzzle: Puzzle): Promise<CommunityStats> => {
  const { day } = puzzle;
  const applicantIds = allApplicants(puzzle).map((w) => w.id);
  const [stats, rawPicks, workerUse, rawScores] = await Promise.all([
    redis.hGetAll(statsKey(day)),
    redis.hGetAll(picksKey(day)),
    loadWorkerUse(day, applicantIds),
    redis.hGetAll(scoresKey(day)),
  ]);

  const scoreCounts: Record<string, number> = {};
  for (const [score, count] of Object.entries(rawScores)) {
    const n = toCount(count);
    if (n > 0 && Number.isFinite(Number(score))) scoreCounts[score] = n;
  }

  const players = toCount(stats.players);
  return {
    day,
    players,
    avgScore: players > 0 ? Math.round(toCount(stats.scoreSum) / players) : 0,
    scoreCounts,
    picks: buildPicks(puzzle, rawPicks),
    workerUse,
    tomorrow: computeModifiers(regularIdsOf(puzzle), workerUse),
  };
};

/**
 * Adds one finished shift to the day's totals. Call once per player.
 * Each post adds one pick for who was sent (or 'missed'), and each applicant
 * sent goes up by one use.
 */
export const recordPlay = async (
  day: string,
  result: ShiftResult
): Promise<void> => {
  const writes: Promise<number>[] = [
    redis.hIncrBy(statsKey(day), 'players', 1),
    redis.hIncrBy(statsKey(day), 'scoreSum', result.score),
    redis.hIncrBy(scoresKey(day), String(result.score), 1),
  ];
  for (const job of result.jobs) {
    writes.push(
      redis.hIncrBy(picksKey(day), pickField(job.jobId, job.workerIds), 1)
    );
    for (const workerId of new Set(job.workerIds)) {
      writes.push(redis.hIncrBy(useKey(day), workerId, 1));
    }
  }
  await Promise.all(writes);
};
