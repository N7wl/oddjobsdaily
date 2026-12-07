import { redis } from '@devvit/web/server';
import { computeModifiers } from '../../shared/engine';
import type {
  CommunityStats,
  Puzzle,
  ShiftResult,
} from '../../shared/types';
import { toCount } from './guards';
import { MISSED, pickField, picksKey, statsKey, useKey } from './keys';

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

export const getCommunity = async (puzzle: Puzzle): Promise<CommunityStats> => {
  const { day } = puzzle;
  const workerIds = puzzle.workers.map((w) => w.id);
  const [stats, rawPicks, workerUse] = await Promise.all([
    redis.hGetAll(statsKey(day)),
    redis.hGetAll(picksKey(day)),
    loadWorkerUse(day, workerIds),
  ]);

  const picks: Record<string, Record<string, number>> = {};
  for (const job of puzzle.jobs) {
    const forJob: Record<string, number> = {};
    for (const choice of [...workerIds, MISSED]) {
      const count = toCount(rawPicks[pickField(job.id, choice)]);
      if (count > 0) forJob[choice] = count;
    }
    picks[job.id] = forJob;
  }

  const players = toCount(stats.players);
  return {
    day,
    players,
    avgScore: players > 0 ? Math.round(toCount(stats.scoreSum) / players) : 0,
    picks,
    workerUse,
    tomorrow: computeModifiers(workerIds, workerUse),
  };
};

/** Adds one finished shift to the day's totals. Call once per player. */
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
      redis.hIncrBy(picksKey(day), pickField(job.jobId, job.workerId), 1)
    );
    if (job.workerId !== null) {
      writes.push(redis.hIncrBy(useKey(day), job.workerId, 1));
    }
  }
  await Promise.all(writes);
};
