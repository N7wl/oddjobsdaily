import type { CoachStep } from '../lib/coach';

export type CoachPlacement = 'map' | 'above-picks' | 'above-send' | 'above-tray' | 'above-next';


type CoachMarkProps = {
  step: CoachStep;
  /** Position in the tips, from 0, and how many there are. */
  index: number;
  count: number;
  placement: CoachPlacement;
  onDismiss: () => void;
};

const TIPS: Record<CoachStep, string> = {
  slip: 'Tap a slip. Where it is pinned is a hint',
  pick: 'Pick who you think fits',
  send: 'Press Send',
  wildcard: 'The wildcard has one move per shift',
  next: 'Press Next hour. Teams report back',
};

// map: at the foot of the map, pointing up at the slips. above-picks and
// above-send sit inside the ticket sheet; above-tray sits at the foot of
// the map, pointing down at the wildcard (last in the tray); above-next
// sits over the button.
const ARROW: Record<CoachPlacement, string> = {
  map: 'up',
  'above-picks': 'down',
  'above-send': 'down',
  'above-tray': 'down',
  'above-next': 'down',
};

export const CoachMark = ({ step, index, count, placement, onDismiss }: CoachMarkProps) => (
  <div
    role="status"
    className="coach anim-bob"
    data-place={placement}
    data-arrow={ARROW[placement]}
  >
    <span className="label shrink-0 opacity-90">
      {index + 1}/{count}
    </span>
    <span className="min-w-0 flex-1 font-bold">{TIPS[step]}</span>
    <button type="button" className="coach-ok on-dark" onClick={onDismiss}>
      Got it
    </button>
  </div>
);
