import { redis } from '@devvit/web/server';
import { computeModifiers, generatePuzzle } from '../../shared/engine';
import type { DayModifiers, Puzzle } from '../../shared/types';
import { previousDay } from './day';
import { isPuzzle, isRecord, parseJson } from './guards';
import { puzzleKey } from './keys';
import { loadWorkerUse, regularIdsOf } from './stats';

const NO_MODIFIERS: DayModifiers = { burntOutId: null, firedUpId: null };

/**
 * The day's frozen puzzle, or null. A v4 puzzle frozen before chemistry
 * existed has no rule list; it was solved without rules, so it reads back
 * with an empty one and keeps scoring consistently with its perfectScore.
 */
const readPuzzle = async (day: string): Promise<Puzzle | null> => {
  const parsed = parseJson(await redis.get(puzzleKey(day)));
  if (!isRecord(parsed)) return null;
  const withRules = Array.isArray(parsed.chemistry)
    ? parsed
    : { ...parsed, chemistry: [] };
  return isPuzzle(withRules) ? withRules : null;
};

/**
 * Modifiers for `day`, from the previous day's frozen puzzle and usage. Only
 * the 3 regulars can be burnt out or fired up (generated applicants change
 * every day).
 */
const modifiersFor = async (day: string): Promise<DayModifiers> => {
  const prevDay = previousDay(day);
  const prev = await readPuzzle(prevDay);
  if (!prev) return NO_MODIFIERS;
  const regularIds = regularIdsOf(prev);
  return computeModifiers(regularIds, await loadWorkerUse(prevDay, regularIds));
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
