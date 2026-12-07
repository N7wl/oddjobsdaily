import type { ShiftWorker, Skill } from '../../shared/types';
import {
  SKILL_LABEL,
  SKILL_SHORT,
  SKILLS,
  STATUS_MOD,
  hourLabel,
  signed,
} from '../lib/format';
import { WorkerPortrait } from './WorkerPortrait';

export type SkillAdd = { skill: Skill; n: number };

type WorkerBadgeProps = {
  worker: ShiftWorker;
  /** First hour the worker is free again; null when free now. */
  awayUntil: number | null;
  /** Place in the team being built: 0 is the leader, null when not in it. */
  draftIndex: number | null;
  /**
   * What the worker brings to each skill the selected job needs, or null
   * when no job is selected or the worker is away.
   */
  adds: SkillAdd[] | null;
  /** The selected job's crew is full and this worker is not in it. */
  crewFull: boolean;
  /** Whether the worker's quirk tag is on the selected job. */
  quirkHit: boolean;
  inspected: boolean;
  onTap: () => void;
};

const STATUS_FLAG = {
  normal: null,
  burntOut: 'Burnt -1',
  firedUp: 'Fired +1',
};

const STATUS_SPOKEN = {
  normal: '',
  burntOut: ' Burnt out: minus 1 to all skills.',
  firedUp: ' Fired up: plus 1 to all skills.',
};

export const WorkerBadge = ({
  worker,
  awayUntil,
  draftIndex,
  adds,
  crewFull,
  quirkHit,
  inspected,
  onTap,
}: WorkerBadgeProps) => {
  const mod = STATUS_MOD[worker.status];
  const flag = STATUS_FLAG[worker.status];
  const away = awayUntil !== null;
  const inDraft = draftIndex !== null;
  const skillsSpoken = SKILLS.map(
    (s) => `${SKILL_LABEL[s].toLowerCase()} ${worker.skills[s] + mod}`
  ).join(', ');
  const addsSpoken =
    adds === null
      ? ''
      : ` Adds ${adds.map((a) => `${a.n} ${SKILL_LABEL[a.skill].toLowerCase()}`).join(', ')}.`;
  const stateSpoken = away
    ? `Away until ${hourLabel(awayUntil)}.`
    : inDraft
      ? `In the team.${addsSpoken} Tap to take them off.`
      : adds === null
        ? 'Free.'
        : crewFull
          ? `Free, but the crew is full.${addsSpoken}`
          : `Free.${addsSpoken} Tap to add to the team.`;
  const label = `${worker.name}, ${worker.role}. ${skillsSpoken}. Quirk: ${worker.quirk.tag} ${signed(worker.quirk.mod)}.${STATUS_SPOKEN[worker.status]} ${stateSpoken}`;

  return (
    <button
      type="button"
      className="badge"
      aria-label={label}
      aria-pressed={inDraft}
      data-away={away}
      data-inspected={inspected}
      data-pick={adds !== null && !inDraft && !crewFull}
      data-full={crewFull && !inDraft}
      onClick={onTap}
    >
      {inDraft && (
        <span className="draft-tag anim-thunk" aria-hidden="true">
          {draftIndex === 0 ? 'Lead' : `#${draftIndex + 1}`}
        </span>
      )}
      <span className="relative flex w-full justify-center">
        <WorkerPortrait workerId={worker.id} size={36} />
        {flag !== null && (
          <span className="status-flag" data-kind={worker.status}>
            {flag}
          </span>
        )}
      </span>
      <span className="flex h-[24px] w-full items-center justify-center text-center font-sign text-[11px] leading-[12px] font-bold">
        <span className="line-clamp-2">{worker.name}</span>
      </span>
      <span className="grid w-full grid-cols-3 text-center">
        {SKILLS.map((s) => (
          <span key={s} className="flex flex-col">
            <span className="font-label text-[8px] leading-[9px] font-bold text-ink-soft">
              {SKILL_SHORT[s]}
            </span>
            <span
              className={`text-[13px] leading-[14px] font-bold ${
                mod > 0 ? 'text-accent-deep' : ''
              }`}
            >
              {worker.skills[s] + mod}
            </span>
          </span>
        ))}
      </span>
      <span
        className="tag-chip quirk-chip max-w-full truncate"
        data-hit={quirkHit ? (worker.quirk.mod > 0 ? 'good' : 'bad') : 'none'}
      >
        {worker.quirk.tag} {signed(worker.quirk.mod)}
      </span>
      <span
        className="flex h-[26px] w-full flex-col items-center justify-center"
        aria-hidden="true"
      >
        {away ? (
          <>
            <span className="label text-[9px]! leading-[11px]! text-ink-soft">
              Away until
            </span>
            <span className="font-label text-[11px] leading-[13px] font-bold whitespace-nowrap">
              {hourLabel(awayUntil)}
            </span>
          </>
        ) : adds !== null ? (
          crewFull && !inDraft ? (
            <span className="label text-[9px]! leading-[11px]! text-ink-soft">
              Crew full
            </span>
          ) : (
            adds.map((a) => (
              <span
                key={a.skill}
                className="adds-line"
                data-zero={a.n <= 0}
              >
                +{a.n} {SKILL_SHORT[a.skill]}
              </span>
            ))
          )
        ) : (
          <span className="label text-accent-deep">Free</span>
        )}
      </span>
    </button>
  );
};
