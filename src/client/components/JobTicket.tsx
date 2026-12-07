import type { Rating, ShiftJob, ShiftWorker } from '../../shared/types';
import { crewText, hashId, money, needsText } from '../lib/format';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type JobTicketProps = {
  job: ShiftJob;
  /** Hours before the ticket leaves the board, counting this one. */
  hoursLeft: number;
  selected: boolean;
  /** Set when the job was assigned this hour (still undoable). */
  sent: { team: ShiftWorker[]; rating: Rating } | null;
  onTap: () => void;
};

const TILTS = ['tilt-0', 'tilt-1', 'tilt-2', 'tilt-3', 'tilt-4'];

/** Little head-and-shoulders marks, one per crew place. */
const CrewMark = ({ teamMax }: { teamMax: number }) => (
  <span className="crew-mark" aria-hidden="true">
    <span>{teamMax <= 1 ? 'solo' : `crew ${teamMax}`}</span>
    {Array.from({ length: teamMax }, (_, i) => (
      <svg key={i} width="8" height="11" viewBox="0 0 8 11">
        <circle cx="4" cy="2.6" r="2.3" fill="currentColor" />
        <path d="M0 11V8.4C0 6.4 1.8 5.4 4 5.4S8 6.4 8 8.4V11z" fill="currentColor" />
      </svg>
    ))}
  </span>
);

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
  const crew = crewText(job.teamMax);
  const label = sent
    ? `${job.title}. Sent ${sent.team.map((w) => w.name).join(', ')}, predicted ${sent.rating}. Tap to call them back.`
    : `${job.title} for ${job.client}. ${crew}. Needs ${needs}. Takes ${job.duration} hr, pays ${money(job.pay)}, ${leaves}.`;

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
      <span className="flex flex-wrap items-center gap-1">
        {job.tags.map((tag) => (
          <span key={tag} className="tag-chip">
            {tag}
          </span>
        ))}
        <CrewMark teamMax={job.teamMax} />
      </span>
      <span className="text-[11px] leading-[15px] font-bold whitespace-pre-wrap">
        {needs}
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
            <RatingStamp rating={sent.rating} variant="chip" />
          </span>
          <span className="label text-accent-deep">Tap to undo (this hour)</span>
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
