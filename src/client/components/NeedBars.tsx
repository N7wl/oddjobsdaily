import { SKILL_LABELS } from '../../shared/config';
import type { Skill } from '../../shared/types';
import { needList } from '../lib/format';

/**
 * The "met" tick, drawn rather than typed: U+2713 is not in the bundled
 * fonts' Latin subset, so as text it would come from whatever font the
 * device has. Sized in em so it shrinks with the count.
 */
const Tick = () => (
  <svg className="need-tick" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2 6.5 5 9.5 10.5 2.5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

/** One person tops out at 6 on a normal post; a team of three at 15. */
const SCALE_SOLO = 6;
const SCALE_TEAM = 15;

type PostNeedsProps = {
  needs: Partial<Record<Skill, number>>;
  /** The team post: the numbers are a total for three people. */
  team: boolean;
  /** compact: one tight row for a slip on the board. */
  compact?: boolean;
};

/**
 * What a post asks for, during play: a bar and the number per needed skill.
 * It says nothing about anyone's fit.
 */
export const PostNeeds = ({ needs, team, compact = false }: PostNeedsProps) => {
  const scale = team ? SCALE_TEAM : SCALE_SOLO;
  return (
    <span
      className="post-needs"
      role="list"
      data-compact={compact}
      aria-label={team ? 'Needs, team total' : 'Needs'}
    >
      {needList(needs).map(({ skill, need }) => (
        <span key={skill} className="post-need" role="listitem">
          <span className="label post-need-label">{SKILL_LABELS[skill]}</span>
          <span className="need-pips" aria-hidden="true">
            <span className="need-pips-fill" style={{ width: `${Math.min(100, (need / scale) * 100)}%` }} />
          </span>
          <span className="post-need-num">{need}</span>
        </span>
      ))}
    </span>
  );
};

type NeedBarProps = { skill: Skill; need: number; have: number; who: string };

/**
 * A pencil-shaded bar on paper: fills with what the applicant (or team)
 * really had, inks green when the need was met. The count shows any
 * overshoot ("6/4").
 */
const NeedBar = ({ skill, need, have, who }: NeedBarProps) => {
  const met = have >= need;
  const pct = need > 0 ? Math.min(100, Math.round((have / need) * 100)) : 100;
  return (
    <div
      className="flex min-h-[18px] items-center gap-2"
      role="meter"
      aria-label={`${SKILL_LABELS[skill]}: needed ${need}, ${who} had ${have}`}
      aria-valuemin={0}
      aria-valuemax={need}
      aria-valuenow={Math.min(have, need)}
    >
      <span className="label skill-label w-[52px] shrink-0">{SKILL_LABELS[skill]}</span>
      <span className="need-track" data-met={met}>
        <span className="need-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="need-count w-[52px] shrink-0 text-right" data-met={met} aria-hidden="true">
        {have}/{need}
        {met && <Tick />}
      </span>
    </div>
  );
};

type NeedBarsProps = {
  needs: Partial<Record<Skill, number>>;
  /** Engine effectiveSkills: trait and status included. */
  have: Record<Skill, number>;
  /** Who the numbers belong to, for screen readers. */
  who: string;
};

/** The post's needs against what was really there. Result screen only. */
export const NeedBars = ({ needs, have, who }: NeedBarsProps) => (
  <div className="flex flex-col gap-[3px]">
    {needList(needs).map(({ skill, need }) => (
      <NeedBar key={skill} skill={skill} need={need} have={have[skill]} who={who} />
    ))}
  </div>
);
