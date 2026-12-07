import { redis } from '@devvit/web/server';
import { computeModifiers, regularIds } from '../../shared/engine';
import type {
  CommunityStats,
  Puzzle,
  ShiftResult,
} from '../../shared/types';
import { toCount } from './guards';
import { parsePickField, pickField, picksKey, statsKey, useKey } from './keys';

/** Usage counts for exactly the given workers (0 when never used). */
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
 * hash. Every puzzle job gets an entry (possibly empty); fields for other job
 * ids are ignored.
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

export const getCommunity = async (puzzle: Puzzle): Promise<CommunityStats> => {
  const { day } = puzzle;
  const workerIds = puzzle.workers.map((w) => w.id);
  const [stats, rawPicks, workerUse] = await Promise.all([
    redis.hGetAll(statsKey(day)),
    redis.hGetAll(picksKey(day)),
    loadWorkerUse(day, workerIds),
  ]);

  const players = toCount(stats.players);
  return {
    day,
    players,
    avgScore: players > 0 ? Math.round(toCount(stats.scoreSum) / players) : 0,
    picks: buildPicks(puzzle, rawPicks),
    workerUse,
    // The wildcard's jobs count in workerUse, but never towards tomorrow.
    tomorrow: computeModifiers(regularIds(puzzle.workers), workerUse),
  };
};

/**
 * Adds one finished shift to the day's totals. Call once per player.
 * Each job adds one pick for its team (or 'missed'), and each team member's
 * use count goes up by one.
 */
export const recordPlay = async (
  day: string,
  result: ShiftResult
): Promise<void> => {
  const writes: Promise<number>[] = [
    redis.hIncrBy(statsKey(day), 'players', 1),
    redis.hIncrBy(statsKey(day), 'scoreSum', result.score),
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
