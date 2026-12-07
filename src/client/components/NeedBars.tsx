import type { Skill } from '../../shared/types';
import { SKILL_LABEL, needList } from '../lib/format';

type NeedBarProps = { skill: Skill; need: number; have: number };

/**
 * A pencil-shaded bar on paper: fills with what the team had, inks green
 * when the need was met. The count shows any overshoot ("11/9").
 */
const NeedBar = ({ skill, need, have }: NeedBarProps) => {
  const met = have >= need;
  const pct = need > 0 ? Math.min(100, Math.round((have / need) * 100)) : 100;
  return (
    <div
      className="flex min-h-[18px] items-center gap-2"
      role="meter"
      aria-label={`${SKILL_LABEL[skill]}: needed ${need}, team had ${have}`}
      aria-valuemin={0}
      aria-valuemax={need}
      aria-valuenow={Math.min(have, need)}
    >
      <span className="label w-[60px] shrink-0">{SKILL_LABEL[skill]}</span>
      <span className="need-track" data-met={met}>
        <span className="need-fill" style={{ width: `${pct}%` }} />
      </span>
      <span
        className="need-count w-[46px] shrink-0 text-right"
        data-met={met}
        aria-hidden="true"
      >
        {have}/{need}
        {met ? ' ✓' : ''}
      </span>
    </div>
  );
};

type NeedBarsProps = {
  needs: Partial<Record<Skill, number>>;
  /** Rule 8 team skill (engine teamSkills) of the team that was sent. */
  have: Record<Skill, number>;
};

/** The job's true needs against what the team had. Result screen only. */
export const NeedBars = ({ needs, have }: NeedBarsProps) => (
  <div className="flex flex-col gap-[3px]">
    {needList(needs).map(({ skill, need }) => (
      <NeedBar key={skill} skill={skill} need={need} have={have[skill]} />
    ))}
  </div>
);
