import { teamLabel } from '../../shared/engine';
import type { Assignment, Puzzle, ShiftJob, ShiftWorker } from '../../shared/types';
import { backLabel, money } from '../lib/format';
import { landmarkFor, type SlipState } from '../lib/mapLayout';
import { BottomSheet } from './BottomSheet';
import { CoachMark } from './CoachMarks';
import { WorkerPick } from './WorkerPick';
import { WorkerPortrait } from './WorkerPortrait';

type JobSheetProps = {
  puzzle: Puzzle;
  job: ShiftJob;
  state: Exclude<SlipState, 'preview' | 'back'>;
  hour: number;
  closingHour: number;
  /** The team out on this job, if one was sent. */
  assignment: Assignment | null;
  /** The team being built, in tap order (order does not matter to the outcome). */
  draftWorkerIds: string[];
  /** First free hour per worker id. */
  freeAt: Record<string, number>;
  /** Tip to show inside the sheet: 1 above the workers, 2 above Send. */
  coachStep: number | null;
  onCoachDismiss: () => void;
  onToggleWorker: (workerId: string) => void;
  onSend: () => void;
  onCallBack: () => void;
  onClose: () => void;
  onHeight: (px: number) => void;
};

const teamOf = (workers: ShiftWorker[], ids: string[]): ShiftWorker[] =>
  ids.flatMap((id) => workers.filter((w) => w.id === id));

/**
 * The ticket for one job: its story (rule 14: no needs, tags or numbers
 * beyond duration, pay and time left), the workers to pick from, and Send.
 * A job a team is already out on shows who went and when they are due.
 */
export const JobSheet = ({
  puzzle,
  job,
  state,
  hour,
  closingHour,
  assignment,
  draftWorkerIds,
  freeAt,
  coachStep,
  onCoachDismiss,
  onToggleWorker,
  onSend,
  onCallBack,
  onClose,
  onHeight,
}: JobSheetProps) => {
  const left = job.arrives + job.patience - hour;
  const lastCall = left <= 1;
  const team = teamOf(puzzle.workers, assignment?.workerIds ?? []);
  const draft = teamOf(puzzle.workers, draftWorkerIds);
  const due = assignment ? backLabel(assignment.hour + job.duration, closingHour) : '';

  const header = (
    <>
      <h2 className="m-0 text-[16px] leading-[20px] font-bold">{job.title}</h2>
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-ink-soft">
        for {job.client} · at {landmarkFor(job).spoken}
      </p>
    </>
  );

  return (
    <BottomSheet title={`Ticket: ${job.title}`} header={header} onClose={onClose} onHeight={onHeight} maxShare={coachStep === null ? 0.66 : 0.8}>
      <div className="relative px-3 pb-3">
        <p className="m-0 text-[14px] leading-[20px]">{job.blurb}</p>
        <ul className="ticket-facts" aria-label="Ticket details">
          <li>takes {job.duration} hr</li>
          <li>pays {money(job.pay)}</li>
          {state === 'open' && (
            <li data-last={lastCall}>{lastCall ? 'last call' : `leaves in ${left} hr`}</li>
          )}
        </ul>

        {state === 'open' ? (
          <>
            {coachStep === 1 && (
              <CoachMark step={1} onDismiss={onCoachDismiss} placement="above-picks" />
            )}
            <div
              className="-mx-1 mt-4 grid grid-cols-5 gap-[5px]"
              role="group"
              aria-label="Pick the team"
            >
              {puzzle.workers.map((w) => {
                const until = freeAt[w.id] ?? 0;
                return (
                  <WorkerPick
                    key={w.id}
                    worker={w}
                    awayUntil={until > hour ? until : null}
                    picked={draftWorkerIds.includes(w.id)}
                    onTap={() => onToggleWorker(w.id)}
                  />
                );
              })}
            </div>
            {coachStep === 2 && (
              <CoachMark step={2} onDismiss={onCoachDismiss} placement="above-send" />
            )}
            <div className="relative mt-3 flex items-center gap-2">
              <p className="m-0 min-w-0 flex-1 text-[13px] leading-[17px]" aria-live="polite">
                {draft.length === 0
                  ? 'Tap the workers you want to send.'
                  : `Sending ${teamLabel(draft.map((w) => w.name))}.`}
              </p>
              <button
                type="button"
                className="btn-primary shrink-0"
                disabled={draft.length === 0}
                onClick={onSend}
              >
                Send
              </button>
            </div>
          </>
        ) : (
          <div className="mt-3">
            <div className="flex items-center gap-3">
              <span className="flex shrink-0 -space-x-[6px]" aria-hidden="true">
                {team.map((w) => (
                  <span key={w.id} className="mini-portrait">
                    <WorkerPortrait workerId={w.id} size={30} />
                  </span>
                ))}
              </span>
              <p className="m-0 min-w-0 flex-1 text-[14px] leading-[20px]">
                {state === 'sent' ? 'Sending' : 'Out on the job:'}{' '}
                <strong>{teamLabel(team.map((w) => w.name))}</strong>, {due}.
              </p>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <p className="m-0 min-w-0 flex-1 text-[13px] leading-[18px] text-ink-soft">
                You hear how it went when they are back.
              </p>
              {state === 'sent' && (
                <button type="button" className="btn-quiet shrink-0" onClick={onCallBack}>
                  Call back
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
