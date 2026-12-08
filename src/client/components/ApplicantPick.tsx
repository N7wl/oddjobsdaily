import { SKILL_LABELS, TAG_LABELS } from '../../shared/config';
import { visibleSkills } from '../../shared/engine';
import type { ApplicantState, ShiftWorker, Skill } from '../../shared/types';
import { SKILLS, STATUS_RIBBON, backLabel, signed } from '../lib/format';
import { CLOSING_HOUR } from '../lib/shiftState';
import { RegularMark } from './ApplicantBadge';
import { WorkerPortrait } from './WorkerPortrait';

type ApplicantPickProps = {
  worker: ShiftWorker;
  state: ApplicantState;
  picked: boolean;
  /** The skills the open post asks for: shown in bold, nothing more. */
  needed: Skill[];
  onTap: () => void;
};

/**
 * An applicant in a post's sheet: name, CV line and skills, tapped in and
 * out of the send. It never says how well the applicant fits the post.
 * Someone at an interview is listed greyed out and cannot be picked.
 */
export const ApplicantPick = ({ worker, state, picked, needed, onTap }: ApplicantPickProps) => {
  const away = state.where !== 'lobby';
  const skills = visibleSkills(worker);
  const ribbon = STATUS_RIBBON[worker.status];
  const due = backLabel(state.freeAt ?? CLOSING_HOUR + 1, CLOSING_HOUR);
  const spokenSkills = SKILLS.map((s) => `${SKILL_LABELS[s]} ${skills[s]}`).join(', ');
  const trait = state.traitKnown
    ? `Trait: ${worker.quirk.text} (${TAG_LABELS[worker.quirk.tag]} ${signed(worker.quirk.mod)})`
    : null;
  const status = away
    ? `At interview, ${due}. Cannot be picked.`
    : picked
      ? 'Picked. Tap to take them off.'
      : 'Free. Tap to pick.';
  const stage = worker.stage !== undefined && worker.stage !== '' ? worker.stage : null;
  const label = `${worker.name}${worker.regular ? ', regular' : ''}.${stage !== null ? ` ${stage}.` : ''} ${spokenSkills}.${
    ribbon !== null ? ` ${ribbon}.` : ''
  } CV: ${worker.bio} ${trait ?? ''} ${status}`;

  return (
    <button
      type="button"
      className="pick"
      aria-pressed={picked}
      aria-disabled={away}
      aria-label={label}
      data-away={away}
      onClick={onTap}
    >
      <span className="pick-face" aria-hidden="true">
        <WorkerPortrait name={worker.name} age={worker.age} size={36} />
        {picked && (
          <span className="pick-tick anim-thunk">
            <svg width="12" height="12" viewBox="0 0 12 12">
              <path
                d="M2.2 6.4 4.8 9 9.8 3.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        )}
      </span>
      <span className="pick-main" aria-hidden="true">
        <span className="pick-head">
          <span className="pick-name">
            {worker.name}
            {worker.regular && <RegularMark />}
          </span>
          {ribbon !== null && (
            <span className="pick-ribbon" data-kind={worker.status}>
              {ribbon}
            </span>
          )}
          <span className="pick-skills">
            {SKILLS.map((s) => (
              <span key={s} className="pick-skill" data-needed={needed.includes(s)}>
                {SKILL_LABELS[s]} <b>{skills[s]}</b>
              </span>
            ))}
          </span>
        </span>
        {stage !== null && <span className="pick-stage">{stage}</span>}
        {away ? (
          <span className="pick-cv">At interview, {due}.</span>
        ) : (
          <>
            <span className="pick-cv">{worker.bio}</span>
            {trait !== null && <span className="pick-trait">{trait}</span>}
          </>
        )}
      </span>
    </button>
  );
};
