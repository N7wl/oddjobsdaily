export type CoachPlacement = 'board' | 'above-picks' | 'above-send' | 'above-next';

type CoachMarkProps = {
  /** 0: read a post, 1: check the CV lines, 2: send and press Next hour, 3: rejections. */
  step: number;
  placement: CoachPlacement;
  onDismiss: () => void;
};

export const COACH_STEPS = 4;

const TIPS = [
  'Tap a post. Read what it needs and its tags',
  'Check each CV line. It can hint at a hidden trait',
  'Send people, then press Next hour',
  'Rejected people come back and tell you why',
];

// board: at the foot of the board, pointing up at the posts. above-picks and
// above-send sit inside the post's sheet; above-next sits over the button.
const ARROW: Record<CoachPlacement, string> = {
  board: 'up',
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
