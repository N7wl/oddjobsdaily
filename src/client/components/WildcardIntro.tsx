import { useEffect, useRef, useState } from 'react';
import { MOVES, WILDCARDS } from '../../shared/content';
import type { ShiftWorker, WorkerDef } from '../../shared/types';
import { WILDCARD_RIBBON } from '../lib/wildcard';
import { WorkerPortrait } from './WorkerPortrait';

type WildcardIntroProps = {
  /** Today's wildcard (the puzzle's worker with a move). */
  wildcard: ShiftWorker;
  /** Skip the spin and show the card at once (reduced motion). */
  reduced: boolean;
  onStart: () => void;
  /** Dev preview only: hold the spin on a card that is not today's. */
  frozenSpin?: boolean;
};

/**
 * Gaps between the spin's flips, in ms: quick at first, then slowing down,
 * about 1.8 s in all, plus a short beat on the last card before its move
 * shows. The last flip always lands on today's wildcard.
 */
const FLIP_GAPS = [70, 70, 75, 80, 90, 100, 115, 135, 160, 195, 240, 300];
const SETTLE_MS = 250;

/**
 * The cards the spin runs through: every wildcard, today's included, so it
 * also works on a puzzle whose wildcard is not in the current content.
 */
const deckFor = (wildcard: ShiftWorker): WorkerDef[] =>
  WILDCARDS.some((w) => w.id === wildcard.id) ? WILDCARDS : [...WILDCARDS, wildcard];

/**
 * Start of shift: a short spin through the wildcard cards that lands on
 * today's, then that card with its move in one plain sentence and one
 * button to start. A tap skips the spin. With reduced motion the card shows
 * at once.
 */
export const WildcardIntro = ({ wildcard, reduced, onStart, frozenSpin = false }: WildcardIntroProps) => {
  const deck = deckFor(wildcard);
  const target = Math.max(0, deck.findIndex((w) => w.id === wildcard.id));
  // Start so that the last of the flips lands on today's card.
  const start = (((target - FLIP_GAPS.length) % deck.length) + deck.length) % deck.length;
  const [flip, setFlip] = useState(() => (frozenSpin ? 4 : reduced ? FLIP_GAPS.length : 0));
  const [landed, setLanded] = useState(reduced && !frozenSpin);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (landed || frozenSpin) return;
    if (flip >= FLIP_GAPS.length) {
      const id = window.setTimeout(() => setLanded(true), SETTLE_MS);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => setFlip((f) => f + 1), FLIP_GAPS[flip] ?? 100);
    return () => window.clearTimeout(id);
  }, [flip, landed, frozenSpin]);

  useEffect(() => {
    if (landed) buttonRef.current?.focus();
  }, [landed]);

  const skip = () => {
    if (landed || frozenSpin) return;
    setFlip(FLIP_GAPS.length);
    setLanded(true);
  };

  const shown = landed ? wildcard : (deck[(start + flip) % deck.length] ?? wildcard);
  const move = wildcard.move === undefined ? null : MOVES[wildcard.move];

  return (
    <div
      className="wild-intro"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wild-intro-title"
      data-landed={landed}
      onClick={skip}
      onKeyDown={(e) => {
        if (!landed && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
          e.preventDefault();
          skip();
        }
      }}
    >
      <section className="wild-intro-panel paper">
        <h2 id="wild-intro-title" className="m-0 text-center font-sign text-[20px] leading-[24px] font-bold">
          Today&apos;s wildcard
        </h2>
        <div
          key={landed ? 'landed' : `${shown.id}-${flip}`}
          className={`wild-card ${landed ? 'anim-thunk' : 'anim-flip'}`}
          data-spinning={!landed}
          aria-hidden={!landed}
        >
          <span className="wild-ribbon wild-card-ribbon">{WILDCARD_RIBBON}</span>
          <span className="id-photo">
            <WorkerPortrait workerId={shown.id} size={72} />
          </span>
          <span className="wild-card-name font-sign">{shown.name}</span>
          <span className="wild-card-role">{shown.role}</span>
        </div>
        <p className="sr-only" aria-live="polite">
          {landed ? `Today's wildcard is ${wildcard.name}.` : ''}
        </p>
        {landed ? (
          <div className="wild-intro-move">
            {move !== null && (
              <>
                <p className="label m-0 text-ink-soft">Move · {move.name}</p>
                <p className="m-0 mt-1 text-[14px] leading-[20px]">{move.does}</p>
              </>
            )}
            <button
              ref={buttonRef}
              type="button"
              className="btn-primary mt-3 w-full"
              onClick={(e) => {
                e.stopPropagation();
                onStart();
              }}
            >
              Start the shift
            </button>
          </div>
        ) : (
          <p className="label m-0 mt-3 text-center text-ink-soft">Tap to skip</p>
        )}
      </section>
    </div>
  );
};
