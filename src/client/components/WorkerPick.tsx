import type { ShiftWorker } from '../../shared/types';
import {
  SKILL_LABEL,
  SKILL_SHORT,
  STATUS_RIBBON,
  hourLabel,
  signed,
  skillsToday,
} from '../lib/format';
import { WILDCARD_RIBBON } from '../lib/wildcard';
import { WorkerPortrait } from './WorkerPortrait';

type WorkerPickProps = {
  worker: ShiftWorker;
  /** First hour the worker is free again; null when free now. */
  awayUntil: number | null;
  /** In the team being built. Order never matters, so there is no rank. */
  picked: boolean;
  onTap: () => void;
};

const STATUS_SPOKEN = {
  normal: '',
  burntOut: ' Burnt out today: minus 1 to every skill.',
  firedUp: ' Fired up today: plus 1 to every skill.',
};

/**
 * A worker in the ticket sheet: skills, quirk and status, tapped in and out
 * of the team. Never says how well the worker fits the job (rule 14).
 */
export const WorkerPick = ({ worker, awayUntil, picked, onTap }: WorkerPickProps) => {
  const away = awayUntil !== null;
  const inTeam = picked;
  const wild = worker.move !== undefined;
  const ribbon = away
    ? `back ${hourLabel(awayUntil)}`
    : wild
      ? WILDCARD_RIBBON
      : STATUS_RIBBON[worker.status];
  const skills = skillsToday(worker);
  const state = away
    ? `Out until ${hourLabel(awayUntil)}, cannot join.`
    : inTeam
      ? 'In the team. Tap to take them off.'
      : 'Free. Tap to add to the team.';
  const label = `${worker.name}${wild ? ", today's wildcard" : ''}. ${skills
    .map((s) => `${SKILL_LABEL[s.skill].toLowerCase()} ${s.value}`)
    .join(', ')}. Quirk: ${worker.quirk.text} (${worker.quirk.tag} ${signed(worker.quirk.mod)}).${STATUS_SPOKEN[worker.status]} ${state}`;

  return (
    <button
      type="button"
      className="pick"
      aria-pressed={inTeam}
      aria-disabled={away}
      aria-label={label}
      data-away={away}
      onClick={onTap}
    >
      {inTeam && (
        <span className="pick-tick anim-thunk" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 12 12">
            <path d="M2.2 6.4 4.8 9 9.8 3.2" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
      <span className="flex justify-center" aria-hidden="true">
        <WorkerPortrait workerId={worker.id} size={32} />
      </span>
      {/* Under the face, never over it; the empty row keeps the five aligned. */}
      <span
        className="pick-ribbon"
        data-kind={ribbon === null ? 'none' : away ? 'away' : wild ? 'wildcard' : worker.status}
        aria-hidden="true"
      >
        {ribbon ?? ''}
      </span>
      <span className="pick-name" aria-hidden="true">
        {worker.name}
      </span>
      <span className="flex w-full flex-col" aria-hidden="true">
        {skills.map((s) => (
          <span key={s.skill} className="pick-skill">
            <span>{SKILL_SHORT[s.skill]}</span>
            <span className="font-bold">{s.value}</span>
          </span>
        ))}
      </span>
      <span className="pick-quirk" aria-hidden="true">
        {worker.quirk.tag} {signed(worker.quirk.mod)}
      </span>
    </button>
  );
};
