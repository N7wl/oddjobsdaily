import type { Skill } from '../../shared/types';
import { SKILL_LABEL, SKILL_SLOT_LABEL, needList } from '../lib/format';

/**
 * The "met" tick, drawn rather than typed: U+2713 is not in the bundled
 * fonts' Latin subset, so as text it would come from whatever font the
 * device has. Sized in em so it shrinks with the count.
 */
const Tick = () => (
  <svg className="need-tick" viewBox="0 0 12 12" aria-hidden="true">
    <path
      d="M2 6.5 5 9.5 10.5 2.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    />
  </svg>
);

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
      <span className="label skill-label w-[60px] shrink-0">{SKILL_SLOT_LABEL[skill]}</span>
      <span className="need-track" data-met={met}>
        <span className="need-fill" style={{ width: `${pct}%` }} />
      </span>
      <span
        className="need-count w-[52px] shrink-0 text-right"
        data-met={met}
        aria-hidden="true"
      >
        {have}/{need}
        {met && <Tick />}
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
