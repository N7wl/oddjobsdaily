import { ROLE_LABELS, TAG_LABELS } from '../../shared/config';
import { teamLabel } from '../../shared/engine';
import type { ShiftWorker } from '../../shared/types';
import { backLabel, leftLabel, money, needClue, needList, payLabel, payShort, slotsLabel } from '../lib/format';
import { BIG_TECH_TAG, isBigTech } from '../lib/bigTech';
import { type BoardItem, CLOSING_HOUR, backAt, hoursLeft } from '../lib/shiftState';
import { PostNeeds } from './NeedBars';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type PostSlipProps = {
  item: BoardItem;
  hour: number;
  /** The people sent to this post, in the order they were picked. */
  sent: ShiftWorker[];
  selected: boolean;
  onTap: () => void;
};

/**
 * A job listing on the board. Open: everything a recruiter reads before
 * sending someone. Sent or out: who went and when they are back, nothing
 * about how it is going. Done: the stamps and the fee.
 */
export const PostSlip = ({ item, hour, sent, selected, onTap }: PostSlipProps) => {
  const { job, state, assignment, result } = item;
  const names = teamLabel(sent.map((w) => w.name));

  if (state === 'done' && result !== null) {
    const ratings = job.team ? result.outcomes.slice(0, 1) : result.outcomes;
    const spoken =
      result.outcomes.length === 0
        ? `${job.title}. Closed with nobody sent.`
        : `${job.title}. ${names}: ${money(result.earned)} earned.`;
    return (
      <button
        type="button"
        className="post-slip"
        data-state="done"
        data-team={job.team}
        data-selected={selected}
        data-job-id={job.id}
        aria-label={`${spoken} Open the report.`}
        onClick={onTap}
      >
        <span className="post-done" aria-hidden="true">
          <span className="post-stamps">
            {ratings.length === 0 ? (
              <RatingStamp rating="missed" variant="chip" />
            ) : (
              ratings.map((o) => <RatingStamp key={o.workerId} rating={o.rating} variant="chip" />)
            )}
          </span>
          <span className="post-title post-title-done">{job.title}</span>
          <span className="post-pay">+{money(result.earned)}</span>
        </span>
      </button>
    );
  }

  if ((state === 'sent' || state === 'out') && assignment !== null) {
    const due = backLabel(backAt(job, assignment), CLOSING_HOUR);
    return (
      <button
        type="button"
        className="post-slip"
        data-state={state}
        data-team={job.team}
        data-selected={selected}
        data-job-id={job.id}
        aria-label={`${job.title}. ${names} at interview, ${due}.${state === 'sent' ? ' Open to call them back.' : ''}`}
        onClick={onTap}
      >
        <span className="post-top" aria-hidden="true">
          <span className="post-title">{job.title}</span>
          <span className="post-pay">{payShort(job)}</span>
        </span>
        <span className="post-away" aria-hidden="true">
          <span className="flex shrink-0 -space-x-[6px]">
            {sent.map((w) => (
              <span key={w.id} className="mini-portrait">
                <WorkerPortrait name={w.name} age={w.age} size={22} />
              </span>
            ))}
          </span>
          <span className="post-away-text">
            {names}: at interview, {due}
          </span>
        </span>
        {state === 'sent' && (
          <span className="post-undo" aria-hidden="true">
            Tap to call back (until Next hour)
          </span>
        )}
      </button>
    );
  }

  const left = hoursLeft(job, hour);
  const lastCall = left <= 1;
  const needsSpoken = needList(job.needs)
    .map((n) => needClue(n.skill, n.need, job.team))
    .join(', ');
  const big = isBigTech(job);
  const label = `${big ? `${BIG_TECH_TAG} post. ` : ''}${job.title}, for ${job.client}. ${ROLE_LABELS[job.role]}. ${job.tags
    .map((t) => TAG_LABELS[t])
    .join(', ')}. Needs ${needsSpoken}${job.team ? ', for the team together' : ''}. ${slotsLabel(job)}, ${
    job.duration
  } hour interview, ${payLabel(job)}, ${leftLabel(left)}.`;

  return (
    <button
      type="button"
      className="post-slip"
      data-state="open"
      data-team={job.team}
      data-tier={big ? 'big' : 'normal'}
      data-last={lastCall}
      data-selected={selected}
      data-job-id={job.id}
      aria-label={label}
      onClick={onTap}
    >
      {job.team && (
        <span className="post-ribbon" aria-hidden="true">
          Team post: 3 people, judged together
        </span>
      )}
      {big && (
        <span className="big-head" aria-hidden="true">
          <span className="big-tag">{BIG_TECH_TAG}</span>
          <span className="big-company">{job.client}</span>
        </span>
      )}
      <span className="post-top" aria-hidden="true">
        <span className="post-title">{job.title}</span>
        <span className="post-pay">{payShort(job)}</span>
      </span>
      <span className="post-sub" aria-hidden="true">
        <span className="post-client">
          {job.client} · {ROLE_LABELS[job.role]}
        </span>
        <span className="post-facts">
          {slotsLabel(job)} · {job.duration} hr
        </span>
      </span>
      <span className="post-chips" aria-hidden="true">
        {job.tags.map((tag) => (
          <span key={tag} className="tag-chip">
            {TAG_LABELS[tag]}
          </span>
        ))}
      </span>
      <span className="post-foot" aria-hidden="true">
        <PostNeeds needs={job.needs} team={job.team} compact />
        <span className="post-left" data-last={lastCall}>
          {leftLabel(left)}
        </span>
      </span>
    </button>
  );
};
