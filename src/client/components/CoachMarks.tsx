export type CoachPlacement = 'map' | 'above-picks' | 'above-send' | 'above-next';

type CoachMarkProps = {
  /** 0: tap a slip, 1: pick workers, 2: press Send, 3: press Next hour. */
  step: number;
  placement: CoachPlacement;
  onDismiss: () => void;
};

export const COACH_STEPS = 4;

const TIPS = [
  'Tap a slip to read the job. Where it is pinned hints at what it needs',
  'Pick who you think fits',
  'Press Send',
  'Press Next hour. Teams report back when done',
];

// map: at the foot of the map, pointing up at the slips. above-picks and
// above-send sit inside the ticket sheet; above-next sits over the button.
const ARROW: Record<CoachPlacement, string> = {
  map: 'up',
  'above-picks': 'down',
  'above-send': 'down',
  'above-next': 'down',
};

export const CoachMark = ({ step, placement, onDismiss }: CoachMarkProps) => (
  <div
    role="status"
    className="coach anim-bob"
    data-place={placement}
    data-arrow={ARROW[placement]}
  >
    <span className="label shrink-0 opacity-90">
      {step + 1}/{COACH_STEPS}
    </span>
    <span className="min-w-0 flex-1 font-bold">{TIPS[step] ?? ''}</span>
    <button type="button" className="coach-ok on-dark" onClick={onDismiss}>
      Got it
    </button>
  </div>
);
