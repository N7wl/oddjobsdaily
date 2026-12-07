import type {
  Assignment,
  JobResult,
  Puzzle,
  ShiftResult,
  SubmitRequest,
} from '../../shared/types';

export type StoredPlay = { result: ShiftResult; assignments: Assignment[] };

/** A shift has at most 14 jobs, so 20 leaves room without allowing abuse. */
const MAX_ASSIGNMENTS = 20;
/**
 * The largest team: any number of the shift's 5 workers can go on any job.
 * scoreShift checks that every member is a real, free worker of the shift.
 */
const MAX_TEAM = 5;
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

/** 1 to 5 distinct worker ids. */
const isTeam = (value: unknown): value is string[] =>
  isStringArray(value) &&
  value.length >= 1 &&
  value.length <= MAX_TEAM &&
  isDistinct(value);

/** Minimal structural check for a frozen puzzle read back from Redis. */
export const isPuzzle = (value: unknown): value is Puzzle =>
  isRecord(value) &&
  typeof value.day === 'string' &&
  typeof value.shiftNumber === 'number' &&
  typeof value.perfectScore === 'number' &&
  Array.isArray(value.workers) &&
  value.workers.every(hasStringId) &&
  Array.isArray(value.jobs) &&
  value.jobs.every(hasStringId);

/**
 * No move, or one of the two scoring moves. Whether it is today's
 * wildcard's, unused and with the right team is scoreShift's check.
 */
const isMoveField = (value: Record<string, unknown>): boolean =>
  !('move' in value) || value.move === 'mog' || value.move === 'announce';

export const isAssignment = (value: unknown): value is Assignment =>
  isRecord(value) &&
  isId(value.jobId) &&
  isTeam(value.workerIds) &&
  typeof value.hour === 'number' &&
  Number.isInteger(value.hour) &&
  isMoveField(value);

const isAssignments = (value: unknown): value is Assignment[] =>
  Array.isArray(value) &&
  value.length <= MAX_ASSIGNMENTS &&
  value.every(isAssignment);

/** True when no job appears in two assignments. */
export const hasDistinctJobs = (assignments: Assignment[]): boolean =>
  isDistinct(assignments.map((a) => a.jobId));

/**
 * Copies only the known fields, so extra request data is never stored. An
 * assignment with no move stays exactly as it was before wildcards.
 */
export const cleanAssignments = (assignments: Assignment[]): Assignment[] =>
  assignments.map(({ jobId, workerIds, hour, move }) =>
    move === undefined
      ? { jobId, workerIds: [...workerIds], hour }
      : { jobId, workerIds: [...workerIds], hour, move }
  );

/** `workerIds` is the team, empty when the job was missed. */
const isJobResult = (value: unknown): value is JobResult =>
  isRecord(value) &&
  typeof value.jobId === 'string' &&
  typeof value.rating === 'string' &&
  isStringArray(value.workerIds) &&
  value.workerIds.length <= MAX_TEAM;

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
