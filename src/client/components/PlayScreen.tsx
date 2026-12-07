import { showToast } from '@devvit/web/client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { canAssign, workerFreeAt } from '../../shared/engine';
import type { Assignment, Puzzle, ScoringMove } from '../../shared/types';
import { useCountUp, useReducedMotion } from '../hooks/useMotion';
import { cardMoney, cardMoneyText, cardsFor, minusPace, paceOf, toneFor, withheld } from '../lib/feedback';
import { hourLabel } from '../lib/format';
import { type MapItem, mapItems } from '../lib/mapLayout';
import {
  CLOSING_HOUR,
  LAST_HOUR,
  type ReturnedJob,
  type SavedProgress,
  draftAssignment,
  initialPlayState,
  isFree,
  makePlayReducer,
  moveUseOf,
  progressOf,
  reportJobs,
  returnedJobs,
  unstaffedExpiring,
} from '../lib/shiftState';
import {
  coachSeen,
  markCoachSeen,
  markWildcardIntroSeen,
  saveProgress,
  wildcardIntroSeen,
} from '../lib/storage';
import { moveNoteFor, wildcardOf } from '../lib/wildcard';
import { type CoachStep, coachSteps } from '../lib/coach';
import { CoachMark } from './CoachMarks';
import { EarnChip, EarnedCounter, PaceMeter } from './Earnings';
import { JobSheet } from './JobSheet';
import { PunchClock } from './PunchClock';
import { ReportCards } from './ReportCards';
import { ReportsSheet } from './ReportsSheet';
import { type Recall, TownMap } from './TownMap';
import { WorkerBadge } from './WorkerBadge';
import { WildcardIntro } from './WildcardIntro';
import { WorkerSheet } from './WorkerSheet';

type PlayScreenProps = {
  puzzle: Puzzle;
  saved: SavedProgress | null;
  submitting: boolean;
  /** An old day's post (labelled "Archive shift"). */
  archive: boolean;
  onFinish: (assignments: Assignment[]) => void;
  /**
   * Whether report cards move on by themselves. By default they do, unless
   * the player asked for reduced motion. The dev preview turns it on for
   * its still screenshots, which fake reduced motion.
   */
  timedCards?: boolean;
  /** Dev preview only: hold the start-of-shift spin on a card. */
  introSpin?: boolean;
};

/** The one sheet that may be open. */
export type Sheet =
  | { kind: 'job'; jobId: string }
  | { kind: 'worker'; workerId: string }
  | { kind: 'reports'; focusJobId: string | null };

/** This hour's report cards and the one on show. */
type Cards = { hour: number; list: ReturnedJob[]; index: number };

/** How long the EARNED total takes to count up to a new report. */
const COUNT_MS = 600;
/** How long a called-back team's string takes to wind back (see CSS). */
const RECALL_MS = 420;

export const PlayScreen = ({ puzzle, saved, submitting, archive, onFinish, timedCards, introSpin }: PlayScreenProps) => {
  const reducer = useMemo(() => makePlayReducer(puzzle), [puzzle]);
  const [state, dispatch] = useReducer(reducer, saved, initialPlayState);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [coach, setCoach] = useState<number | null>(() => (coachSeen() ? null : 0));
  const { hour, assignments, selectedJobId, draftWorkerIds, armed, peekJobId } = state;
  const reduced = useReducedMotion();
  const wildcard = wildcardOf(puzzle.workers);
  const steps = coachSteps(wildcard !== undefined);
  const moveUse = moveUseOf(wildcard, assignments, peekJobId);
  // Today's wildcard is shown once per day, never on an archive shift (a
  // finished shift never reaches this screen).
  const [intro, setIntro] = useState(
    () => wildcard !== undefined && !archive && !wildcardIntroSeen(puzzle.day)
  );
  const startShift = useCallback(() => {
    markWildcardIntroSeen(puzzle.day);
    setIntro(false);
  }, [puzzle.day]);
  const [cards, setCards] = useState<Cards | null>(null);
  const [recall, setRecall] = useState<Recall | null>(null);
  const counterRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    saveProgress(puzzle.day, progressOf({ hour, assignments, peekJobId }));
  }, [puzzle.day, hour, assignments, peekJobId]);

  // Only teams that are back are scored on the map (rule 15).
  const returned = useMemo(() => returnedJobs(puzzle, hour, assignments), [puzzle, hour, assignments]);
  const reports = useMemo(() => reportJobs(puzzle, hour, assignments), [puzzle, hour, assignments]);
  const items = useMemo(() => mapItems(puzzle.jobs, hour, assignments), [puzzle.jobs, hour, assignments]);
  const freeAt = useMemo(
    () => Object.fromEntries(puzzle.workers.map((w) => [w.id, workerFreeAt(puzzle, assignments, w.id)])),
    [puzzle, assignments]
  );
  const atRisk = unstaffedExpiring(puzzle, hour, assignments).length;
  const lastHour = hour >= LAST_HOUR;
  const backThisHour = returned.filter((r) => r.backAt === hour).length;

  // Each report's money joins the total when its card comes up, so the
  // counter and the pace meter move with the cards.
  const card = cards?.list[cards.index] ?? null;
  const pace = minusPace(
    paceOf(reports),
    cards ? withheld(cards.list, cards.index) : { earned: 0, possible: 0 }
  );
  const shownEarned = useCountUp(pace.earned, COUNT_MS, !reduced);
  const flash = card ? toneFor(card.result.rating) : null;

  // A tap, "Next report" or the card's own countdown moves on.
  const nextCard = useCallback(() => {
    setCards((c) => (c && c.index + 1 < c.list.length ? { ...c, index: c.index + 1 } : null));
  }, []);

  useEffect(() => {
    if (recall === null) return;
    const id = window.setTimeout(() => setRecall(null), RECALL_MS + 60);
    return () => window.clearTimeout(id);
  }, [recall]);

  // The map slides up to keep the picked slip above the sheet.
  const mainRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const [sheetH, setSheetH] = useState(0);
  const [visibleHeight, setVisibleHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const main = mainRef.current;
    const map = mapRef.current;
    if (sheet === null || !main || !map || sheetH === 0) {
      setVisibleHeight(null);
      return;
    }
    setVisibleHeight(main.clientHeight - sheetH - map.offsetTop - 6);
  }, [sheet, sheetH]);

  const coachAt: CoachStep | null = coach === null ? null : (steps[coach] ?? null);
  const stepCoach = (from: CoachStep) => {
    if (coach === null || coachAt !== from) return;
    if (coach >= steps.length - 1) {
      markCoachSeen();
      setCoach(null);
    } else {
      setCoach(coach + 1);
    }
  };

  const closeSheet = useCallback(() => {
    setSheet(null);
    setSheetH(0);
    dispatch({ type: 'closeJob' });
  }, []);

  const tapSlip = (item: MapItem) => {
    if (submitting) return;
    if (item.state === 'back') {
      dispatch({ type: 'closeJob' });
      setSheet({ kind: 'reports', focusJobId: item.job.id });
      return;
    }
    if (item.state === 'open') {
      stepCoach('slip');
      if (selectedJobId !== item.job.id) dispatch({ type: 'selectJob', jobId: item.job.id });
    } else {
      dispatch({ type: 'closeJob' });
    }
    setSheet({ kind: 'job', jobId: item.job.id });
  };

  const toggleWorker = (workerId: string) => {
    if (submitting) return;
    if (!draftWorkerIds.includes(workerId)) {
      if (!isFree(puzzle, assignments, workerId, hour)) {
        showToast('Still out on a job.');
        return;
      }
      stepCoach('pick');
    }
    dispatch({ type: 'toggleWorker', workerId });
  };

  const sendTeam = (move?: ScoringMove) => {
    if (submitting) return;
    const next = draftAssignment(state, move);
    if (next === null) return;
    // A legality check only (window, busy workers, the move's rules); fit
    // is never checked.
    if (!canAssign(puzzle, assignments, next)) {
      showToast('That team cannot go out on this job right now.');
      return;
    }
    stepCoach('send');
    dispatch(move === undefined ? { type: 'sendTeam' } : { type: 'sendTeam', move });
    setSheet(null);
    setSheetH(0);
  };

  /**
   * The wildcard's scoring move, when the team being built for the open
   * ticket can use it: Mogger alone (Mog) or Larper on the team (announce),
   * the move unused, and the team legal.
   */
  const scoringMoveFor = (jobId: string): ScoringMove | null => {
    const move = wildcard?.move;
    if (wildcard === undefined || moveUse !== null || (move !== 'mog' && move !== 'announce')) return null;
    if (selectedJobId !== jobId || draftWorkerIds.length === 0) return null;
    const fits =
      move === 'mog'
        ? draftWorkerIds.length === 1 && draftWorkerIds[0] === wildcard.id
        : draftWorkerIds.includes(wildcard.id);
    if (!fits) return null;
    const next = draftAssignment(state, move);
    return next !== null && canAssign(puzzle, assignments, next) ? move : null;
  };
  const canRead = wildcard?.move === 'requirements' && moveUse === null;

  const callBack = (jobId: string) => {
    if (submitting) return;
    const team = assignments.find((a) => a.jobId === jobId)?.workerIds ?? [];
    dispatch({ type: 'undoJob', jobId });
    if (!reduced && team.length > 0) setRecall({ jobId, workerIds: team });
    closeSheet();
  };

  const pressNext = () => {
    if (submitting) return;
    if (atRisk > 0 && !armed) {
      dispatch({ type: 'arm' });
      return;
    }
    stepCoach('next');
    if (lastHour) {
      setCards(null);
      onFinish(assignments);
      return;
    }
    // Report cards for whatever finishes as the clock moves on.
    const next = hour + 1;
    const fresh = cardsFor(reportJobs(puzzle, next, assignments), next);
    dispatch({ type: 'nextHour' });
    setCards(fresh.length > 0 ? { hour: next, list: fresh, index: 0 } : null);
  };

  const nextLabel = submitting
    ? 'Clocking out...'
    : armed && atRisk > 0
      ? `${atRisk} ${atRisk === 1 ? 'job' : 'jobs'} will leave - tap again`
      : lastHour
        ? 'End shift'
        : `Next hour · ${hourLabel(hour + 1)}`;

  const sheetItem =
    sheet?.kind === 'job' ? (items.find((i) => i.job.id === sheet.jobId) ?? null) : null;
  const sheetWorker =
    sheet?.kind === 'worker' ? (puzzle.workers.find((w) => w.id === sheet.workerId) ?? null) : null;
  const reportCount = reports.length;
  const freshReports = backThisHour > 0;

  return (
    <div className="screen cork overflow-hidden">
      <main ref={mainRef} className="relative mx-auto flex h-full w-full max-w-[640px] flex-col">
        <header className="clock-housing on-dark relative z-10 flex h-[48px] shrink-0 items-center gap-[6px] pr-0 pl-2">
          <PunchClock hour={hour} archive={archive} />
          <EarnedCounter
            shown={shownEarned}
            target={pace.earned}
            flash={reduced ? null : flash}
            flashKey={cards && card ? `${cards.hour}-${card.job.id}` : 'idle'}
            counterRef={counterRef}
          />
          <button
            type="button"
            className="reports-tab"
            aria-label={`Reports: ${reportCount} finished ${reportCount === 1 ? 'job' : 'jobs'}`}
            data-fresh={freshReports}
            onClick={() => {
              setCards(null);
              dispatch({ type: 'closeJob' });
              setSheet({ kind: 'reports', focusJobId: null });
            }}
          >
            <span aria-hidden="true">Reports</span>
            <span className="reports-count" aria-hidden="true">
              {reportCount}
            </span>
          </button>
          <button
            type="button"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border-0 bg-transparent"
            aria-label="Show the how-to-play tips"
            onClick={() => {
              setCards(null);
              closeSheet();
              setIntro(false);
              setCoach(0);
            }}
          >
            <span aria-hidden="true" className="help-btn flex h-[28px] w-[28px] items-center justify-center text-[15px] leading-none">
              ?
            </span>
          </button>
        </header>
        <PaceMeter pace={pace} />

        <div ref={mapRef} className="relative flex min-h-0 flex-1 flex-col">
          <TownMap
            items={items}
            hour={hour}
            workers={puzzle.workers}
            results={returned.map((r) => r.result)}
            selectedJobId={sheet?.kind === 'job' ? sheet.jobId : null}
            expiredCount={state.expiredCount}
            visibleHeight={visibleHeight}
            spotlight={card && sheet === null ? { jobId: card.job.id, tone: toneFor(card.result.rating) } : null}
            recall={recall}
            onTapSlip={tapSlip}
          />
          {cards && sheet === null && (
            <ReportCards
              cards={cards.list}
              index={cards.index}
              workers={puzzle.workers}
              timed={timedCards ?? !reduced}
              onNext={nextCard}
              onSkip={() => setCards(null)}
            />
          )}
          {coachAt === 'slip' && sheet === null && !intro && (
            <CoachMark step="slip" index={0} count={steps.length} placement="map" onDismiss={() => stepCoach('slip')} />
          )}
          {coachAt === 'wildcard' && sheet === null && !intro && (
            <CoachMark
              step="wildcard"
              index={steps.indexOf('wildcard')}
              count={steps.length}
              placement="above-tray"
              onDismiss={() => stepCoach('wildcard')}
            />
          )}
        </div>

        <section aria-label="Your workers" className="tray shrink-0">
          <div className="grid grid-cols-5 gap-[5px] px-[6px] py-[4px]">
            {puzzle.workers.map((w) => {
              const until = freeAt[w.id] ?? 0;
              return (
                <WorkerBadge
                  key={w.id}
                  worker={w}
                  awayUntil={until > hour ? until : null}
                  onTap={() => {
                    if (submitting) return;
                    if (w.move !== undefined) stepCoach('wildcard');
                    setCards(null);
                    dispatch({ type: 'closeJob' });
                    setSheet({ kind: 'worker', workerId: w.id });
                  }}
                />
              );
            })}
          </div>
        </section>

        <footer className="relative shrink-0 bg-wood px-2 pt-[5px] pb-[8px]">
          {coachAt === 'next' && sheet === null && !intro && (
            <CoachMark
              step="next"
              index={steps.length - 1}
              count={steps.length}
              placement="above-next"
              onDismiss={() => stepCoach('next')}
            />
          )}
          <button
            type="button"
            className="btn-primary on-dark w-full"
            data-armed={armed && atRisk > 0}
            disabled={submitting}
            onClick={pressNext}
          >
            {nextLabel}
          </button>
        </footer>

        {sheetItem && (sheetItem.state === 'open' || sheetItem.state === 'sent' || sheetItem.state === 'out') && (
          <JobSheet
            key={sheetItem.job.id}
            puzzle={puzzle}
            job={sheetItem.job}
            state={sheetItem.state}
            hour={hour}
            closingHour={CLOSING_HOUR}
            assignment={sheetItem.assignment}
            draftWorkerIds={draftWorkerIds}
            freeAt={freeAt}
            coachStep={coachAt === 'pick' ? 1 : coachAt === 'send' ? 2 : null}
            coachCount={steps.length}
            onCoachDismiss={() => {
              if (coachAt !== null) stepCoach(coachAt);
            }}
            onToggleWorker={toggleWorker}
            onSend={() => sendTeam()}
            scoringMove={sheetItem.state === 'open' ? scoringMoveFor(sheetItem.job.id) : null}
            onSendWithMove={(move) => sendTeam(move)}
            canRead={canRead}
            revealed={peekJobId === sheetItem.job.id}
            onRead={() => {
              if (submitting) return;
              dispatch({ type: 'peek', jobId: sheetItem.job.id });
            }}
            onCallBack={() => callBack(sheetItem.job.id)}
            onClose={closeSheet}
            onHeight={setSheetH}
          />
        )}
        {sheetWorker && (
          <WorkerSheet
            worker={sheetWorker}
            hour={hour}
            closingHour={CLOSING_HOUR}
            freeAt={freeAt[sheetWorker.id] ?? 0}
            awayOn={
              puzzle.jobs.find((j) => {
                const a = assignments.find((x) => x.jobId === j.id);
                return a?.workerIds.includes(sheetWorker.id) && a.hour <= hour && a.hour + j.duration > hour;
              }) ?? null
            }
            move={moveNoteFor(puzzle, sheetWorker, moveUse)}
            onClose={closeSheet}
          />
        )}
        {sheet?.kind === 'reports' && (
          <ReportsSheet
            reports={reports}
            workers={puzzle.workers}
            focusJobId={sheet.focusJobId}
            onClose={closeSheet}
          />
        )}

        {cards && card && !reduced && (
          <EarnChip
            key={`${cards.hour}-${card.job.id}`}
            jobId={card.job.id}
            amount={card.result.earned}
            tone={toneFor(card.result.rating)}
            counterRef={counterRef}
          />
        )}
        <p className="sr-only" aria-live="polite">
          {card
            ? `Report: ${card.job.title}, ${card.result.rating}, ${cardMoneyText(cardMoney(card.result.earned, card.job.pay, card.result.rating, card.result.move))}. ${card.result.line}`
            : ''}
        </p>

        {intro && wildcard !== undefined && (
          <WildcardIntro
            wildcard={wildcard}
            reduced={reduced}
            onStart={startShift}
            {...(introSpin === true ? { frozenSpin: true } : {})}
          />
        )}

        {submitting && (
          <div
            role="status"
            className="absolute inset-0 z-30 flex items-center justify-center bg-[rgb(42_33_26_/_0.55)]"
          >
            <p className="paper anim-thunk m-0 rounded-[4px] px-6 py-4 font-sign text-[20px] font-bold">
              Clocking out...
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
