import type { Puzzle, ShiftJob, ShiftWorker } from '../../shared/types';
import { money } from '../lib/format';
import { WorkerPortrait } from './WorkerPortrait';

type TeamPanelProps = {
  puzzle: Puzzle;
  job: ShiftJob;
  /** Hours before the ticket leaves the board, counting this one. */
  hoursLeft: number;
  /** The team being built; [0] is the leader. */
  draftWorkerIds: string[];
  onSend: () => void;
  onClose: () => void;
};

/**
 * The crew sheet for the selected job: the job's story again (so it can be
 * read next to the badges), the workers picked so far and the Send button.
 * It never says how well the team fits (rule 14): that comes back with them.
 */
export const TeamPanel = ({
  puzzle,
  job,
  hoursLeft,
  draftWorkerIds,
  onSend,
  onClose,
}: TeamPanelProps) => {
  const team: ShiftWorker[] = draftWorkerIds.flatMap((id) =>
    puzzle.workers.filter((w) => w.id === id)
  );
  const empty = team.length === 0;
  const leaves = hoursLeft <= 1 ? 'last call' : `leaves in ${hoursLeft} hr`;
  // The hint gives way to portraits once the team gets big.
  const hint = empty
    ? 'Tap free workers below. The first one you tap leads.'
    : team.length <= 2
      ? 'Add more, or tap a worker again to take them off.'
      : null;

  return (
    <section
      aria-label={`Build a team for ${job.title}`}
      className="team-panel shrink-0 px-2 pt-1 pb-[6px]"
    >
      <div className="flex h-[44px] items-center gap-1">
        <button
          type="button"
          className="-ml-2 flex h-[44px] w-[40px] shrink-0 items-center justify-center border-0 bg-transparent font-sign text-[22px] leading-none text-ink"
          aria-label="Put the ticket back"
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 truncate text-[13px] leading-[16px] font-bold">
            {job.title}
          </h2>
          <p className="label m-0 truncate text-ink-soft">
            {job.duration} hr · pays {money(job.pay)} · {leaves}
          </p>
        </div>
      </div>

      <p className="panel-blurb m-0">
        <span className="font-bold">{job.client}.</span> {job.blurb}
      </p>

      <div className="mt-[6px] flex h-[44px] items-center gap-[6px]">
        {empty ? (
          <span className="crew-slot" aria-hidden="true" />
        ) : (
          <ol
            className="m-0 flex shrink-0 list-none gap-1 p-0"
            aria-label={`Team of ${team.length}`}
          >
            {team.map((w, i) => (
              <li
                key={w.id}
                className="crew-slot"
                data-filled="true"
                aria-label={`${w.name}${i === 0 ? ', leader' : ''}`}
              >
                <span className="anim-thunk">
                  <WorkerPortrait workerId={w.id} size={30} />
                </span>
                {i === 0 && team.length > 1 && (
                  <span className="crew-lead" aria-hidden="true">
                    lead
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        <p className="m-0 min-w-0 flex-1 text-[11px] leading-[13px] text-ink-soft">
          {hint}
        </p>
        <button
          type="button"
          className="btn-primary btn-send shrink-0"
          disabled={empty}
          onClick={onSend}
        >
          Send team
        </button>
      </div>
    </section>
  );
};
