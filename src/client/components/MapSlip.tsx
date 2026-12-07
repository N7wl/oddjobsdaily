import type { JobResult, ShiftWorker } from '../../shared/types';
import type { Tone } from '../lib/feedback';
import { hashId, hourLabel, money } from '../lib/format';
import { type MapItem, SLIP_H, SLIP_W } from '../lib/mapLayout';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

/**
 * A stopwatch ring of time left: full with 2 hours to go, half in the last
 * hour. The button on top keeps it from reading as a letter O.
 */
const TimeRing = ({ left, lastCall }: { left: number; lastCall: boolean }) => {
  const r = 6;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / 2));
  const colour = lastCall ? 'var(--color-disaster)' : 'var(--color-accent)';
  return (
    <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true" className="shrink-0">
      <rect x="7" y="0.5" width="4" height="3" rx="1" fill="var(--color-ink)" />
      <circle cx="9" cy="11" r={r} fill="var(--color-laminate)" stroke="var(--color-rule)" strokeWidth="3" />
      <circle
        cx="9"
        cy="11"
        r={r}
        fill="none"
        stroke={colour}
        strokeWidth="3"
        strokeDasharray={`${c * frac} ${c}`}
        transform="rotate(-90 9 11)"
      />
      <path d="M9 11 L9 7.5" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};

const TILTS = [-2, 1.5, -1, 2, -1.5, 0.8];

/** Portraits pop on as the red string reaches the slip, one after another. */
const POP_DELAY = 200;
const POP_STEP = 60;

type MapSlipProps = {
  item: MapItem;
  x: number;
  y: number;
  scale: number;
  hour: number;
  team: ShiftWorker[];
  /** The engine's result, for a stamped slip. */
  result: JobResult | null;
  selected: boolean;
  /**
   * Set while this slip's report card is up: the slip sits above the
   * card's scrim, and shakes when the job went badly.
   */
  spotlight: Tone | null;
  /** A team just called back: their portraits pop off the slip. */
  leaving: ShiftWorker[];
  onTap: () => void;
};

const spokenTeam = (team: ShiftWorker[]): string =>
  team.map((w) => w.name).join(', ');

/**
 * A job pinned on the map. It shows only the pay and a ring for time left
 * (the story is in the ticket); once a team is out their portraits hang
 * from it, and when they are back it carries the rating stamp.
 */
export const MapSlip = ({
  item,
  x,
  y,
  scale,
  hour,
  team,
  result,
  selected,
  spotlight,
  leaving,
  onTap,
}: MapSlipProps) => {
  const { job, state, home } = item;
  const left = job.arrives + job.patience - hour;
  const lastCall = state === 'open' && left <= 1;
  const tilt = TILTS[hashId(job.id) % TILTS.length] ?? 0;
  const backAt = item.assignment ? item.assignment.hour + job.duration : hour;

  const label =
    state === 'open'
      ? `${job.title}, at ${home.spoken}. Pays ${money(job.pay)}. ${lastCall ? 'Last call: leaves after this hour.' : `Leaves in ${left} hours.`} Open the ticket.`
      : state === 'sent'
        ? `${job.title}. Sent ${spokenTeam(team)} this hour. Open the ticket to call them back.`
        : state === 'out'
          ? `${job.title}. ${spokenTeam(team)} out on the job, back at ${hourLabel(backAt)}.`
          : `${job.title}. Back: ${result ? `${result.move === 'mog' ? 'mogged' : result.rating}, earned ${money(result.earned)}` : 'report in'}. Open the report.`;

  return (
    <button
      type="button"
      className={`slip ${state === 'open' && leaving.length === 0 ? 'anim-drop' : ''} ${spotlight === 'bad' ? 'anim-shake' : ''}`}
      data-job-id={job.id}
      data-state={state}
      data-spotlight={spotlight ?? undefined}
      data-last={lastCall}
      aria-pressed={state === 'open' ? selected : undefined}
      data-selected={selected}
      aria-label={label}
      onClick={onTap}
      style={{
        left: x - SLIP_W / 2,
        top: y - SLIP_H / 2,
        scale: scale < 1 ? `${scale}` : undefined,
        rotate: selected ? '0deg' : `${tilt}deg`,
      }}
    >
      {state === 'back' && result ? (
        <span className="flex max-w-full min-w-0 flex-col items-center gap-[1px]">
          <span className="slip-pay text-[13px]!">+{money(result.earned)}</span>
          <RatingStamp rating={result.rating} variant="mini" move={result.move} />
        </span>
      ) : (
        <span className="flex max-w-full min-w-0 items-center gap-[3px]">
          <span className="slip-pay">{money(job.pay)}</span>
          {(state === 'open' || state === 'preview') && (
            <TimeRing left={left} lastCall={lastCall} />
          )}
        </span>
      )}
      {lastCall && <span className="slip-last">last call</span>}
      {(state === 'sent' || state === 'out') && team.length > 0 && (
        <span className="slip-team" aria-hidden="true">
          {(team.length > 4 ? team.slice(0, 3) : team).map((w, i) => (
            <span
              key={w.id}
              className={`mini-portrait ${state === 'sent' ? 'anim-pop' : ''}`}
              style={state === 'sent' ? { animationDelay: `${POP_DELAY + i * POP_STEP}ms` } : undefined}
            >
              <WorkerPortrait workerId={w.id} size={16} />
            </span>
          ))}
          {team.length > 4 && (
            <span
              className={`slip-more ${state === 'sent' ? 'anim-pop' : ''}`}
              style={state === 'sent' ? { animationDelay: `${POP_DELAY + 3 * POP_STEP}ms` } : undefined}
            >
              +{team.length - 3}
            </span>
          )}
        </span>
      )}
      {state === 'open' && leaving.length > 0 && (
        <span className="slip-team slip-leaving" aria-hidden="true">
          {(leaving.length > 4 ? leaving.slice(0, 3) : leaving).map((w, i) => (
            <span
              key={w.id}
              className="mini-portrait anim-popoff"
              style={{ animationDelay: `${i * POP_STEP}ms` }}
            >
              <WorkerPortrait workerId={w.id} size={16} />
            </span>
          ))}
        </span>
      )}
    </button>
  );
};
