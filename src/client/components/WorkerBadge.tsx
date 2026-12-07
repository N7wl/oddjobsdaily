import type { Rating, ShiftWorker } from '../../shared/types';
import {
  SKILL_LABEL,
  SKILL_SHORT,
  SKILLS,
  STATUS_MOD,
  hourLabel,
  signed,
} from '../lib/format';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type WorkerBadgeProps = {
  worker: ShiftWorker;
  /** First hour the worker is free again; null when free now. */
  awayUntil: number | null;
  /** Sent during the current hour, so tapping undoes it. */
  sentThisHour: boolean;
  /** Predicted rating for the selected job (free workers only). */
  rating: Rating | null;
  /** Whether the worker's quirk tag is on the selected job. */
  quirkHit: boolean;
  inspected: boolean;
  onTap: () => void;
};

const STATUS_FLAG = {
  normal: null,
  burntOut: 'Burnt -1',
  firedUp: 'Fired +1',
};

const STATUS_SPOKEN = {
  normal: '',
  burntOut: ' Burnt out: minus 1 to all skills.',
  firedUp: ' Fired up: plus 1 to all skills.',
};

export const WorkerBadge = ({
  worker,
  awayUntil,
  sentThisHour,
  rating,
  quirkHit,
  inspected,
  onTap,
}: WorkerBadgeProps) => {
  const mod = STATUS_MOD[worker.status];
  const flag = STATUS_FLAG[worker.status];
  const away = awayUntil !== null;
  const skillsSpoken = SKILLS.map(
    (s) => `${SKILL_LABEL[s].toLowerCase()} ${worker.skills[s] + mod}`
  ).join(', ');
  const stateSpoken = away
    ? `Away until ${hourLabel(awayUntil)}.${sentThisHour ? ' Tap to undo.' : ''}`
    : rating
      ? `Free. Predicted ${rating}. Tap to send.`
      : 'Free.';
  const label = `${worker.name}, ${worker.role}. ${skillsSpoken}. Quirk: ${worker.quirk.tag} ${signed(worker.quirk.mod)}.${STATUS_SPOKEN[worker.status]} ${stateSpoken}`;

  return (
    <button
      type="button"
      className="badge"
      aria-label={label}
      aria-pressed={inspected}
      data-away={away}
      data-pick={rating !== null}
      onClick={onTap}
    >
      <span className="relative flex w-full justify-center">
        <WorkerPortrait workerId={worker.id} size={38} />
        {flag !== null && (
          <span className="status-flag" data-kind={worker.status}>
            {flag}
          </span>
        )}
      </span>
      <span className="flex h-[24px] w-full items-center justify-center text-center font-sign text-[11px] leading-[12px] font-bold">
        <span className="line-clamp-2">{worker.name}</span>
      </span>
      <span className="grid w-full grid-cols-3 text-center">
        {SKILLS.map((s) => (
          <span key={s} className="flex flex-col">
            <span className="font-label text-[8px] leading-[9px] font-bold text-ink-soft">
              {SKILL_SHORT[s]}
            </span>
            <span
              className={`text-[13px] leading-[14px] font-bold ${
                mod > 0 ? 'text-accent-deep' : ''
              }`}
            >
              {worker.skills[s] + mod}
            </span>
          </span>
        ))}
      </span>
      <span
        className="tag-chip quirk-chip max-w-full truncate"
        data-hit={quirkHit ? (worker.quirk.mod > 0 ? 'good' : 'bad') : 'none'}
      >
        {worker.quirk.tag} {signed(worker.quirk.mod)}
      </span>
      <span className="flex h-[26px] w-full flex-col items-center justify-center">
        {away ? (
          <>
            <span className="label text-[9px]! leading-[11px]! text-ink-soft">
              {sentThisHour ? 'Sent · undo' : 'Away'}
            </span>
            <span className="font-label text-[10px] leading-[12px] font-bold whitespace-nowrap">
              until {hourLabel(awayUntil)}
            </span>
          </>
        ) : rating ? (
          <RatingStamp rating={rating} variant="chip" />
        ) : (
          <span className="label text-accent-deep">Free</span>
        )}
      </span>
    </button>
  );
};
