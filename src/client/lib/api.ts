import type {
  Assignment,
  CommunityStats,
  JobResult,
  PlayerState,
  Puzzle,
  Rating,
  ShareResponse,
  ShiftJob,
  ShiftResponse,
  ShiftResult,
  ShiftWorker,
  SubmitRequest,
  SubmitResponse,
} from '../../shared/types';

export type ApiResult<T> =
  { ok: true; data: T } | { ok: false; status: number; message: string };

type Rec = Record<string, unknown>;
type Guard<T> = (v: unknown) => v is T;

const isRec = (v: unknown): v is Rec =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isArrayOf = <T>(v: unknown, guard: Guard<T>): v is T[] =>
  Array.isArray(v) && v.every(guard);

const RATINGS: string[] = ['great', 'ok', 'messy', 'disaster', 'missed'];
const isRating = (v: unknown): v is Rating => isStr(v) && RATINGS.includes(v);

const isStrArray = (v: unknown): v is string[] => isArrayOf(v, isStr);

// teamMax is the intended crew size only; the client never uses it as a limit.
const TEAM_MAX: unknown[] = [1, 2, 3];

/** A team is 1 to 5 workers (rule 7); a shift has five workers. */
const MAX_TEAM = 5;

const isTeam = (v: unknown, min: number): v is string[] =>
  isStrArray(v) && v.length >= min && v.length <= MAX_TEAM;

/** No move (any saved or stored assignment from before wildcards), or a scoring move. */
const isMoveField = (v: Rec): boolean => !('move' in v) || v.move === 'mog' || v.move === 'announce';

export const isAssignment = (v: unknown): v is Assignment =>
  isRec(v) &&
  isStr(v.jobId) &&
  isTeam(v.workerIds, 1) &&
  isNum(v.hour) &&
  Number.isInteger(v.hour) &&
  isMoveField(v);

const WILDCARD_MOVES: unknown[] = ['mog', 'announce', 'requirements'];

const isWorker = (v: unknown): v is ShiftWorker =>
  isRec(v) &&
  isStr(v.id) &&
  isStr(v.name) &&
  isStr(v.role) &&
  isStr(v.status) &&
  isRec(v.skills) &&
  isNum(v.skills.muscle) &&
  isNum(v.skills.brains) &&
  isNum(v.skills.charm) &&
  isRec(v.quirk) &&
  isStr(v.quirk.text) &&
  isStr(v.quirk.tag) &&
  isNum(v.quirk.mod) &&
  (!('move' in v) || WILDCARD_MOVES.includes(v.move));

const isJob = (v: unknown): v is ShiftJob =>
  isRec(v) &&
  isStr(v.id) &&
  isStr(v.title) &&
  isStr(v.client) &&
  isStr(v.blurb) &&
  isStr(v.why) &&
  isStrArray(v.tags) &&
  isRec(v.needs) &&
  Object.values(v.needs).every(isNum) &&
  TEAM_MAX.includes(v.teamMax) &&
  isNum(v.duration) &&
  isNum(v.pay) &&
  isNum(v.arrives) &&
  isNum(v.patience);

const isPuzzle = (v: unknown): v is Puzzle =>
  isRec(v) &&
  isStr(v.day) &&
  isNum(v.shiftNumber) &&
  isNum(v.perfectScore) &&
  isArrayOf(v.workers, isWorker) &&
  isArrayOf(v.jobs, isJob);

const isJobResult = (v: unknown): v is JobResult =>
  isRec(v) &&
  isStr(v.jobId) &&
  isTeam(v.workerIds, 0) &&
  (v.hour === null || isNum(v.hour)) &&
  isRating(v.rating) &&
  isNum(v.earned) &&
  isStr(v.line) &&
  isMoveField(v);

const isShiftResult = (v: unknown): v is ShiftResult =>
  isRec(v) &&
  isNum(v.score) &&
  isNum(v.perfectScore) &&
  isNum(v.stars) &&
  v.stars >= 0 &&
  v.stars <= 3 &&
  isArrayOf(v.jobs, isJobResult);

const isPlayer = (v: unknown): v is PlayerState =>
  isRec(v) &&
  isNum(v.streak) &&
  isNum(v.bestStreak) &&
  (v.result === null || isShiftResult(v.result)) &&
  (v.assignments === null || isArrayOf(v.assignments, isAssignment));

const isCommunity = (v: unknown): v is CommunityStats =>
  isRec(v) &&
  isStr(v.day) &&
  isNum(v.players) &&
  isNum(v.avgScore) &&
  isRec(v.picks) &&
  Object.values(v.picks).every(isRec) &&
  isRec(v.workerUse) &&
  isRec(v.tomorrow) &&
  (v.tomorrow.burntOutId === null || isStr(v.tomorrow.burntOutId)) &&
  (v.tomorrow.firedUpId === null || isStr(v.tomorrow.firedUpId));

const isShiftResponse = (v: unknown): v is ShiftResponse =>
  isRec(v) &&
  isPuzzle(v.puzzle) &&
  isPlayer(v.player) &&
  (v.community === null || isCommunity(v.community)) &&
  isStr(v.today) &&
  (v.todayPostUrl === null || isStr(v.todayPostUrl));

const isSubmitResponse = (v: unknown): v is SubmitResponse =>
  isRec(v) &&
  isShiftResult(v.result) &&
  isPlayer(v.player) &&
  isCommunity(v.community);

const isShareResponse = (v: unknown): v is ShareResponse =>
  isRec(v) && typeof v.ok === 'boolean' && isStr(v.message);

const request = async <T>(
  path: string,
  guard: Guard<T>,
  init?: RequestInit
): Promise<ApiResult<T>> => {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'Could not reach the office. Check your connection.',
    };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const message =
      isRec(body) && isStr(body.message) && body.message !== ''
        ? body.message
        : `The office did not answer (error ${res.status}).`;
    return { ok: false, status: res.status, message };
  }
  if (!guard(body)) {
    return {
      ok: false,
      status: res.status,
      message: 'The office sent back paperwork we could not read.',
    };
  }
  return { ok: true, data: body };
};

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body ?? {}),
});

export const getShift = (): Promise<ApiResult<ShiftResponse>> =>
  request('/api/shift', isShiftResponse);

export const postSubmit = (
  body: SubmitRequest
): Promise<ApiResult<SubmitResponse>> =>
  request('/api/submit', isSubmitResponse, post(body));

export const getCommunity = (): Promise<ApiResult<CommunityStats>> =>
  request('/api/community', isCommunity);

export const postShare = (): Promise<ApiResult<ShareResponse>> =>
  request('/api/share', isShareResponse, post());
