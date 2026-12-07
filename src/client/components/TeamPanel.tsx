import { earnedFor, previewRating, teamSkills } from '../../shared/engine';
import type { Puzzle, ShiftJob, Skill } from '../../shared/types';
import { SKILL_LABEL, money, needList } from '../lib/format';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type TeamPanelProps = {
  puzzle: Puzzle;
  job: ShiftJob;
  /** The team being built; [0] is the leader. */
  draftWorkerIds: string[];
  onSend: () => void;
  onClose: () => void;
};

type NeedBarProps = { skill: Skill; need: number; have: number };

/** A pencil-shaded bar on paper: fills with the team total, inks green when met. */
const NeedBar = ({ skill, need, have }: NeedBarProps) => {
  const met = have >= need;
  const pct = need > 0 ? Math.min(100, Math.round((have / need) * 100)) : 100;
  return (
    <div
      className="flex h-[18px] items-center gap-2"
      role="meter"
      aria-label={`${SKILL_LABEL[skill]}: team has ${have} of ${need} needed`}
      aria-valuemin={0}
      aria-valuemax={need}
      aria-valuenow={Math.min(have, need)}
    >
      <span className="label w-[50px] shrink-0">{SKILL_LABEL[skill]}</span>
      <span className="need-track" data-met={met}>
        <span className="need-fill" style={{ width: `${pct}%` }} />
      </span>
      <span
        className="need-count w-[64px] shrink-0 text-right"
        data-met={met}
        aria-hidden="true"
      >
        {have}/{need}
        {met ? ' ✓' : ''}
      </span>
    </div>
  );
};

/**
 * The crew sheet for the selected job: what it needs, what the current team
 * brings, the predicted stamp and pay, and the Send button.
 */
export const TeamPanel = ({
  puzzle,
  job,
  draftWorkerIds,
  onSend,
  onClose,
}: TeamPanelProps) => {
  const have = teamSkills(puzzle, draftWorkerIds, job.id);
  const empty = draftWorkerIds.length === 0;
  const rating = empty ? null : previewRating(puzzle, draftWorkerIds, job.id);
  const pay = rating === null ? 0 : earnedFor(job.pay, rating);
  const full = draftWorkerIds.length >= job.teamMax;
  const slots = Array.from({ length: job.teamMax }, (_, i) => {
    const id = draftWorkerIds[i];
    return id === undefined
      ? null
      : (puzzle.workers.find((w) => w.id === id) ?? null);
  });
  const hint = empty
    ? job.teamMax === 1
      ? 'Tap a worker below'
      : `Tap up to ${job.teamMax} workers`
    : full
      ? job.teamMax === 1
        ? 'Tap them again to swap'
        : 'Crew full. Tap one to swap'
      : `Room for ${job.teamMax - draftWorkerIds.length} more`;

  return (
    <section
      aria-label={`Build a team for ${job.title}`}
      className="team-panel shrink-0 px-2 pt-1 pb-[6px]"
    >
      <div className="flex h-[44px] items-center gap-1">
        <button
          type="button"
          className="-ml-2 flex h-[44px] w-[40px] shrink-0 items-center justify-center border-0 bg-transparent font-sign text-[22px] leading-none text-ink"
          aria-label="Put the ticket back"
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-[13px] leading-[16px] font-bold">
            {job.title}
          </p>
          <p className="label m-0 truncate text-ink-soft">
            {job.teamMax === 1 ? 'Solo' : `Crew of up to ${job.teamMax}`} ·{' '}
            {job.duration} hr · pays {money(job.pay)}
          </p>
        </div>
        <div
          className="flex shrink-0 flex-col items-end gap-[2px]"
          aria-live="polite"
        >
          {rating === null ? (
            <span className="label text-ink-soft">no crew yet</span>
          ) : (
            <span key={rating} className="flex">
              <RatingStamp rating={rating} variant="stamp" />
            </span>
          )}
          <span className="text-[13px] leading-[15px] font-bold">
            <span className="sr-only">Predicted pay </span>
            {money(pay)}
          </span>
        </div>
      </div>

      <div className="mt-[2px] flex flex-col gap-[3px]">
        {needList(job.needs).map(({ skill, need }) => (
          <NeedBar key={skill} skill={skill} need={need} have={have[skill]} />
        ))}
      </div>

      <div className="mt-[6px] flex h-[44px] items-center gap-[6px]">
        <ol className="m-0 flex list-none gap-1 p-0" aria-label="Team">
          {slots.map((w, i) => (
            <li
              key={w?.id ?? `empty-${i}`}
              className="crew-slot"
              data-filled={w !== null}
              aria-label={
                w === null
                  ? 'Empty place'
                  : `${w.name}${i === 0 ? ', leader' : ''}`
              }
            >
              {w !== null && (
                <>
                  <span className="anim-thunk">
                    <WorkerPortrait workerId={w.id} size={30} />
                  </span>
                  {i === 0 && job.teamMax > 1 && (
                    <span className="crew-lead">lead</span>
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
        <p className="m-0 min-w-0 flex-1 text-[11px] leading-[13px] text-ink-soft">
          {hint}
        </p>
        <button
          type="button"
          className="btn-primary btn-send shrink-0"
          disabled={empty}
          onClick={onSend}
        >
          Send team
        </button>
      </div>
    </section>
  );
};
