import { type PointerEvent, useRef, useState } from 'react';
import { effectiveSkills, teamLabel } from '../../shared/engine';
import type { Puzzle, ShiftWorker, Skill } from '../../shared/types';
import { useCountdown } from '../hooks/useCountdown';
import { type ReportCard, cardMoney, reportCardMs, toneFor } from '../lib/feedback';
import { RATING_NOTE, chemistryText, hourLabel, traitEffect } from '../lib/format';
import { NeedBars } from './NeedBars';
import { RatingStamp } from './RatingStamp';
import { WorkerPortrait } from './WorkerPortrait';

/** What the people on a card really had (trait and status included), or null if it cannot be worked out. */
const reallyHad = (puzzle: Puzzle, workerIds: string[], jobId: string): Record<Skill, number> | null => {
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
  /** Every applicant of the day. */
  applicants: ShiftWorker[];
  /** Move on by themselves after a while (off with reduced motion). */
  timed: boolean;
  onNext: () => void;
  onSkip: () => void;
};

const people = (applicants: ShiftWorker[], ids: readonly string[]): ShiftWorker[] =>
  ids.flatMap((id) => applicants.filter((w) => w.id === id));

/** A press held this long is for reading: letting go does not move on. */
const HOLD_MS = 350;

/**
 * The report moment after "Next hour": one report per applicant heard
 * back from (one for the whole team post) and per post that closed with
 * nobody sent, laid over the board one at a time. A tap anywhere on the
 * board (or Next) shows the next one; Skip drops them all. When timed, each
 * card moves on by itself once it has been up long enough to read, and a
 * line along its top edge counts that down; a finger or the pointer held on
 * the card stops the count.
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
  puzzle,
  applicants,
  timed,
  onNext,
  onSkip,
}: ReportCardsProps & { card: ReportCard }) => {
  const { job, result, at } = card;
  const ms = reportCardMs(job.title, card.line);
  const [held, setHeld] = useState(false);
  const heldSince = useRef<number | null>(null);
  const swallowClick = useRef(false);

  useCountdown(ms, timed && !held, onNext);

  const hold = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    heldSince.current = performance.now();
    swallowClick.current = false;
    setHeld(true);
    // Keep the press on the card even if it drifts off, so letting go is
    // always seen. Not on a button: its own click must still land.
    const onButton = e.target instanceof Element && e.target.closest('button') !== null;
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
    swallowClick.current = !cancelled && performance.now() - heldSince.current >= HOLD_MS;
    heldSince.current = null;
    setHeld(false);
    if (swallowClick.current) {
      window.setTimeout(() => {
        swallowClick.current = false;
      }, 0);
    }
  };

  const tone = toneFor(card.rating);
  const who = people(applicants, card.workerIds);
  const revealed = people(applicants, card.revealedIds);
  const had = who.length > 0 ? reallyHad(puzzle, card.workerIds, job.id) : null;
  const walkIns = people(applicants, card.walkInIds);
  const last = index >= cards.length - 1;
  const pay = cardMoney(card.shown, card.fee, card.rating);
  const emptySlots = card.lastOfPost && card.kind !== 'missed' ? result.missedSlots : 0;
  const chemistry = card.lastOfPost ? result.chemistry : [];
  const nameOf = (id: string): string | undefined => applicants.find((w) => w.id === id)?.name;

  return (
    <div
      className="report-layer"
      onClick={() => {
        if (swallowClick.current) {
          swallowClick.current = false;
          return;
        }
        onNext();
      }}
    >
      <section
        className={`report-card panel anim-drop ${card.kind === 'missed' ? 'anim-shake-card' : ''}`}
        aria-label={`Report ${index + 1} of ${cards.length}`}
        data-tone={tone}
        data-held={held ? 'true' : undefined}
        onPointerDown={hold}
        onPointerUp={() => letGo(false)}
        onPointerCancel={() => letGo(true)}
        onPointerLeave={() => letGo(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {timed && (
          <span className="report-countdown" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />
        )}
        <div className="report-body">
          <div className="flex items-center justify-between gap-2">
            <p className="label m-0 text-steel">Report · {hourLabel(at)}</p>
            <p className="label m-0 text-steel">
              {index + 1} of {cards.length}
            </p>
          </div>
          <div className="mt-[6px] flex items-center justify-between gap-2">
            <RatingStamp rating={card.rating} variant="card" />
            <p className={`report-money m-0 rate-${card.rating}`}>
              <span className="sr-only">Earned </span>
              {pay.earned}
              {pay.of !== null && <span className="report-of"> {pay.of}</span>}
            </p>
          </div>
          <p className="label m-0 mt-[5px] text-steel">{RATING_NOTE[card.rating]}</p>
          <div className="mt-[6px] flex items-center gap-2">
            {who.length > 0 && (
              <span className="flex shrink-0 -space-x-[5px]" aria-hidden="true">
                {who.map((w) => (
                  <span key={w.id} className="mini-portrait">
                    <WorkerPortrait name={w.name} age={w.age} size={26} />
                  </span>
                ))}
              </span>
            )}
            <h3 className="m-0 min-w-0 flex-1 font-display text-[16px] leading-[20px] font-bold">
              {who.length > 0 ? teamLabel(who.map((w) => w.name)) : 'Nobody sent'}
              <span className="report-post">
                {' '}
                · {job.tier === 'big' ? `Big Tech, ${job.client}: ` : ''}
                {job.title}
              </span>
            </h3>
          </div>
          <p className="m-0 mt-[5px] text-[14px] leading-[19px]">{card.line}</p>
          {had !== null && (
            <div className="report-needs mt-[6px]">
              <NeedBars needs={job.needs} have={had} who={teamLabel(who.map((w) => w.name))} />
            </div>
          )}
          {revealed.map((w) => (
            <p key={w.id} className="trait-line m-0 mt-[5px]">
              {revealed.length > 1 ? `${w.name}, trait revealed: ` : 'Trait revealed: '}
              <strong>{w.quirk.text}</strong> ({traitEffect(w.quirk.tag, w.quirk.mod)})
            </p>
          ))}
          {chemistry.map((hit) => (
            <p key={hit.ruleId + hit.workerIds.join('+')} className="chem-line m-0 mt-[5px]">
              {chemistryText(hit, nameOf)}
            </p>
          ))}
          {emptySlots > 0 && (
            <p className="m-0 mt-[5px] text-[13px] leading-[17px] text-steel">
              {emptySlots === 1 ? '1 opening was' : `${emptySlots} openings were`} left empty.
            </p>
          )}
          {walkIns.length > 0 && (
            <p className="walkin-note m-0 mt-[5px]">
              <span className="flex shrink-0 -space-x-[5px]" aria-hidden="true">
                {walkIns.map((w) => (
                  <span key={w.id} className="mini-portrait">
                    <WorkerPortrait name={w.name} age={w.age} size={20} />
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
