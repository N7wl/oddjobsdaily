import { type CSSProperties, useEffect, useState } from 'react';
import { type Career, RANKS, rankBefore } from '../../shared/career';
import { useCountUp } from '../hooks/useMotion';
import { bigMoney } from '../lib/format';

type CommissionProps = {
  career: Career;
  /** The shift's day: its fees count only when it is the career's last day counted. */
  day: string;
  /** Archive shift: shown, but nothing is added. */
  archive: boolean;
  /** Play the count-up, bar fill and promotion (fresh result, motion allowed). */
  animate: boolean;
  /** When the animation starts (after the score and stars). */
  delayMs: number;
  className: string;
  style: CSSProperties | undefined;
  /** Inside the result hero: no panel or heading; today's fees already show above it. */
  bare?: boolean;
};

const COUNT_MS = 900;

/**
 * The commission block: today's fees going into the lifetime total, the
 * rank title, a bar to the next rank and, when today's fees crossed a
 * threshold, the promotion (old title to new title).
 */
export const Commission = ({
  career,
  day,
  archive,
  animate,
  delayMs,
  className,
  style,
  bare = false,
}: CommissionProps) => {
  const counted = !archive && career.lastDay === day;
  const today = counted ? career.lastFees : 0;
  const before = career.fees - today;
  const fromRank = rankBefore(career, day);
  const promoted = counted && fromRank !== null && fromRank < career.rank;
  const oldTitle = fromRank !== null ? (RANKS[fromRank]?.title ?? '') : '';

  // Before the delay the block shows the old total and (same rank) the old
  // bar; then both move to today's. Without animation: today's at once.
  const [go, setGo] = useState(!animate);
  useEffect(() => {
    if (go) return;
    const id = window.setTimeout(() => setGo(true), delayMs);
    return () => window.clearTimeout(id);
  }, [go, delayMs]);
  const shown = useCountUp(
    go ? career.fees : before,
    COUNT_MS,
    animate,
    before
  );

  const here = RANKS[career.rank]?.minFees ?? 0;
  const span = career.nextAt !== null ? career.nextAt - here : 1;
  const startProgress = promoted
    ? 0
    : Math.max(0, Math.min(1, (before - here) / span));
  const progress = go ? career.progress : startProgress;
  const toNext = career.nextAt !== null ? career.nextAt - career.fees : 0;

  const Wrap = bare ? 'div' : 'section';
  return (
    <Wrap
      className={
        bare
          ? `hero-rank ${className}`
          : `panel commission px-4 py-3 ${className}`
      }
      style={style}
      aria-labelledby={bare ? undefined : 'commission-title'}
    >
      {!bare && (
        <h2 id="commission-title" className="label m-0 text-steel">
          Commission
        </h2>
      )}
      {promoted && (
        <div
          className="promo mt-2"
          data-animate={animate}
          style={
            animate ? { animationDelay: `${delayMs + COUNT_MS}ms` } : undefined
          }
          role="status"
        >
          <span className="promo-kicker">Promoted</span>
          <span className="promo-titles">
            <s className="promo-old">{oldTitle}</s>
            <span aria-hidden="true"> → </span>
            <span className="sr-only"> to </span>
            <strong>{career.title}</strong>
          </span>
        </div>
      )}
      {bare ? (
        <div className="mt-2 flex items-end justify-between gap-3">
          <p className="m-0 min-w-0">
            <span className="label block text-steel">
              {archive
                ? 'Your rank · archive shifts do not count'
                : 'Your rank'}
            </span>
            <span className="hero-rank-title">{career.title}</span>
          </p>
          <p className="m-0 shrink-0 text-right">
            <span className="font-display text-[16px] leading-[20px] font-bold tabular-nums">
              {bigMoney(shown)}
            </span>
            <span className="label block text-steel">lifetime</span>
          </p>
        </div>
      ) : (
        <div className="mt-2 flex items-end justify-between gap-2">
          <p className="m-0 text-[13px] leading-[18px]">
            {archive ? (
              <span className="text-steel">
                Archive shifts are off the books.
              </span>
            ) : (
              <>
                <strong className="text-great">+{bigMoney(today)}</strong> today
              </>
            )}
          </p>
          <p className="m-0 text-right">
            <span className="font-display text-[20px] leading-[24px] font-bold tabular-nums">
              {bigMoney(shown)}
            </span>
            <span className="label block text-steel">lifetime</span>
          </p>
        </div>
      )}
      {!bare && (
        <p className="m-0 mt-1 font-display text-[17px] leading-[21px] font-bold">
          {career.title}
        </p>
      )}
      <div
        className="rank-bar mt-[6px]"
        role="progressbar"
        aria-label={
          career.nextTitle !== null
            ? `Progress to ${career.nextTitle}`
            : 'Top rank'
        }
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(career.progress * 100)}
      >
        <span
          className="rank-bar-fill"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
      <p className="label m-0 mt-1 text-steel">
        {career.nextTitle !== null
          ? `${bigMoney(toNext)} to ${career.nextTitle}`
          : 'Top of the ladder. There is no one left to report to.'}
        {' · '}
        {career.hires} {career.hires === 1 ? 'hire' : 'hires'} in{' '}
        {career.shifts} {career.shifts === 1 ? 'shift' : 'shifts'}
      </p>
    </Wrap>
  );
};
