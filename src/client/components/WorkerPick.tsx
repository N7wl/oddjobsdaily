import type { ShiftWorker } from '../../shared/types';
import {
  SKILL_LABEL,
  SKILL_SHORT,
  STATUS_RIBBON,
  hourLabel,
  signed,
  skillsToday,
} from '../lib/format';
import { WorkerPortrait } from './WorkerPortrait';

type WorkerPickProps = {
  worker: ShiftWorker;
  /** First hour the worker is free again; null when free now. */
  awayUntil: number | null;
  /** Place in the team being built: 0 leads, null when not in it. */
  draftIndex: number | null;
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
export const WorkerPick = ({ worker, awayUntil, draftIndex, onTap }: WorkerPickProps) => {
  const away = awayUntil !== null;
  const inTeam = draftIndex !== null;
  const ribbon = away ? `back ${hourLabel(awayUntil)}` : STATUS_RIBBON[worker.status];
  const skills = skillsToday(worker);
  const state = away
    ? `Out until ${hourLabel(awayUntil)}, cannot join.`
    : inTeam
      ? `In the team${draftIndex === 0 ? ' as leader' : ''}. Tap to take them off.`
      : 'Free. Tap to add to the team.';
  const label = `${worker.name}. ${skills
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
        <span className="pick-tag anim-thunk" aria-hidden="true">
          {draftIndex === 0 ? 'lead' : `#${draftIndex + 1}`}
        </span>
      )}
      <span className="relative flex justify-center" aria-hidden="true">
        <WorkerPortrait workerId={worker.id} size={32} />
        {ribbon !== null && (
          <span className="pick-ribbon" data-kind={away ? 'away' : worker.status}>
            {ribbon}
          </span>
        )}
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
