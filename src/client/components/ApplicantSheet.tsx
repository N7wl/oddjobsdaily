import { SKILL_LABELS, TAG_LABELS } from '../../shared/config';
import { visibleSkills } from '../../shared/engine';
import type { ApplicantState, ShiftJob, ShiftWorker } from '../../shared/types';
import { SKILLS, STATUS_NOTE, STATUS_RIBBON, backLabel, signed } from '../lib/format';
import { CLOSING_HOUR } from '../lib/shiftState';
import { RegularMark } from './ApplicantBadge';
import { BottomSheet } from './BottomSheet';
import { WorkerPortrait } from './WorkerPortrait';

type ApplicantSheetProps = {
  worker: ShiftWorker;
  state: ApplicantState;
  /** The post they are at an interview for, if any. */
  awayOn: ShiftJob | null;
  /** The feedback line they came back with, once rejected. */
  feedback: string | null;
  onClose: () => void;
};

const DOTS = [1, 2, 3, 4, 5, 6];

/**
 * An applicant's full card: who they are (`about`, absent on days stored
 * before the cast), CV line, skills, today's status and the hidden
 * trait, which stays "???" until the engine says it is known.
 */
export const ApplicantSheet = ({ worker, state, awayOn, feedback, onClose }: ApplicantSheetProps) => {
  const free = state.where === 'lobby';
  const skills = visibleSkills(worker);
  const ribbon = STATUS_RIBBON[worker.status];
  const note = STATUS_NOTE[worker.status];
  const header = (
    <>
      <h2 className="m-0 flex items-center gap-[6px] font-display text-[18px] leading-[22px] font-bold">
        {worker.name}
        {worker.regular && (
          <span className="regular-tag">
            <RegularMark />
            regular
          </span>
        )}
      </h2>
      {worker.stage !== undefined && worker.stage !== '' && (
        <p className="stage-line label m-0 mt-[3px]">{worker.stage}</p>
      )}
      <p className="m-0 mt-[2px] text-[13px] leading-[17px] text-steel">{worker.role}</p>
    </>
  );

  return (
    <BottomSheet title={`${worker.name}'s card`} header={header} onClose={onClose} maxShare={0.8}>
      <div className="flex flex-col gap-3 px-3 pb-4">
        {worker.about !== undefined && worker.about !== '' && (
          <p className="about-line m-0 text-[13px] leading-[18px] break-words">{worker.about}</p>
        )}
        <div className="flex gap-3">
          <div className="id-photo shrink-0 self-start">
            <WorkerPortrait name={worker.name} age={worker.age} size={64} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="label m-0 text-steel">From the CV</p>
            <p className="cv-line m-0 mt-[2px]">{worker.bio}</p>
            <p className="label m-0 mt-2" data-free={free}>
              {free
                ? 'In the lobby, free now'
                : `At interview${awayOn ? ` for ${awayOn.title}` : ''}, ${backLabel(state.freeAt ?? CLOSING_HOUR + 1, CLOSING_HOUR)}`}
            </p>
          </div>
        </div>

        <ul className="m-0 flex list-none flex-col gap-[6px] p-0" aria-label="Skills">
          {SKILLS.map((skill) => (
            <li key={skill} className="flex items-center gap-2">
              <span className="label skill-label w-[60px] shrink-0">{SKILL_LABELS[skill]}</span>
              <span className="flex gap-[5px]" aria-hidden="true">
                {DOTS.map((d) => (
                  <span key={d} className="skill-dot" data-on={d <= skills[skill]} />
                ))}
              </span>
              <span className="text-[15px] leading-[18px] font-bold">{skills[skill]}</span>
            </li>
          ))}
        </ul>
        {note !== null && (
          <p className="memo m-0 px-3 py-2 text-[13px] leading-[18px]">
            <strong className="uppercase">{ribbon}</strong>. {note}
          </p>
        )}

        <div className="trait-note" data-known={state.traitKnown}>
          {state.traitKnown ? (
            <>
              <p className="label m-0 text-steel">Trait revealed</p>
              <p className="m-0 mt-[2px] font-display text-[15px] leading-[20px] font-bold">{worker.quirk.text}</p>
              <p className="m-0 mt-[6px] flex flex-wrap items-center gap-[6px] font-label text-[13px] leading-[18px]">
                <span className="tag-chip flat-chip">{TAG_LABELS[worker.quirk.tag]}</span>
                <span>
                  <strong>{signed(worker.quirk.mod)}</strong> to every needed skill on posts with this tag.
                </span>
              </p>
              {feedback !== null && (
                <p className="why-note m-0 mt-2">Came back with: {feedback}</p>
              )}
            </>
          ) : (
            <>
              <p className="m-0 font-display text-[15px] leading-[20px] font-bold">Trait: ???</p>
              <p className="m-0 mt-[2px] font-label text-[13px] leading-[18px] text-steel">
                Hidden. The CV line may hint at it. You find out if they come back rejected.
              </p>
            </>
          )}
        </div>
      </div>
    </BottomSheet>
  );
};
