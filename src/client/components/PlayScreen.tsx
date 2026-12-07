import { useEffect, useMemo, useReducer, useState } from 'react';
import { previewRating } from '../../shared/engine';
import type { Assignment, Puzzle, ShiftWorker } from '../../shared/types';
import { hourLabel, money, signed } from '../lib/format';
import {
  LAST_HOUR,
  type SavedProgress,
  boardJobs,
  busyUntil,
  earnedSoFar,
  findAssignment,
  hoursLeft,
  initialPlayState,
  makePlayReducer,
  previewJobs,
  savableExpiring,
} from '../lib/shiftState';
import { coachSeen, markCoachSeen, saveProgress } from '../lib/storage';
import { CoachMark } from './CoachMarks';
import { JobTicket } from './JobTicket';
import { PreviewStrip } from './PreviewStrip';
import { PunchClock } from './PunchClock';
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
  const { hour, assignments, selectedJobId, inspectedWorkerId, armed } = state;

  useEffect(() => {
    saveProgress(puzzle.day, { hour, assignments });
  }, [puzzle.day, hour, assignments]);

  const jobs = boardJobs(puzzle, hour, assignments);
  const upcoming = previewJobs(puzzle, hour);
  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;
  const inspected =
    puzzle.workers.find((w) => w.id === inspectedWorkerId) ?? null;
  const atRisk = savableExpiring(puzzle, hour, assignments).length;
  const lastHour = hour >= LAST_HOUR;
  const earned = earnedSoFar(puzzle, assignments);

  const stepCoach = (from: number) => {
    if (coach !== from) return;
    if (from >= 2) {
      markCoachSeen();
      setCoach(null);
    } else {
      setCoach(from + 1);
    }
  };

  const tapJob = (jobId: string) => {
    if (submitting) return;
    if (!findAssignment(assignments, jobId)) stepCoach(0);
    dispatch({ type: 'tapJob', jobId });
  };

  const tapWorker = (workerId: string, free: boolean) => {
    if (submitting) return;
    if (selectedJob && free) stepCoach(1);
    dispatch({ type: 'tapWorker', workerId });
  };

  const pressNext = () => {
    if (submitting) return;
    if (atRisk > 0 && !armed) {
      dispatch({ type: 'arm' });
      return;
    }
    stepCoach(2);
    if (lastHour) onFinish(assignments);
    else dispatch({ type: 'advance' });
  };

  const detail = inspected
    ? workerDetail(inspected)
    : selectedJob
      ? selectedJob.blurb
      : 'Tap a ticket, then a badge. Tap a badge alone to read its quirk.';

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
              aria-label={`${money(earned)} earned so far`}
            >
              {money(earned)}{' '}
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
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-[10px] pt-[14px] pb-3">
            {state.expiredCount > 0 && (
              <p
                role="status"
                className="label mx-auto mt-0 mb-3 w-fit bg-ink px-2 py-[3px] text-paper"
              >
                {state.expiredCount} {state.expiredCount === 1 ? 'job' : 'jobs'}{' '}
                expired at {hourLabel(hour)}
              </p>
            )}
            {jobs.length === 0 ? (
              <p className="paper mx-auto mt-6 max-w-[260px] rounded-[3px] px-4 py-3 text-center text-[13px] leading-[20px]">
                Nothing on the board. Quiet hour.
              </p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-[10px] gap-y-[14px]">
                {jobs.map((job) => {
                  const a = findAssignment(assignments, job.id);
                  const worker = a
                    ? puzzle.workers.find((w) => w.id === a.workerId)
                    : undefined;
                  return (
                    <JobTicket
                      key={job.id}
                      job={job}
                      hoursLeft={hoursLeft(job, hour)}
                      selected={job.id === selectedJobId}
                      sent={
                        a && worker
                          ? {
                              workerName: worker.name,
                              rating: previewRating(puzzle, worker.id, job.id),
                            }
                          : null
                      }
                      onTap={() => tapJob(job.id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
          {(coach === 0 || coach === 1) && (
            <CoachMark step={coach} onDismiss={() => stepCoach(coach)} />
          )}
        </section>

        {upcoming.length > 0 && (
          <PreviewStrip hour={hour + 1} jobs={upcoming} />
        )}

        <p
          aria-live="polite"
          className="m-0 flex h-[36px] shrink-0 items-center bg-paper-dim px-2 text-[11px] leading-[14px] text-ink"
        >
          <span className="line-clamp-2">{detail}</span>
        </p>

        <section
          aria-label="Your workers"
          className="tray no-scrollbar shrink-0 overflow-x-auto"
        >
          <div className="grid min-w-[336px] grid-cols-5 gap-1 px-[6px] py-[6px]">
            {puzzle.workers.map((w) => {
              const until = busyUntil(puzzle, assignments, w.id);
              const free = until <= hour;
              return (
                <WorkerBadge
                  key={w.id}
                  worker={w}
                  awayUntil={free ? null : until}
                  sentThisHour={assignments.some(
                    (a) => a.workerId === w.id && a.hour === hour
                  )}
                  rating={
                    selectedJob && free
                      ? previewRating(puzzle, w.id, selectedJob.id)
                      : null
                  }
                  quirkHit={
                    selectedJob !== null &&
                    selectedJob.tags.includes(w.quirk.tag)
                  }
                  inspected={w.id === inspectedWorkerId}
                  onTap={() => tapWorker(w.id, free)}
                />
              );
            })}
          </div>
        </section>

        <footer className="relative shrink-0 bg-wood px-2 pt-2 pb-[10px]">
          {coach === 2 && <CoachMark step={2} onDismiss={() => stepCoach(2)} />}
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
