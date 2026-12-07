import type { ShiftWorker } from '../../shared/types';
import { hourLabel } from '../lib/format';
import { WorkerPortrait } from './WorkerPortrait';

type WorkerBadgeProps = {
  worker: ShiftWorker;
  /** First hour the worker is free again; null when free now. */
  awayUntil: number | null;
  onTap: () => void;
};

/**
 * A compact ID badge in the row under the map: portrait, name and whether
 * the worker is free. Tapping it opens the worker's full card.
 */
export const WorkerBadge = ({ worker, awayUntil, onTap }: WorkerBadgeProps) => {
  const away = awayUntil !== null;
  const label = `${worker.name}, ${away ? `back at ${hourLabel(awayUntil)}` : 'free'}. Open their card.`;
  return (
    <button
      type="button"
      className="badge"
      aria-label={label}
      data-away={away}
      onClick={onTap}
    >
      <WorkerPortrait workerId={worker.id} size={26} />
      <span className="badge-name" aria-hidden="true">
        {worker.name}
      </span>
      <span className="badge-state" aria-hidden="true">
        {away ? (
          <>
            back<span className="badge-at"> at</span> {hourLabel(awayUntil)}
          </>
        ) : (
          'free'
        )}
      </span>
    </button>
  );
};
