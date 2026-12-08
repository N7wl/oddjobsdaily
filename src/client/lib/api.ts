import type { Career } from '../../shared/career.ts';
import type {
  Assignment,
  ChemistryHit,
  CommunityStats,
  JobResult,
  Outcome,
  PlayerState,
  Puzzle,
  Rating,
  ShareResponse,
  ShiftJob,
  ShiftResponse,
  SplashResponse,
  ShiftResult,
  ShiftWorker,
  SubmitRequest,
  SubmitResponse,
} from '../../shared/types.ts';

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

const RATINGS: string[] = ['great', 'ok', 'rejected', 'missed'];
const isRating = (v: unknown): v is Rating => isStr(v) && RATINGS.includes(v);

const isStrArray = (v: unknown): v is string[] => isArrayOf(v, isStr);

const SLOTS: unknown[] = [1, 2, 3];

/** The most people one send can hold: the team post's three. */
const MAX_SEND = 3;

const isSend = (v: unknown, min: number): v is string[] =>
  isStrArray(v) && v.length >= min && v.length <= MAX_SEND;

export const isAssignment = (v: unknown): v is Assignment =>
  isRec(v) &&
  isStr(v.jobId) &&
  isSend(v.workerIds, 1) &&
  isNum(v.hour) &&
  Number.isInteger(v.hour);

const isWorker = (v: unknown): v is ShiftWorker =>
  isRec(v) &&
  isStr(v.id) &&
  isStr(v.name) &&
  isStr(v.role) &&
  isStr(v.bio) &&
  isStr(v.status) &&
  typeof v.regular === 'boolean' &&
  isRec(v.skills) &&
  isNum(v.skills.muscle) &&
  isNum(v.skills.brains) &&
  isNum(v.skills.charm) &&
  isRec(v.quirk) &&
  isStr(v.quirk.id) &&
  isStr(v.quirk.text) &&
  isStr(v.quirk.tag) &&
  isNum(v.quirk.mod) &&
  isStr(v.quirk.feedback);

const isJob = (v: unknown): v is ShiftJob =>
  isRec(v) &&
  isStr(v.id) &&
  isStr(v.title) &&
  isStr(v.client) &&
  isStr(v.blurb) &&
  (v.wants === undefined || isStrArray(v.wants)) &&
  isStr(v.role) &&
  isStrArray(v.tags) &&
  isRec(v.needs) &&
  Object.values(v.needs).every(isNum) &&
  SLOTS.includes(v.slots) &&
  typeof v.team === 'boolean' &&
  (v.tier === undefined || v.tier === 'normal' || v.tier === 'big') &&
  isNum(v.duration) &&
  isNum(v.pay) &&
  isRec(v.lines) &&
  isStr(v.lines.great) &&
  isStr(v.lines.ok) &&
  isStr(v.lines.missed) &&
  isNum(v.arrives) &&
  isNum(v.patience);

const isPuzzle = (v: unknown): v is Puzzle =>
  isRec(v) &&
  isStr(v.day) &&
  isNum(v.shiftNumber) &&
  isNum(v.perfectScore) &&
  isArrayOf(v.workers, isWorker) &&
  isArrayOf(v.walkIns, isWorker) &&
  isArrayOf(v.jobs, isJob);

const isOutcome = (v: unknown): v is Outcome =>
  isRec(v) &&
  isStr(v.workerId) &&
  isRating(v.rating) &&
  v.rating !== 'missed' &&
  isNum(v.earned) &&
  isStr(v.line) &&
  isNum(v.fit) &&
  isNum(v.roll);

const isChemistryHit = (v: unknown): v is ChemistryHit =>
  isRec(v) &&
  isStr(v.ruleId) &&
  isStrArray(v.workerIds) &&
  v.workerIds.length === 2 &&
  isNum(v.bonus) &&
  isStr(v.line);

const isJobResult = (v: unknown): v is JobResult =>
  isRec(v) &&
  isStr(v.jobId) &&
  isSend(v.workerIds, 0) &&
  (v.hour === null || isNum(v.hour)) &&
  isArrayOf(v.outcomes, isOutcome) &&
  isNum(v.missedSlots) &&
  isArrayOf(v.chemistry, isChemistryHit) &&
  isNum(v.earned) &&
  isStr(v.line);

const isShiftResult = (v: unknown): v is ShiftResult =>
  isRec(v) &&
  isNum(v.score) &&
  isNum(v.perfectScore) &&
  isNum(v.stars) &&
  v.stars >= 0 &&
  v.stars <= 3 &&
  isArrayOf(v.jobs, isJobResult);

const isCareer = (v: unknown): v is Career =>
  isRec(v) &&
  isNum(v.fees) &&
  isNum(v.hires) &&
  isNum(v.shifts) &&
  isNum(v.rank) &&
  isStr(v.title) &&
  (v.nextTitle === null || isStr(v.nextTitle)) &&
  (v.nextAt === null || isNum(v.nextAt)) &&
  isNum(v.progress) &&
  isStr(v.lastDay) &&
  isNum(v.lastFees);

const isPlayer = (v: unknown): v is PlayerState =>
  isRec(v) &&
  isNum(v.streak) &&
  isNum(v.bestStreak) &&
  isCareer(v.career) &&
  (v.result === null || isShiftResult(v.result)) &&
  (v.assignments === null || isArrayOf(v.assignments, isAssignment));

const isCommunity = (v: unknown): v is CommunityStats =>
  isRec(v) &&
  isStr(v.day) &&
  isNum(v.players) &&
  isNum(v.avgScore) &&
  isRec(v.scoreCounts) &&
  Object.values(v.scoreCounts).every(isNum) &&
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

const isSplashResponse = (v: unknown): v is SplashResponse =>
  isRec(v) &&
  isStr(v.day) &&
  isStr(v.today) &&
  isNum(v.shiftNumber) &&
  isRec(v.headline) &&
  (v.headline.company === null || isStr(v.headline.company)) &&
  isStr(v.headline.teaser) &&
  isNum(v.clockedIn) &&
  (v.streak === null || isNum(v.streak)) &&
  (v.career === null || isCareer(v.career)) &&
  (v.result === null || isShiftResult(v.result)) &&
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
      message: 'Could not reach the agency. Check your connection.',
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
        : `The agency did not answer (error ${res.status}).`;
    return { ok: false, status: res.status, message };
  }
  if (!guard(body)) {
    return {
      ok: false,
      status: res.status,
      message: 'The agency sent back paperwork we could not read.',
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

export const getSplash = (): Promise<ApiResult<SplashResponse>> =>
  request('/api/splash', isSplashResponse);

export const postSubmit = (
  body: SubmitRequest
): Promise<ApiResult<SubmitResponse>> =>
  request('/api/submit', isSubmitResponse, post(body));

export const getCommunity = (): Promise<ApiResult<CommunityStats>> =>
  request('/api/community', isCommunity);

export const postShare = (): Promise<ApiResult<ShareResponse>> =>
  request('/api/share', isShareResponse, post());
