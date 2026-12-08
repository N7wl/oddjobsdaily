import { useEffect, useRef } from 'react';
import type { ApplicantState, ShiftJob, ShiftWorker } from '../../shared/types';
import { useReducedMotion } from '../hooks/useMotion';
import { CvCard, SmallCard } from './ApplicantCard';

type CardDeskProps = {
  job: Pick<ShiftJob, 'team' | 'slots'>;
  /** Everyone in the lobby's seats, left to right (interviews included). */
  lobby: ShiftWorker[];
  states: Map<string, ApplicantState>;
  /** The applicants picked so far, in tap order. */
  draftWorkerIds: string[];
  onToggleWorker: (workerId: string) => void;
};

/** How far each card of the hand leans (degrees) and dips (px), per step from the middle. */
const FAN_TILT = 3.5;
const FAN_DIP = 1.3;

/**
 * The recruiter's desk under a job listing. The lobby is a hand of small
 * cards fanned along its bottom edge; a tap lifts a card out and lays it on
 * the desk as a large CV card, and a tap on either puts it back. One pick
 * shows one large card; two (a post with two openings) or the three of a
 * team post lie side by side, smaller. Someone at an interview stays in the
 * hand, greyed out, and cannot be picked.
 */
export const CardDesk = ({ job, lobby, states, draftWorkerIds, onToggleWorker }: CardDeskProps) => {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const lifted = draftWorkerIds.flatMap((id) => lobby.filter((w) => w.id === id));
  const places = job.team ? job.slots : Math.max(1, lifted.length);
  const size = places > 1 ? 'mini' : 'large';
  const count = lifted.length;
  // The team post shows the places still to fill once the first card is down.
  const empty = count === 0 ? [] : Array.from({ length: Math.max(0, places - count) }, (_, i) => count + i + 1);
  const middle = (lobby.length - 1) / 2;

  // A lifted card is the thing to look at: bring the desk into view. The
  // desk is the last thing in the sheet, so that is the end of its scroll.
  useEffect(() => {
    if (count === 0) return;
    const body = ref.current?.closest('.sheet-body');
    if (!body) return;
    const toEnd = () => body.scrollTo({ top: body.scrollHeight, behavior: reduced ? 'auto' : 'smooth' });
    toEnd();
    // Once more when the card has its final height (fitted text, late fonts).
    const again = window.setTimeout(toEnd, 180);
    return () => window.clearTimeout(again);
  }, [count, reduced]);

  return (
    <div ref={ref} className="desk" data-team={job.team}>
      {/* With a card lifted the Send row says what is still missing, and the desk needs the room. */}
      {count === 0 && (
        <p className="desk-title label m-0">
          {job.team ? 'Pick three from the lobby' : job.slots === 1 ? 'Pick one from the lobby' : 'Pick one or two from the lobby'}
          <span className="desk-hint">Tap a card to lift it out</span>
        </p>
      )}
      <div className="desk-top" data-size={size} data-empty={count === 0} aria-label="On the desk" role="group">
        {lifted.map((w) => {
          const s = states.get(w.id);
          if (s === undefined) return null;
          return <CvCard key={w.id} worker={w} state={s} size={size} onPutBack={() => onToggleWorker(w.id)} />;
        })}
        {empty.map((n) => (
          <p key={n} className="desk-slot m-0" data-size={size}>
            Card {n} of {places}
          </p>
        ))}
      </div>
      <div className="desk-hand" role="group" aria-label="Lobby">
        {lobby.map((w, i) => {
          const s = states.get(w.id);
          if (s === undefined) return null;
          const step = i - middle;
          return (
            <span
              key={w.id}
              className="desk-fan"
              style={{ rotate: `${step * FAN_TILT}deg`, translate: `0 ${step * step * FAN_DIP}px` }}
            >
              <SmallCard
                worker={w}
                state={s}
                use="pick"
                picked={draftWorkerIds.includes(w.id)}
                onTap={() => onToggleWorker(w.id)}
              />
            </span>
          );
        })}
      </div>
    </div>
  );
};
