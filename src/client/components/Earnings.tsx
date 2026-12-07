import { type RefObject, useLayoutEffect, useRef } from 'react';
import { type Pace, type Tone, paceFraction, paceLabel, paceValueText, plusMoney } from '../lib/feedback';
import { money } from '../lib/format';

type EarnedCounterProps = {
  /** The number on show (counting up). */
  shown: number;
  /** Where the count is heading; this is what a screen reader hears. */
  target: number;
  /** The result being reported, which tints the flash, or null. */
  flash: Tone | null;
  /** Changes for every report, so the flash replays. */
  flashKey: string;
  counterRef: RefObject<HTMLSpanElement | null>;
};

/** The EARNED total in the header. It counts up and flashes per report. */
export const EarnedCounter = ({ shown, target, flash, flashKey, counterRef }: EarnedCounterProps) => (
  <p className="m-0 ml-auto shrink-0 text-right">
    <span className="sr-only" aria-live="polite">
      {money(target)} earned
    </span>
    <span
      key={flashKey}
      ref={counterRef}
      className={`earned-count block text-[17px] leading-[20px] font-bold ${flash !== null ? 'anim-flash' : ''}`}
      data-flash={flash ?? undefined}
      aria-hidden="true"
    >
      {money(shown)}
    </span>
    <span className="label block" aria-hidden="true">
      earned
    </span>
  </p>
);

/**
 * Money earned against the full pay of every job that is over (team back
 * or left with no team). Open jobs and teams still out add nothing.
 */
export const PaceMeter = ({ pace }: { pace: Pace }) => {
  const label = paceLabel(pace);
  return (
    <div className="pace-strip">
      <div
        className="pace-track"
        role="meter"
        aria-label="Pay earned on jobs that are over"
        aria-valuemin={0}
        aria-valuemax={Math.max(1, pace.possible)}
        aria-valuenow={pace.earned}
        aria-valuetext={paceValueText(pace)}
      >
        <span className="pace-fill" style={{ width: `${paceFraction(pace) * 100}%` }} />
      </div>
      <span className="pace-label" aria-hidden="true">
        {label}
      </span>
    </div>
  );
};

type EarnChipProps = {
  jobId: string;
  amount: number;
  tone: Tone;
  counterRef: RefObject<HTMLSpanElement | null>;
};

/**
 * "+$30" rising from the stamped slip to the EARNED counter. A job that
 * left with no team has no slip, so its chip rises from the report card's
 * money. Rendered only when motion is allowed; invisible when it is not
 * animating.
 */
export const EarnChip = ({ jobId, amount, tone, counterRef }: EarnChipProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.offsetParent;
    const counter = counterRef.current;
    if (!el || !(host instanceof HTMLElement) || !counter) return;
    const from =
      host.querySelector(`.slip[data-job-id="${jobId}"]`) ?? host.querySelector('.report-money');
    if (!from) return;
    const h = host.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = counter.getBoundingClientRect();
    const x0 = a.left + a.width / 2 - h.left;
    const y0 = a.top + a.height / 2 - h.top;
    el.style.left = `${x0}px`;
    el.style.top = `${y0}px`;
    el.style.setProperty('--dx', `${b.left + b.width / 2 - h.left - x0}px`);
    el.style.setProperty('--dy', `${b.top + b.height / 2 - h.top - y0}px`);
    el.classList.add('anim-rise');
  }, [jobId, counterRef]);
  return (
    <span ref={ref} className="earn-chip" data-tone={tone} aria-hidden="true">
      {plusMoney(amount)}
    </span>
  );
};
