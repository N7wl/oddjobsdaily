import type { Rating, ShiftJob } from '../../shared/types';
import { hashId, money, needsText } from '../lib/format';
import { RatingStamp } from './RatingStamp';

type JobTicketProps = {
  job: ShiftJob;
  /** Hours before the ticket leaves the board, counting this one. */
  hoursLeft: number;
  selected: boolean;
  /** Set when the job was assigned this hour (still undoable). */
  sent: { workerName: string; rating: Rating } | null;
  onTap: () => void;
};

const TILTS = ['tilt-0', 'tilt-1', 'tilt-2', 'tilt-3', 'tilt-4'];

export const JobTicket = ({
  job,
  hoursLeft,
  selected,
  sent,
  onTap,
}: JobTicketProps) => {
  const tilt = TILTS[hashId(job.id) % TILTS.length] ?? 'tilt-0';
  const needs = needsText(job.needs);
  const lastCall = hoursLeft <= 1;
  const leaves = lastCall ? 'last call' : `leaves in ${hoursLeft} hr`;
  const label = sent
    ? `${job.title}. Sent ${sent.workerName}, predicted ${sent.rating}. Tap to undo.`
    : `${job.title} for ${job.client}. Needs ${needs}. Takes ${job.duration} hr, pays ${money(job.pay)}, ${leaves}.`;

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
      <span className="flex flex-wrap gap-1">
        {job.tags.map((tag) => (
          <span key={tag} className="tag-chip">
            {tag}
          </span>
        ))}
      </span>
      <span className="text-[11px] leading-[15px] font-bold whitespace-pre-wrap">
        {needs}
      </span>
      {sent ? (
        <span className="ticket-rule flex flex-col gap-[3px]">
          <span className="flex items-center justify-between gap-1">
            <span className="stamp anim-thunk min-w-0 text-[11px] leading-[15px]">
              {sent.workerName}
            </span>
            <RatingStamp rating={sent.rating} variant="chip" />
          </span>
          <span className="label text-accent-deep">Tap to undo</span>
        </span>
      ) : (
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
      )}
    </button>
  );
};
