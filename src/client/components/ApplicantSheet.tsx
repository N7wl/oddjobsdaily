import { TAG_LABELS } from '../../shared/config';
import type { ApplicantState, ShiftJob, ShiftWorker } from '../../shared/types';
import { STATUS_NOTE, STATUS_RIBBON, backLabel, signed } from '../lib/format';
import { CLOSING_HOUR } from '../lib/shiftState';
import { CvCard } from './ApplicantCard';
import { BottomSheet } from './BottomSheet';
import { useCompact } from '../hooks/useCompact';

type ApplicantSheetProps = {
  worker: ShiftWorker;
  state: ApplicantState;
  /** The post they are at an interview for, if any. */
  awayOn: ShiftJob | null;
  /** The feedback line they came back with, once rejected. */
  feedback: string | null;
  onClose: () => void;
};

/**
 * An applicant's full card: the same large CV card a post's desk shows
 * (photo, stage, role, CV line, skills and the trait, "???" until the
 * engine says it is known), then who they are (`about`, absent on days
 * stored before the cast), today's status and what a known trait does.
 */
export const ApplicantSheet = ({
  worker,
  state,
  awayOn,
  feedback,
  onClose,
}: ApplicantSheetProps) => {
  const compact = useCompact();
  const free = state.where === 'lobby';
  const ribbon = STATUS_RIBBON[worker.status];
  const note = STATUS_NOTE[worker.status];
  const header = (
    <>
      <h2 className="label m-0 text-steel">Applicant</h2>
      <p className="label m-0 mt-[2px]" data-free={free}>
        {free
          ? 'In the lobby, free now'
          : `At interview${awayOn ? ` for ${awayOn.title}` : ''}, ${backLabel(state.freeAt ?? CLOSING_HOUR + 1, CLOSING_HOUR)}`}
      </p>
    </>
  );

  return (
    <BottomSheet
      title={`${worker.name}'s card`}
      header={header}
      onClose={onClose}
      maxShare={0.86}
      full={compact}
    >
      <div
        className="card-sheet flex flex-col items-center gap-4 px-4 pt-4 pb-6"
        data-roomy={compact}
      >
        <CvCard worker={worker} state={state} size="large" traitSlot />
        {worker.about !== undefined && worker.about !== '' && (
          <p className="about-line m-0 w-full text-[13px] leading-[18px] break-words">
            {worker.about}
          </p>
        )}
        {note !== null && (
          <p className="memo m-0 w-full px-3 py-2 text-[13px] leading-[18px]">
            <strong className="uppercase">{ribbon}</strong>. {note}
          </p>
        )}
        {state.traitKnown && (
          <div className="trait-note w-full" data-known="true">
            <p className="label m-0 text-steel">Trait revealed</p>
            <p className="m-0 mt-[2px] flex flex-wrap items-center gap-[6px] font-label text-[13px] leading-[18px]">
              <span className="tag-chip flat-chip">
                {TAG_LABELS[worker.quirk.tag]}
              </span>
              <span>
                <strong>{signed(worker.quirk.mod)}</strong> to every needed
                skill on posts with this tag.
              </span>
            </p>
            {feedback !== null && (
              <p className="why-note m-0 mt-2">Came back with: {feedback}</p>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
