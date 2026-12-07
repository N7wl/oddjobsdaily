import type { ShiftJob, ShiftWorker } from '../../shared/types';
import { backLabel, hashId, money } from '../lib/format';
import { WorkerPortrait } from './WorkerPortrait';

type JobTicketProps = {
  job: ShiftJob;
  /** Hours before the ticket leaves the board, counting this one. */
  hoursLeft: number;
  selected: boolean;
  /**
   * Set when the job was assigned this hour (still undoable). Holds only the
   * team and when it is due back: nothing about how it will go (rule 15).
   */
  sent: { team: ShiftWorker[]; backAt: number } | null;
  /** Hour index at which the shift closes. */
  closingHour: number;
  onTap: () => void;
};

const TILTS = ['tilt-0', 'tilt-1', 'tilt-2', 'tilt-3', 'tilt-4'];

/**
 * A paper job slip. During play it carries only the scenario (rule 14):
 * title, client, blurb, duration, pay and time left. The reader works out
 * what the job really takes.
 */
export const JobTicket = ({
  job,
  hoursLeft,
  selected,
  sent,
  closingHour,
  onTap,
}: JobTicketProps) => {
  const tilt = TILTS[hashId(job.id) % TILTS.length] ?? 'tilt-0';
  const lastCall = hoursLeft <= 1;
  const leaves = lastCall ? 'last call' : `leaves in ${hoursLeft} hr`;
  const due = sent ? backLabel(sent.backAt, closingHour) : '';
  const label = sent
    ? `${job.title}. Sent ${sent.team.map((w) => w.name).join(', ')}, ${due}. Tap to call them back.`
    : `${job.title}, for ${job.client}. ${job.blurb} Takes ${job.duration} hr, pays ${money(job.pay)}, ${leaves}.`;

  return (
    <button
      type="button"
      className={`ticket anim-pin-in ${tilt}`}
      aria-pressed={selected}
      aria-label={label}
      data-sent={sent !== null}
      onClick={onTap}
    >
      <span className="line-clamp-2 text-[13px] leading-[16px] font-bold">
        {job.title}
      </span>
      <span className="truncate text-[11px] leading-[14px] text-ink-soft">
        {job.client}
      </span>
      {sent ? (
        <span className="ticket-rule flex flex-col gap-[3px]">
          <span className="flex items-center justify-between gap-1">
            <span className="flex -space-x-[6px]">
              {sent.team.map((w) => (
                <span key={w.id} className="mini-portrait anim-thunk">
                  <WorkerPortrait workerId={w.id} size={22} />
                </span>
              ))}
            </span>
            <span className="label text-right whitespace-nowrap">{due}</span>
          </span>
          <span className="label text-accent-deep">Tap to undo (this hour)</span>
        </span>
      ) : (
        <>
          <span className="ticket-blurb">{job.blurb}</span>
          <span className="ticket-rule flex items-center justify-between gap-1">
            <span className="text-[12px] leading-[15px] font-bold whitespace-nowrap">
              {job.duration} hr · {money(job.pay)}
            </span>
            <span
              className={`label whitespace-nowrap ${
                lastCall ? 'bg-ink px-1 text-paper' : 'text-ink-soft'
              }`}
            >
              {leaves}
            </span>
          </span>
        </>
      )}
    </button>
  );
};
