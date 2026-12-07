import { useLayoutEffect, useRef } from 'react';
import { teamLabel } from '../../shared/engine';
import type { ShiftWorker } from '../../shared/types';
import { hourLabel } from '../lib/format';
import { plusMoney, toneFor } from '../lib/feedback';
import type { ReturnedJob } from '../lib/shiftState';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

type ReportCardsProps = {
  /** This hour's reports, in the order they are shown. */
  cards: ReturnedJob[];
  index: number;
  workers: ShiftWorker[];
  onNext: () => void;
  onSkip: () => void;
};

const teamOf = (workers: ShiftWorker[], ids: string[]): ShiftWorker[] =>
  ids.flatMap((id) => workers.filter((w) => w.id === id));

/**
 * The report moment after "Next hour": one paper report per team that came
 * back or job that left with no team, laid over the map one at a time. A
 * tap anywhere on the map (or Next) shows the next one; Skip drops them
 * all. The timer that moves them on lives in PlayScreen.
 */
export const ReportCards = ({ cards, index, workers, onNext, onSkip }: ReportCardsProps) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const card = cards[index];
  const jobId = card?.job.id ?? null;

  // Sit the card away from its slip, so the stamped slip stays in sight.
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || jobId === null) return;
    const slip = layer.parentElement?.querySelector(`.slip[data-job-id="${jobId}"]`);
    let place = 'high';
    if (slip) {
      const box = layer.getBoundingClientRect();
      const s = slip.getBoundingClientRect();
      if (s.top + s.height / 2 - box.top < box.height / 2) place = 'low';
    }
    layer.dataset.place = place;
  }, [jobId]);

  if (!card) return null;
  const { job, result, backAt } = card;
  const tone = toneFor(result.rating);
  const team = teamOf(workers, result.workerIds);
  const last = index >= cards.length - 1;
  const who = team.length > 0 ? teamLabel(team.map((w) => w.name)) : null;

  return (
    <div
      ref={layerRef}
      className="report-layer"
      data-place="high"
      onClick={onNext}
    >
      <section
        key={job.id}
        className={`report-card paper anim-drop ${team.length === 0 ? 'anim-shake-card' : ''}`}
        aria-label={`Report ${index + 1} of ${cards.length}`}
        data-tone={tone}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="label m-0 text-ink-soft">Report · {hourLabel(backAt)}</p>
          <p className="label m-0 text-ink-soft">
            {index + 1} of {cards.length}
          </p>
        </div>
        <div className="mt-[6px] flex items-center justify-between gap-2">
          <RatingStamp rating={result.rating} variant="card" />
          <p className={`report-money m-0 rate-${result.rating}`}>
            <span className="sr-only">Earned </span>
            {plusMoney(result.earned)}
          </p>
        </div>
        <h3 className="m-0 mt-[6px] font-sign text-[17px] leading-[21px] font-bold">{job.title}</h3>
        <p className="m-0 mt-[3px] text-[14px] leading-[19px]">{result.line}</p>
        <div className="mt-[6px] flex items-center gap-2">
          {team.length > 0 && (
            <span className="flex shrink-0 -space-x-[5px]" aria-hidden="true">
              {team.map((w) => (
                <span key={w.id} className="mini-portrait">
                  <WorkerPortrait workerId={w.id} size={20} />
                </span>
              ))}
            </span>
          )}
          <p className="label m-0 min-w-0 text-ink-soft">
            {who !== null ? `${who} · back at ${hourLabel(backAt)}` : `Left at ${hourLabel(backAt)} with no team`}
          </p>
        </div>
        <div className="mt-[8px] flex gap-2">
          <button
            type="button"
            className="btn-quiet flex-1"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
          >
            {last ? 'Done' : 'Next report'}
          </button>
          {!last && (
            <button
              type="button"
              className="btn-quiet report-skip"
              onClick={(e) => {
                e.stopPropagation();
                onSkip();
              }}
            >
              Skip
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
