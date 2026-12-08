import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GAME_NAME } from '../../shared/config';
import type { Rating, ShiftWorker } from '../../shared/types';
import { type EmailFrame, type EmailWording, type StampFace, type StampSchedule, emailFrame } from '../lib/email';
import { GHOSTED_LABEL, RATING_LABEL, hourLabel } from '../lib/format';
import { nearWords, rollHires, rollLine, rollRule } from '../lib/roll';
import { WorkerPortrait } from './WorkerPortrait';

type EmailHeadProps = {
  /** "Hearth & Hustle Hiring Team". */
  from: string;
  subject: string;
  /** The hour the email came in. */
  at: number;
  /** "1 of 3". */
  count: string;
  /** The applicants the email is about (nobody on a post that closed empty). */
  who: ShiftWorker[];
};

/** The top of the email: who it is from, when, and what about. */
export const EmailHead = ({ from, subject, at, count, who }: EmailHeadProps) => (
  <header className="mail-head">
    <div className="mail-from">
      <span className="mail-avatar" aria-hidden="true">
        {from.trim().charAt(0).toUpperCase()}
      </span>
      <p className="m-0 min-w-0 flex-1">
        <span className="sr-only">From </span>
        <strong className="mail-sender">{from}</strong>
        <span className="mail-to">to {GAME_NAME}</span>
      </p>
      <p className="mail-when label m-0">
        <span>Inbox · {hourLabel(at)}</span>
        <span>{count}</span>
      </p>
    </div>
    <div className="mail-subject">
      {who.length > 0 && (
        <span className="flex shrink-0 -space-x-[5px]" aria-hidden="true">
          {who.map((w) => (
            <span key={w.id} className="mini-portrait">
              <WorkerPortrait name={w.name} age={w.age} look={w.look} size={24} />
            </span>
          ))}
        </span>
      )}
      <h3 className="m-0 min-w-0 flex-1">
        <span className="sr-only">Subject: </span>
        {subject}
      </h3>
    </div>
  </header>
);

const FACE_LABEL: Record<StampFace, string> = { hired: RATING_LABEL.ok, rejected: RATING_LABEL.rejected };

/** The face of the stamp once it is down. */
const faceOf = (rating: Rating): StampFace | 'missed' =>
  rating === 'missed' ? 'missed' : rating === 'rejected' ? 'rejected' : 'hired';

type MailStampProps = { rating: Rating; ghosted?: boolean };

/** The rubber stamp, down on the email: the engine's result (GHOSTED when no email came). */
export const MailStamp = ({ rating, ghosted = false }: MailStampProps) => (
  <span className="mail-stamp mail-stamp-down" data-face={ghosted ? 'ghosted' : faceOf(rating)}>
    {ghosted ? GHOSTED_LABEL : RATING_LABEL[rating]}
  </span>
);

type EmailRevealProps = {
  wording: EmailWording;
  /** How the stamp hovers before it comes down: from the fit %, never the roll. */
  schedule: StampSchedule;
  /** The engine's result: what the stamp says once it is down. */
  rating: Rating;
  /** True once the stamp is down (at once with reduced motion). */
  settled: boolean;
  /** Called when the stamp comes down by itself. */
  onSettled: () => void;
  /** Shown beside the stamp once it is down: the fee. */
  money: ReactNode;
};

/**
 * The body of the email and its stamp. The body types itself out and stops
 * on the cliffhanger; a rubber stamp then hovers over it, flipping between
 * HIRED and REJECTED as the schedule says (mostly on the likely side), and
 * comes down on the result the engine already decided. When `settled` is
 * true from the start (reduced motion, or a tap) the finished email shows at
 * once with the stamp down.
 */
export const EmailReveal = ({ wording, schedule, rating, settled, onSettled, money }: EmailRevealProps) => {
  const [frame, setFrame] = useState<EmailFrame>(() => emailFrame(wording, schedule, 0));
  const done = useRef(onSettled);

  useLayoutEffect(() => {
    done.current = onSettled;
  }, [onSettled]);

  useEffect(() => {
    if (settled) return;
    const start = performance.now();
    let id = 0;
    const step = (now: number) => {
      const next = emailFrame(wording, schedule, now - start);
      setFrame((prev) =>
        prev.typed === next.typed && prev.stamp === next.stamp && prev.done === next.done ? prev : next
      );
      if (next.done) done.current();
      else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [settled, wording, schedule]);

  const body = `${wording.opener} ${wording.cliffhanger}`;
  const typed = settled ? body.length : Math.min(frame.typed, body.length);
  const hover = settled ? null : frame.stamp;
  const beat = hover === null ? -1 : schedule.beats.indexOf(hover);

  return (
    <>
      <p className="sr-only">{body}</p>
      <p className="mail-body m-0" aria-hidden="true">
        <span>{body.slice(0, typed)}</span>
        {typed < body.length && <span className="mail-caret" />}
        <span className="mail-untyped">{body.slice(typed)}</span>
      </p>
      <div className="mail-verdict" data-tension={schedule.tension >= 0.6 ? 'high' : 'low'}>
        <span className="mail-stamp-slot">
          {settled && <MailStamp rating={rating} />}
          {hover !== null && (
            <span className="mail-stamp-float" aria-hidden="true">
              <span
                key={beat}
                className="mail-stamp mail-stamp-hover"
                data-face={hover.face}
                style={{ rotate: `${hover.tilt}deg` }}
              >
                {FACE_LABEL[hover.face]}
              </span>
            </span>
          )}
        </span>
        {settled && money}
      </div>
    </>
  );
};

type RollNoteProps = { fit: number; roll: number };

/** The one honest line about the roll, under the email: "Rolled 94. Under 43 hires." */
export const RollNote = ({ fit, roll }: RollNoteProps) => {
  const near = nearWords(fit, roll);
  return (
    <p className="label roll-caption m-0">
      <span>{rollLine(fit, roll)}</span>
      {near !== null && <strong>{near}</strong>}
    </p>
  );
};

/**
 * The roll after the fact, for the result screen: the fit % in figures, the
 * number rolled and whether that was a hire, in words.
 */
export const RollResult = ({ fit, roll }: RollNoteProps) => {
  const hit = rollHires(fit, roll);
  return (
    <p className="roll-result m-0" data-hit={hit}>
      <span className="roll-result-fit">
        {fit}% <span className="label">fit</span>
      </span>
      <span className="label roll-result-rule">
        Rolled {roll}. {rollRule(fit)}
      </span>
      <span className="label roll-result-word">{hit ? 'Hit' : 'Missed'}</span>
    </p>
  );
};
