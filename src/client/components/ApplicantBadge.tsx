import { SKILL_LABELS } from '../../shared/config';
import { visibleSkills } from '../../shared/engine';
import type { ApplicantState, ShiftWorker } from '../../shared/types';
import { SKILLS, STATUS_RIBBON, hourLabel, skillInitial } from '../lib/format';
import { CLOSING_HOUR } from '../lib/shiftState';
import { WorkerPortrait } from './WorkerPortrait';

type ApplicantBadgeProps = {
  worker: ShiftWorker;
  state: ApplicantState;
  /** Walked in this hour: the badge slides into its seat. */
  arriving: boolean;
  onTap: () => void;
};

/** The small yellow star that marks a regular. */
export const RegularMark = () => (
  <svg className="regular-mark" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7-6.3-3.4-6.3 3.4 1.3-7L1.8 9.2l7.1-.9z"
      fill="var(--color-lanyard)"
      stroke="var(--color-ink)"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * An applicant's ID badge in the lobby strip: face, name, the three skills
 * and whether they are free. Tapping it opens their full card. Someone at
 * an interview stays in their seat, greyed out, with the hour they are back.
 */
export const ApplicantBadge = ({ worker, state, arriving, onTap }: ApplicantBadgeProps) => {
  const away = state.where === 'interview';
  const skills = visibleSkills(worker);
  const back = state.freeAt === null || state.freeAt > CLOSING_HOUR ? 'after 5pm' : hourLabel(state.freeAt);
  const ribbon = STATUS_RIBBON[worker.status];
  const spokenSkills = SKILLS.map((s) => `${SKILL_LABELS[s]} ${skills[s]}`).join(', ');
  const label = `${worker.name}${worker.regular ? ', regular' : ''}. ${spokenSkills}.${
    ribbon !== null ? ` ${ribbon}.` : ''
  } ${away ? `At interview, back ${back === 'after 5pm' ? back : `at ${back}`}` : 'Free'}.${
    state.traitKnown ? ' Trait known.' : ''
  } Open their card.`;
  return (
    <button
      type="button"
      className={`badge ${arriving ? 'anim-walkin' : ''}`}
      aria-label={label}
      data-away={away}
      data-status={worker.status}
      onClick={onTap}
    >
      {worker.regular && <RegularMark />}
      {state.traitKnown && (
        <span className="badge-known" aria-hidden="true">
          T
        </span>
      )}
      <WorkerPortrait name={worker.name} age={worker.age} size={28} />
      <span className="badge-name" aria-hidden="true">
        {worker.name}
      </span>
      <span className="badge-skills" aria-hidden="true">
        {SKILLS.map((s) => (
          <span key={s}>
            {skillInitial(s)}
            <b>{skills[s]}</b>
          </span>
        ))}
      </span>
      <span className="badge-state" aria-hidden="true">
        <span className="badge-line">{away ? 'at interview' : 'free'}</span>
        <span
          className="badge-line badge-sub"
          data-kind={away ? 'away' : ribbon !== null ? worker.status : state.traitKnown ? 'known' : 'none'}
        >
          {away ? `back ${back}` : (ribbon ?? (state.traitKnown ? 'trait known' : ''))}
        </span>
      </span>
    </button>
  );
};

/** A seat nobody is in: its applicant was hired and no walk-in came. */
export const EmptySeat = () => (
  <div className="badge badge-empty" role="img" aria-label="Empty seat">
    <span aria-hidden="true">empty seat</span>
  </div>
);
