import { SKILL_LABELS, TAG_LABELS } from '../../shared/config';
import { visibleSkills } from '../../shared/engine';
import type { ApplicantState, ShiftWorker } from '../../shared/types';
import { SKILLS, STATUS_RIBBON, backLabel, hourLabel, mutualConnections, signed, skillInitial } from '../lib/format';
import { CLOSING_HOUR } from '../lib/shiftState';
import { RegularMark } from './ApplicantBadge';
import { WorkerPortrait } from './WorkerPortrait';

// One card design for an applicant, wherever they show up: a small trading
// card (the lobby strip on the map, the hand on a post's desk) and a large
// one (lifted out of the hand, and on the applicant's own sheet): a paper CV
// made into a collectible card.

/** The OpenToWork regular alone wears the job site's green ring around the photo. */
const openToWork = (worker: ShiftWorker): boolean => worker.id === 'opentowork';

const stageOf = (worker: ShiftWorker): string | null =>
  worker.stage !== undefined && worker.stage !== '' ? worker.stage : null;

/** "Sana, Networker, regular": the first name, then the type when there is one. */
const spokenWho = (worker: ShiftWorker): string =>
  `${worker.name}${worker.type !== undefined ? `, ${worker.type}` : ''}${worker.regular ? ', regular' : ''}`;

const spokenSkills = (worker: ShiftWorker): string => {
  const skills = visibleSkills(worker);
  return SKILLS.map((s) => `${SKILL_LABELS[s]} ${skills[s]}`).join(', ');
};

const traitLine = (worker: ShiftWorker): string =>
  `${worker.quirk.text} (${TAG_LABELS[worker.quirk.tag]} ${signed(worker.quirk.mod)})`;

const Tick = () => (
  <span className="tcard-tick anim-thunk" aria-hidden="true">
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
);

type SmallCardProps = {
  worker: ShiftWorker;
  state: ApplicantState;
  /**
   * 'pick': in the hand on a post's desk, tapped in and out of the send.
   * 'open': in the lobby strip, a tap opens their full card.
   */
  use: 'pick' | 'open';
  picked?: boolean;
  /** Walked in this hour: the card slides into its seat. */
  arriving?: boolean;
  onTap: () => void;
};

/**
 * The small trading card: Code and Logic in the top corners, the face, the
 * name and Nepo underneath. A band across the photo says what a glance
 * needs: back at 11am (greyed, at an interview), burnt out, fired up, or
 * that the trait is known. It never says how well they fit a post.
 */
export const SmallCard = ({ worker, state, use, picked = false, arriving = false, onTap }: SmallCardProps) => {
  const away = use === 'pick' ? state.where !== 'lobby' : state.where === 'interview';
  const skills = visibleSkills(worker);
  const ribbon = STATUS_RIBBON[worker.status];
  const backHour = state.freeAt ?? CLOSING_HOUR + 1;
  const due = backLabel(backHour, CLOSING_HOUR);
  const band = away
    ? backHour > CLOSING_HOUR
      ? 'after 5pm'
      : `back ${hourLabel(backHour)}`
    : (ribbon ?? (state.traitKnown ? 'trait known' : null));
  const bandKind = away ? 'away' : ribbon !== null ? worker.status : 'known';
  const stage = stageOf(worker);
  const who = `${spokenWho(worker)}.`;
  const label =
    use === 'pick'
      ? `${who}${stage !== null ? ` ${stage}.` : ''} ${spokenSkills(worker)}.${ribbon !== null ? ` ${ribbon}.` : ''} CV: ${
          worker.bio
        } ${state.traitKnown ? `Trait: ${traitLine(worker)}` : ''} ${
          away ? `At interview, ${due}. Cannot be picked.` : picked ? 'Picked. Tap to put them back.' : 'Free. Tap to pick.'
        }`
      : `${who} ${spokenSkills(worker)}.${ribbon !== null ? ` ${ribbon}.` : ''} ${away ? `At interview, ${due}` : 'Free'}.${
          state.traitKnown ? ' Trait known.' : ''
        } Open their card.`;

  return (
    <button
      type="button"
      className={`tcard ${arriving ? 'anim-walkin' : ''}`}
      aria-label={label}
      {...(use === 'pick' ? { 'aria-pressed': picked, 'aria-disabled': away } : {})}
      data-use={use}
      data-away={away}
      data-picked={picked}
      data-status={worker.status}
      onClick={onTap}
    >
      <span className="tcard-corner" aria-hidden="true">
        <span>
          {skillInitial('muscle')}
          <b>{skills.muscle}</b>
        </span>
        {worker.regular && <RegularMark />}
        <span>
          {skillInitial('brains')}
          <b>{skills.brains}</b>
        </span>
      </span>
      <span className="tcard-photo" data-open={openToWork(worker)} data-band={band !== null} aria-hidden="true">
        <WorkerPortrait name={worker.name} age={worker.age} look={worker.look} size={48} />
        {band !== null && (
          <span className="tcard-band" data-kind={bandKind}>
            {band}
          </span>
        )}
      </span>
      <span className="tcard-name" aria-hidden="true">
        {worker.name}
      </span>
      <span className="tcard-nepo" aria-hidden="true">
        {skillInitial('charm')}
        <b>{skills.charm}</b>
      </span>
      {picked && <Tick />}
    </button>
  );
};

/** The paperclip that holds the photo to the CV. */
const Paperclip = () => (
  <svg className="cvcard-clip" width="14" height="34" viewBox="0 0 14 34" aria-hidden="true">
    <path
      d="M3.5 9v15.5a3.5 3.5 0 0 0 7 0V6.5a5 5 0 0 0-10 0V26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      transform="translate(1.5 1.5)"
    />
  </svg>
);

type CvCardProps = {
  worker: ShiftWorker;
  state: ApplicantState;
  /** 'large' stands alone; 'mini' is one of two or three side by side. */
  size: 'large' | 'mini';
  /** Show the trait's place even while it is hidden ("???"). */
  traitSlot?: boolean;
  /** On a desk: the whole card is a button that puts it back in the hand. */
  onPutBack?: () => void;
};

/**
 * The large card: a paper CV made into a collectible. A paperclip, a big
 * photo, the first name with their type as a small lanyard tag beside it
 * and their stage in life under it, the role line, the CV line under
 * "Experience", and Code, Logic and Nepo as three stat boxes, with Nepo
 * also spelled out as mutual connections. A known trait is printed on it.
 */
export const CvCard = ({ worker, state, size, traitSlot = false, onPutBack }: CvCardProps) => {
  const skills = visibleSkills(worker);
  const ribbon = STATUS_RIBBON[worker.status];
  const stage = stageOf(worker);
  const away = state.where === 'interview';
  const large = size === 'large';

  return (
    <div
      className="cvcard anim-lift"
      role="group"
      aria-label={`${spokenWho(worker)}: CV card`}
      data-size={size}
      data-away={away}
      data-status={worker.status}
    >
      <Paperclip />
      <div className="cvcard-head">
        <p className="cvcard-name">
          {worker.regular && <RegularMark />}
          {worker.name}
        </p>
        {worker.type !== undefined && <span className="cvcard-type">{worker.type}</span>}
        {worker.regular && large && <span className="cvcard-regular">regular</span>}
        {stage !== null && <p className="cvcard-stage">{stage}</p>}
      </div>
      <div className="cvcard-body">
        <span className="cvcard-photo" data-open={openToWork(worker)}>
          <WorkerPortrait name={worker.name} age={worker.age} look={worker.look} size={large ? 92 : 56} />
          {(away || ribbon !== null) && (
            <span className="cvcard-band" data-kind={away ? 'away' : worker.status}>
              {away ? 'at interview' : ribbon}
            </span>
          )}
        </span>
        <div className="cvcard-text">
          {large && <p className="cvcard-role">{worker.role}</p>}
          <p className="cvcard-h">Experience</p>
          <p className="cvcard-cv">{worker.bio}</p>
        </div>
      </div>
      <ul className="cvcard-stats" aria-label="Skills">
        {SKILLS.map((s) => (
          <li key={s} data-skill={s}>
            <b>{skills[s]}</b>
            <span>{SKILL_LABELS[s]}</span>
            {s === 'charm' && <small>{mutualConnections(skills[s])}</small>}
          </li>
        ))}
      </ul>
      {state.traitKnown ? (
        <p className="cvcard-trait" data-known="true">
          <span className="cvcard-trait-h">Trait</span>
          {traitLine(worker)}
        </p>
      ) : (
        traitSlot && (
          <p className="cvcard-trait" data-known="false">
            <span className="cvcard-trait-h">Trait</span>
            ??? Hidden. The CV line may hint at it. You find out if they come back rejected.
          </p>
        )
      )}
      {onPutBack !== undefined && (
        <button
          type="button"
          className="cvcard-back"
          aria-label={`Put ${worker.name} back in the lobby`}
          onClick={onPutBack}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
};
