import type {
  Assignment,
  Puzzle,
  ShiftResult,
  SubmitRequest,
} from '../../shared/types';

export type StoredPlay = { result: ShiftResult; assignments: Assignment[] };

const MAX_ASSIGNMENTS = 20;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasStringId = (value: unknown): boolean =>
  isRecord(value) && typeof value.id === 'string';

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

export const isAssignment = (value: unknown): value is Assignment =>
  isRecord(value) &&
  typeof value.jobId === 'string' &&
  typeof value.workerId === 'string' &&
  typeof value.hour === 'number' &&
  Number.isInteger(value.hour);

const isAssignments = (value: unknown): value is Assignment[] =>
  Array.isArray(value) &&
  value.length <= MAX_ASSIGNMENTS &&
  value.every(isAssignment);

const isShiftResult = (value: unknown): value is ShiftResult =>
  isRecord(value) &&
  typeof value.score === 'number' &&
  typeof value.perfectScore === 'number' &&
  typeof value.stars === 'number' &&
  Array.isArray(value.jobs) &&
  value.jobs.every(
    (job) =>
      isRecord(job) &&
      typeof job.jobId === 'string' &&
      typeof job.rating === 'string'
  );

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
