import type { ShiftJob, ShiftWorker } from '../../shared/types';
import { SKILL_LABEL, SKILL_SLOT_LABEL, STATUS_RIBBON, backLabel, signed, skillsToday } from '../lib/format';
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
  onClose,
}: WorkerSheetProps) => {
  const free = freeAt <= hour;
  const ribbon = STATUS_RIBBON[worker.status];
  const header = (
    <>
      <h2 className="m-0 font-sign text-[18px] leading-[22px] font-bold">{worker.name}</h2>
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-ink-soft">{worker.role}</p>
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
              <span className="label skill-label w-[70px] shrink-0">{SKILL_SLOT_LABEL[s.skill]}</span>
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

        {ribbon !== null && (
          <p className="memo m-0 px-3 py-2 text-[13px] leading-[18px]">
            {STATUS_NOTE[worker.status]}
          </p>
        )}
      </div>
    </BottomSheet>
  );
};
