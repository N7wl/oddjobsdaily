import type {
  Assignment,
  JobResult,
  Puzzle,
  ShiftResult,
  SubmitRequest,
} from '../../shared/types';

export type StoredPlay = { result: ShiftResult; assignments: Assignment[] };

/** A shift has at most 14 posts, so 20 leaves room without allowing abuse. */
const MAX_ASSIGNMENTS = 20;
/**
 * The most applicants one send can hold: 2 on a normal post, exactly 3 on the
 * team post. scoreShift checks the exact count per post and that every
 * applicant is a real applicant in the lobby at that hour.
 */
const MAX_TEAM = 3;
/** Content ids are short kebab-case strings; anything longer is garbage. */
const MAX_ID_LENGTH = 64;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasStringId = (value: unknown): boolean =>
  isRecord(value) && typeof value.id === 'string';

const isId = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= MAX_ID_LENGTH;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isId);

const isDistinct = (values: string[]): boolean =>
  new Set(values).size === values.length;

/** 1 to 3 distinct applicant ids. */
const isTeam = (value: unknown): value is string[] =>
  isStringArray(value) &&
  value.length >= 1 &&
  value.length <= MAX_TEAM &&
  isDistinct(value);

/**
 * Minimal structural check for a frozen puzzle read back from Redis.
 * `chemistry` must be there: scoring reads the rules from the puzzle itself.
 */
export const isPuzzle = (value: unknown): value is Puzzle =>
  isRecord(value) &&
  Array.isArray(value.chemistry) &&
  value.chemistry.every(hasStringId) &&
  typeof value.day === 'string' &&
  typeof value.shiftNumber === 'number' &&
  typeof value.perfectScore === 'number' &&
  Array.isArray(value.workers) &&
  value.workers.every(hasStringId) &&
  Array.isArray(value.walkIns) &&
  value.walkIns.every(hasStringId) &&
  Array.isArray(value.jobs) &&
  value.jobs.every(hasStringId);

export const isAssignment = (value: unknown): value is Assignment =>
  isRecord(value) &&
  isId(value.jobId) &&
  isTeam(value.workerIds) &&
  typeof value.hour === 'number' &&
  Number.isInteger(value.hour);

const isAssignments = (value: unknown): value is Assignment[] =>
  Array.isArray(value) &&
  value.length <= MAX_ASSIGNMENTS &&
  value.every(isAssignment);

/** True when no post appears in two assignments. */
export const hasDistinctJobs = (assignments: Assignment[]): boolean =>
  isDistinct(assignments.map((a) => a.jobId));

/** Copies only the known fields, so extra request data is never stored. */
export const cleanAssignments = (assignments: Assignment[]): Assignment[] =>
  assignments.map(({ jobId, workerIds, hour }) => ({
    jobId,
    workerIds: [...workerIds],
    hour,
  }));

/** v4 shape: `workerIds` is who was sent (empty when missed), one outcome each. */
const isJobResult = (value: unknown): value is JobResult =>
  isRecord(value) &&
  typeof value.jobId === 'string' &&
  isStringArray(value.workerIds) &&
  value.workerIds.length <= MAX_TEAM &&
  Array.isArray(value.outcomes) &&
  value.outcomes.every(isRecord) &&
  Array.isArray(value.chemistry) &&
  typeof value.earned === 'number';

const isShiftResult = (value: unknown): value is ShiftResult =>
  isRecord(value) &&
  typeof value.score === 'number' &&
  typeof value.perfectScore === 'number' &&
  typeof value.stars === 'number' &&
  Array.isArray(value.jobs) &&
  value.jobs.every(isJobResult);

export const isStoredPlay = (value: unknown): value is StoredPlay =>
  isRecord(value) &&
  isShiftResult(value.result) &&
  isAssignments(value.assignments);

export const isSubmitRequest = (value: unknown): value is SubmitRequest =>
  isRecord(value) &&
  typeof value.day === 'string' &&
  isAssignments(value.assignments);

export const parseJson = (text: string | undefined | null): unknown => {
  if (!text) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return undefined;
  }
};

export const toCount = (text: string | undefined): number => {
  const n = Number.parseInt(text ?? '', 10);
  return Number.isFinite(n) ? n : 0;
};
