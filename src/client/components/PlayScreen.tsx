import { showToast } from '@devvit/web/client';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { canAssign, workerFreeAt } from '../../shared/engine';
import type { Assignment, Puzzle, ShiftWorker } from '../../shared/types';
import { hourLabel, money, signed } from '../lib/format';
import {
  CLOSING_HOUR,
  LAST_HOUR,
  type SavedProgress,
  awayJobs,
  boardJobs,
  draftAssignment,
  earnedSoFar,
  hoursLeft,
  initialPlayState,
  isFree,
  makePlayReducer,
  previewJobs,
  returnedJobs,
  unstaffedExpiring,
} from '../lib/shiftState';
import { coachSeen, markCoachSeen, saveProgress } from '../lib/storage';
import { COACH_STEPS, CoachMark } from './CoachMarks';
import { JobBoard } from './JobBoard';
import { PreviewStrip } from './PreviewStrip';
import { PunchClock } from './PunchClock';
import { TeamPanel } from './TeamPanel';
import { WorkerBadge } from './WorkerBadge';

type PlayScreenProps = {
  puzzle: Puzzle;
  saved: SavedProgress | null;
  submitting: boolean;
  onFinish: (assignments: Assignment[]) => void;
};

const STATUS_NOTE = {
  normal: '',
  burntOut: ' Burnt out today: -1 to every skill.',
  firedUp: ' Fired up today: +1 to every skill.',
};

const workerDetail = (w: ShiftWorker): string =>
  `${w.name}, ${w.role}. ${w.quirk.text} (${w.quirk.tag} ${signed(w.quirk.mod)}).${STATUS_NOTE[w.status]}`;

export const PlayScreen = ({
  puzzle,
  saved,
  submitting,
  onFinish,
}: PlayScreenProps) => {
  const reducer = useMemo(() => makePlayReducer(puzzle), [puzzle]);
  const [state, dispatch] = useReducer(reducer, saved, initialPlayState);
  const [coach, setCoach] = useState<number | null>(() =>
    coachSeen() ? null : 0
  );
  const {
    hour,
    assignments,
    selectedJobId,
    draftWorkerIds,
    inspectedWorkerId,
    armed,
  } = state;

  useEffect(() => {
    saveProgress(puzzle.day, { hour, assignments });
  }, [puzzle.day, hour, assignments]);

  const jobs = boardJobs(puzzle, hour, assignments);
  const upcoming = previewJobs(puzzle, hour);
  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;
  const inspected =
    puzzle.workers.find((w) => w.id === inspectedWorkerId) ?? null;
  // Only teams that are back are scored on the board (rule 15).
  const returned = useMemo(
    () => returnedJobs(puzzle, hour, assignments),
    [puzzle, hour, assignments]
  );
  const away = awayJobs(puzzle, hour, assignments);
  const atRisk = unstaffedExpiring(puzzle, hour, assignments).length;
  const lastHour = hour >= LAST_HOUR;
  const earned = earnedSoFar(returned);
  const backThisHour = returned.filter((r) => r.backAt === hour).length;

  const stepCoach = (from: number) => {
    if (coach !== from) return;
    if (from >= COACH_STEPS - 1) {
      markCoachSeen();
      setCoach(null);
    } else {
      setCoach(from + 1);
    }
  };

  const selectJob = (jobId: string) => {
    if (submitting) return;
    if (jobId !== selectedJobId) stepCoach(0);
    dispatch({ type: 'selectJob', jobId });
  };

  const undoJob = (jobId: string) => {
    if (submitting) return;
    dispatch({ type: 'undoJob', jobId });
  };

  const toggleWorker = (workerId: string) => {
    if (submitting) return;
    if (
      selectedJob &&
      !draftWorkerIds.includes(workerId) &&
      isFree(puzzle, assignments, workerId, hour)
    ) {
      stepCoach(1);
    }
    dispatch({ type: 'toggleWorker', workerId });
  };

  const sendTeam = () => {
    if (submitting) return;
    const next = draftAssignment(state);
    if (next === null) return;
    // A legality check only (window, busy workers); fit is never checked.
    if (!canAssign(puzzle, assignments, next)) {
      showToast('That team cannot go out on this job right now.');
      return;
    }
    stepCoach(2);
    dispatch({ type: 'sendTeam' });
  };

  const pressNext = () => {
    if (submitting) return;
    if (atRisk > 0 && !armed) {
      dispatch({ type: 'arm' });
      return;
    }
    stepCoach(3);
    if (lastHour) onFinish(assignments);
    else dispatch({ type: 'nextHour' });
  };

  const detail = inspected
    ? workerDetail(inspected)
    : 'Read a job and tap it to pick a team. Tap a badge to read its quirk.';

  const nextLabel = submitting
    ? 'Clocking out...'
    : armed && atRisk > 0
      ? `${atRisk} ${atRisk === 1 ? 'job' : 'jobs'} will expire - tap again`
      : lastHour
        ? 'End shift'
        : `Next hour · ${hourLabel(hour + 1)}`;

  return (
    <div className="screen cork overflow-hidden">
      <main className="relative mx-auto flex h-full w-full max-w-[640px] flex-col">
        <header className="clock-housing on-dark relative z-10 flex h-[60px] shrink-0 items-center gap-2 pr-1 pl-2">
          <PunchClock hour={hour} />
          <div className="ml-auto min-w-0 text-right">
            <p className="label m-0 whitespace-nowrap">
              Shift #{puzzle.shiftNumber}
            </p>
            <p
              className="m-0 text-[16px] leading-[20px] font-bold whitespace-nowrap"
              aria-live="polite"
            >
              {/* Re-keyed so the total thunks when a team brings pay back. */}
              <span
                key={earned}
                className={`inline-block ${backThisHour > 0 ? 'anim-thunk' : ''}`}
              >
                {money(earned)}
              </span>{' '}
              <span className="font-label text-[11px] tracking-wide uppercase">
                earned
              </span>
            </p>
          </div>
          <button
            type="button"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border-0 bg-transparent"
            aria-label="Show the how-to-play tips"
            onClick={() => setCoach(0)}
          >
            <span
              aria-hidden="true"
              className="help-btn flex h-[30px] w-[30px] items-center justify-center text-[16px] leading-none"
            >
              ?
            </span>
          </button>
        </header>

        <section
          aria-label="Job board"
          className="relative flex min-h-0 flex-1 flex-col"
        >
          <JobBoard
            jobs={jobs}
            assignments={assignments}
            hour={hour}
            closingHour={CLOSING_HOUR}
            selectedJobId={selectedJobId}
            workers={puzzle.workers}
            away={away}
            returned={returned}
            expiredCount={state.expiredCount}
            onSelectJob={selectJob}
            onUndoJob={undoJob}
          />
          {coach !== null && coach < COACH_STEPS - 1 && (
            <CoachMark step={coach} onDismiss={() => stepCoach(coach)} />
          )}
        </section>

        {selectedJob ? (
          <TeamPanel
            puzzle={puzzle}
            job={selectedJob}
            hoursLeft={hoursLeft(selectedJob, hour)}
            draftWorkerIds={draftWorkerIds}
            onSend={sendTeam}
            onClose={() => selectJob(selectedJob.id)}
          />
        ) : (
          <>
            {upcoming.length > 0 && (
              <PreviewStrip hour={hour + 1} jobs={upcoming} />
            )}
            <p
              aria-live="polite"
              className="m-0 flex h-[36px] shrink-0 items-center bg-paper-dim px-2 text-[11px] leading-[14px] text-ink"
            >
              <span className="line-clamp-2">{detail}</span>
            </p>
          </>
        )}

        <section
          aria-label="Your workers"
          className="tray no-scrollbar shrink-0 overflow-x-auto"
        >
          <div className="grid min-w-[336px] grid-cols-5 gap-1 px-[6px] py-[6px]">
            {puzzle.workers.map((w) => {
              const until = workerFreeAt(puzzle, assignments, w.id);
              const free = until <= hour;
              const index = draftWorkerIds.indexOf(w.id);
              return (
                <WorkerBadge
                  key={w.id}
                  worker={w}
                  awayUntil={free ? null : until}
                  draftIndex={index >= 0 ? index : null}
                  picking={selectedJob !== null}
                  inspected={w.id === inspectedWorkerId}
                  onTap={() => toggleWorker(w.id)}
                />
              );
            })}
          </div>
        </section>

        <footer className="relative shrink-0 bg-wood px-2 pt-2 pb-[10px]">
          {coach === COACH_STEPS - 1 && (
            <CoachMark
              step={COACH_STEPS - 1}
              onDismiss={() => stepCoach(COACH_STEPS - 1)}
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
