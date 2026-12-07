import type { ShiftJob, ShiftWorker } from '../../shared/types';
import { SKILL_LABEL, STATUS_RIBBON, backLabel, signed, skillsToday } from '../lib/format';
import { type MoveNote, WILDCARD_RIBBON } from '../lib/wildcard';
import { BottomSheet } from './BottomSheet';
import { WorkerPortrait } from './WorkerPortrait';

type WorkerSheetProps = {
  worker: ShiftWorker;
  hour: number;
  closingHour: number;
  /** First hour the worker is free again. */
  freeAt: number;
  /** The job the worker is out on, if any. */
  awayOn: ShiftJob | null;
  /** The wildcard's move and whether it is still unused; null for regulars. */
  move: MoveNote | null;
  onClose: () => void;
};

const STATUS_NOTE = {
  normal: null,
  burntOut: 'Burnt out today: -1 to every skill, already counted above.',
  firedUp: 'Fired up today: +1 to every skill, already counted above.',
};

const DOTS = [1, 2, 3, 4, 5, 6];

/** A worker's full ID card. */
export const WorkerSheet = ({
  worker,
  hour,
  closingHour,
  freeAt,
  awayOn,
  move,
  onClose,
}: WorkerSheetProps) => {
  const free = freeAt <= hour;
  const ribbon = STATUS_RIBBON[worker.status];
  const header = (
    <>
      <h2 className="m-0 flex flex-wrap items-center gap-x-2 font-sign text-[18px] leading-[22px] font-bold">
        <span>{worker.name}</span>
        {move !== null && <span className="wild-ribbon">{WILDCARD_RIBBON}</span>}
      </h2>
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-ink-soft">
        {move !== null ? `Today's wildcard · ${worker.role}` : worker.role}
      </p>
    </>
  );

  return (
    <BottomSheet title={`${worker.name}'s card`} header={header} onClose={onClose}>
      <div className="flex flex-col gap-3 px-3 pb-4">
        <div className="flex gap-3">
          <div className="id-photo shrink-0">
            <WorkerPortrait workerId={worker.id} size={64} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[14px] leading-[20px]">{worker.bio}</p>
            <p className="label m-0 mt-2" data-free={free}>
              {free
                ? 'Free now'
                : `Out${awayOn ? ` on ${awayOn.title}` : ''}, ${backLabel(freeAt, closingHour)}`}
            </p>
          </div>
        </div>

        <ul className="m-0 flex list-none flex-col gap-[6px] p-0" aria-label="Skills today">
          {skillsToday(worker).map((s) => (
            <li key={s.skill} className="flex items-center gap-2" aria-label={`${SKILL_LABEL[s.skill]} ${s.value}`}>
              <span className="label skill-label card-skill shrink-0">{SKILL_LABEL[s.skill]}</span>
              <span className="flex gap-[3px]" aria-hidden="true">
                {DOTS.map((d) => (
                  <span key={d} className="skill-dot" data-on={d <= s.value} />
                ))}
              </span>
              <span className="text-[15px] leading-[18px] font-bold" aria-hidden="true">
                {s.value}
              </span>
            </li>
          ))}
        </ul>

        <div className="quirk-note">
          <p className="label m-0 text-ink-soft">
            Quirk · {worker.quirk.tag} {signed(worker.quirk.mod)}
          </p>
          <p className="m-0 mt-1 text-[14px] leading-[20px]">
            {worker.quirk.text} {signed(worker.quirk.mod)} to every skill needed on{' '}
            {worker.quirk.tag} jobs.
          </p>
        </div>

        {move !== null && (
          <div className="quirk-note move-note" data-used={move.used}>
            <p className="label m-0 text-ink-soft">Move · {move.name}</p>
            <p className="m-0 mt-1 text-[14px] leading-[20px]">{move.does}</p>
            <p className="label m-0 mt-1" data-free={!move.used}>
              {move.status}
            </p>
          </div>
        )}

        {ribbon !== null && (
          <p className="memo m-0 px-3 py-2 text-[13px] leading-[18px]">
            {STATUS_NOTE[worker.status]}
          </p>
        )}
      </div>
    </BottomSheet>
  );
};
