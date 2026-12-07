import { redis } from '@devvit/web/server';
import { computeModifiers, generatePuzzle, regularIds } from '../../shared/engine';
import type { DayModifiers, Puzzle } from '../../shared/types';
import { previousDay } from './day';
import { isPuzzle, parseJson } from './guards';
import { puzzleKey } from './keys';
import { loadWorkerUse } from './stats';

const NO_MODIFIERS: DayModifiers = { burntOutId: null, firedUpId: null };

const readPuzzle = async (day: string): Promise<Puzzle | null> => {
  const parsed = parseJson(await redis.get(puzzleKey(day)));
  return isPuzzle(parsed) ? parsed : null;
};

/**
 * Modifiers for `day`, taken from the previous day's frozen puzzle and
 * usage. Only the regulars count: the wildcard is never burnt out or fired up.
 */
const modifiersFor = async (day: string): Promise<DayModifiers> => {
  const prevDay = previousDay(day);
  const prev = await readPuzzle(prevDay);
  if (!prev) return NO_MODIFIERS;
  const workerIds = regularIds(prev.workers);
  return computeModifiers(workerIds, await loadWorkerUse(prevDay, workerIds));
};

/**
 * Returns the day's frozen puzzle, generating it on first use. Concurrent
 * creators all write with set-if-not-exists and then re-read, so everyone
 * converges on the single stored copy.
 */
export const getOrCreatePuzzle = async (day: string): Promise<Puzzle> => {
  const existing = await readPuzzle(day);
  if (existing) return existing;

  const puzzle = generatePuzzle(day, await modifiersFor(day));
  await redis.set(puzzleKey(day), JSON.stringify(puzzle), { nx: true });
  return (await readPuzzle(day)) ?? puzzle;
};
