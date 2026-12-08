import { type PointerEvent, useMemo, useRef, useState } from 'react';
import { effectiveSkills, teamLabel } from '../../shared/engine';
import type { Puzzle, ShiftWorker, Skill } from '../../shared/types';
import { useCountdown } from '../hooks/useCountdown';
import {
  type ReportCard,
  cardMoney,
  cardRoll,
  reportCardMs,
  toneFor,
} from '../lib/feedback';
import {
  EMAIL_NOBODY,
  emailSender,
  emailSubject,
  emailWording,
  stampSchedule,
} from '../lib/email';
import { chemistryText, traitEffect } from '../lib/format';
import { NeedBars } from './NeedBars';
import {
  EmailHead,
  EmailReveal,
  MailStamp,
  RollNote,
} from './ReportEmail';
import { WorkerPortrait } from './WorkerPortrait';

/** Under the email about a post that closed empty. */
const NOBODY_NOTE = 'Nobody was sent. No fee.';

/** What the people on a card really had (trait and status included), or null if it cannot be worked out. */
const reallyHad = (
  puzzle: Puzzle,
  workerIds: string[],
  jobId: string
): Record<Skill, number> | null => {
  try {
    return effectiveSkills(puzzle, workerIds, jobId);
  } catch {
    return null;
  }
};

type ReportCardsProps = {
  /** For the exact needs against what the applicant really had. */
  puzzle: Puzzle;
  /** This hour's reports, in the order they are shown. */
  cards: ReportCard[];
  index: number;
  /**
   * How many report cards came up earlier in the shift: the email's wording
   * steps on from there, so it does not repeat from card to card.
   */
  shownBefore: number;
  /** Every applicant of the day. */
  applicants: ShiftWorker[];
  /** Move on by themselves after a while (off with reduced motion). */
  timed: boolean;
  /**
   * The card on show has its stamp down (at once with reduced motion, and on
   * a post nobody was sent to). Until then the card keeps the result to
   * itself.
   */
  settled: boolean;
  /** The stamp came down, or a tap skipped the wait. */
  onSettled: () => void;
  onNext: () => void;
  onSkip: () => void;
};

const people = (
  applicants: ShiftWorker[],
  ids: readonly string[]
): ShiftWorker[] => ids.flatMap((id) => applicants.filter((w) => w.id === id));

/** A press held this long is for reading: letting go does not move on. */
const HOLD_MS = 350;

/**
 * The report moment after "Next hour": one report per applicant heard
 * back from (one for the whole team post) and per post that closed with
 * nobody sent, laid over the board one at a time.
 *
 * A card is an email from the client. One about a send opens on what the
 * post really needed against what the applicant really had and the fit %
 * that follows from it. The body types itself out and stops on a
 * cliffhanger; a rubber stamp hovers, flipping between HIRED and REJECTED
 * (mostly on the side the fit % makes likely), and comes down on the result
 * the engine rolled. Only then do the money, the outcome line and the roll
 * appear. A tap before that shows the finished email at once.
 *
 * After that a tap anywhere on the board (or Next) shows the next card; Skip
 * drops them all. When timed, each card moves on by itself once its result
 * has been up long enough to read, and a line along its top edge counts that
 * down; a finger or the pointer held on the card stops the count.
 */
export const ReportCards = (props: ReportCardsProps) => {
  const card = props.cards[props.index];
  if (!card) return null;
  // A fresh layer per card, so its countdown and hold start over.
  return <ReportLayer key={`${card.at}-${card.key}`} {...props} card={card} />;
};

const ReportLayer = ({
  card,
  cards,
  index,
  shownBefore,
  puzzle,
  applicants,
  timed,
  settled,
  onSettled,
  onNext,
  onSkip,
}: ReportCardsProps & { card: ReportCard }) => {
  const { job, result, at } = card;
  const ms = reportCardMs(job.title, card.line);
  const [held, setHeld] = useState(false);
  // On a short screen the had/needed bars fold away behind a toggle.
  const [showNumbers, setShowNumbers] = useState(false);
  const heldSince = useRef<number | null>(null);
  const swallowClick = useRef(false);

  useCountdown(ms, timed && settled && !held, onNext);

  const hold = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    heldSince.current = performance.now();
    swallowClick.current = false;
    setHeld(true);
    // Keep the press on the card even if it drifts off, so letting go is
    // always seen. Not on a button: its own click must still land.
    const onButton =
      e.target instanceof Element && e.target.closest('button') !== null;
    if (onButton) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; letting go will still be seen.
    }
  };
  const letGo = (cancelled: boolean) => {
    if (heldSince.current === null) return;
    // After a long hold the click that follows is not a tap to move on.
    swallowClick.current =
      !cancelled && performance.now() - heldSince.current >= HOLD_MS;
    heldSince.current = null;
    setHeld(false);
    if (swallowClick.current) {
      window.setTimeout(() => {
        swallowClick.current = false;
      }, 0);
    }
  };

  const tone = settled ? (card.ghosted ? 'ghost' : toneFor(card.rating)) : undefined;
  const rolled = cardRoll(card);
  const who = people(applicants, card.workerIds);
  const revealed = people(applicants, card.revealedIds);
  const had = who.length > 0 ? reallyHad(puzzle, card.workerIds, job.id) : null;
  const walkIns = people(applicants, card.walkInIds);
  const last = index >= cards.length - 1;
  const pay = cardMoney(card.shown, card.fee, card.rating);
  const emptySlots =
    card.lastOfPost && card.kind !== 'missed' ? result.missedSlots : 0;
  const chemistry = card.lastOfPost ? result.chemistry : [];
  const nameOf = (id: string): string | undefined =>
    applicants.find((w) => w.id === id)?.name;
  const names = who.length > 0 ? teamLabel(who.map((w) => w.name)) : null;
  const order = shownBefore + index;
  const wording = useMemo(
    () => emailWording(puzzle.day, order, names ?? '', job.client),
    [puzzle.day, order, names, job.client]
  );
  const fit = rolled?.fit ?? 0;
  const schedule = useMemo(
    () => stampSchedule(fit, `${at}:${card.key}`),
    [fit, at, card.key]
  );
  const money = (
    <p className={`report-money m-0 ${card.ghosted ? 'rate-ghosted' : `rate-${card.rating}`}`}>
      <span className="sr-only">Earned </span>
      {pay.earned}
      {pay.of !== null && <span className="report-of"> {pay.of}</span>}
    </p>
  );

  return (
    <div
      className="report-layer"
      onClick={() => {
        if (swallowClick.current) {
          swallowClick.current = false;
          return;
        }
        if (settled) onNext();
        else onSettled();
      }}
    >
      <section
        className={`report-card panel anim-drop ${card.kind === 'missed' ? 'anim-shake-card' : ''}`}
        data-pending={settled ? undefined : 'true'}
        aria-label={`Report ${index + 1} of ${cards.length}`}
        data-tone={tone}
        data-held={held ? 'true' : undefined}
        onPointerDown={hold}
        onPointerUp={() => letGo(false)}
        onPointerCancel={() => letGo(true)}
        onPointerLeave={() => letGo(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {timed && settled && (
          <span
            className="report-countdown"
            style={{ animationDuration: `${ms}ms` }}
            aria-hidden="true"
          />
        )}
        <div className="report-body">
          <EmailHead
            from={emailSender(job.client, job.id)}
            subject={emailSubject(job.title, names)}
            at={at}
            count={`${index + 1} of ${cards.length}`}
            who={who}
          />
          <div className="mail-main">
            {card.ghosted ? (
              <>
                <div className="mail-empty">
                  <p className="label m-0">Inbox · no new messages</p>
                  <p className="mail-body m-0">{card.line}</p>
                </div>
                <div className="mail-verdict">
                  <span className="mail-stamp-slot">
                    <MailStamp rating={card.rating} ghosted />
                  </span>
                  {money}
                </div>
              </>
            ) : card.kind === 'missed' || rolled === null ? (
              <>
                <p className="mail-body m-0">{EMAIL_NOBODY}</p>
                <div className="mail-verdict">
                  <span className="mail-stamp-slot">
                    <MailStamp rating={card.rating} />
                  </span>
                  {money}
                </div>
              </>
            ) : (
              <EmailReveal
                wording={wording}
                schedule={schedule}
                rating={card.rating}
                settled={settled}
                onSettled={onSettled}
                money={money}
              />
            )}
            {settled && !card.ghosted && (
              <p className="mail-rest m-0">{card.line}</p>
            )}
          </div>
          <div className="report-numbers">
            {had !== null && rolled !== null && names !== null ? (
              <>
                <div className="numbers-top">
                  <p
                    className="roll-fit m-0"
                    aria-label={`Fit ${rolled.fit}%: the chance of a hire`}
                  >
                    <span className="roll-fit-label">Fit</span>
                    <span className="roll-fit-num">{rolled.fit}%</span>
                    <span className="roll-fit-label">to hire</span>
                  </p>
                  {settled ? (
                    <RollNote fit={rolled.fit} roll={rolled.roll} />
                  ) : (
                    <p className="label roll-caption roll-waiting m-0">
                      <span>Rolling…</span>
                    </p>
                  )}
                </div>
                <div
                  className="report-needs"
                  data-open={showNumbers ? 'true' : undefined}
                >
                  <p className="label numbers-label m-0">Had / needed</p>
                  <NeedBars needs={job.needs} have={had} who={names} />
                </div>
                <button
                  type="button"
                  className="numbers-toggle"
                  aria-expanded={showNumbers}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowNumbers((v) => !v);
                  }}
                >
                  {showNumbers ? 'Hide the numbers' : 'See the numbers'}
                </button>
              </>
            ) : (
              <p className="label roll-caption m-0">
                <span>{NOBODY_NOTE}</span>
              </p>
            )}
          </div>
          {settled &&
            revealed.map((w) => (
              <p key={w.id} className="report-quiet m-0">
                {revealed.length > 1
                  ? `${w.name}, trait revealed: `
                  : 'Trait revealed: '}
                <strong>{w.quirk.text}</strong> (
                {traitEffect(w.quirk.tag, w.quirk.mod)})
              </p>
            ))}
          {settled &&
            chemistry.map((hit) => (
              <p
                key={hit.ruleId + hit.workerIds.join('+')}
                className="report-quiet m-0"
              >
                {chemistryText(hit, nameOf)}
              </p>
            ))}
          {settled && card.ghosted && (
            <p className="report-quiet m-0">
              Nobody said why, so the trait stays hidden.
            </p>
          )}
          {settled && emptySlots > 0 && (
            <p className="report-quiet m-0">
              {emptySlots === 1
                ? '1 opening was'
                : `${emptySlots} openings were`}{' '}
              left empty.
            </p>
          )}
          {settled && walkIns.length > 0 && (
            <p className="report-quiet report-quiet-row m-0">
              <span className="flex shrink-0 -space-x-[5px]" aria-hidden="true">
                {walkIns.map((w) => (
                  <span key={w.id} className="mini-portrait">
                    <WorkerPortrait name={w.name} age={w.age} look={w.look} size={18} />
                  </span>
                ))}
              </span>
              <span>
                {walkIns.length === 1 ? 'Walk-in: ' : 'Walk-ins: '}
                <strong>{teamLabel(walkIns.map((w) => w.name))}</strong>
                {walkIns.length === 1 ? ' takes a seat.' : ' take a seat.'}
              </span>
            </p>
          )}
        </div>
        <div className="report-actions">
          <button
            type="button"
            className="btn-quiet flex-1"
            onClick={(e) => {
              e.stopPropagation();
              if (settled) onNext();
              else onSettled();
            }}
          >
            {!settled ? 'Show result' : last ? 'Done' : 'Next report'}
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
