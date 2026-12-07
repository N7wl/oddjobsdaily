import type { ShiftWorker } from '../../shared/types';
import { hourLabel } from '../lib/format';
import { WILDCARD_RIBBON } from '../lib/wildcard';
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
  const wild = worker.move !== undefined;
  const label = `${worker.name}${wild ? ", today's wildcard" : ''}, ${away ? `back at ${hourLabel(awayUntil)}` : 'free'}. Open their card.`;
  return (
    <button
      type="button"
      className="badge"
      aria-label={label}
      data-away={away}
      data-wildcard={wild || undefined}
      onClick={onTap}
    >
      {wild && (
        <span className="wild-ribbon badge-ribbon" aria-hidden="true">
          {WILDCARD_RIBBON}
        </span>
      )}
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
