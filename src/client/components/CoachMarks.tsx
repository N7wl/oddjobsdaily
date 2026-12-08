export type CoachPlacement = 'board' | 'above-picks' | 'above-send' | 'above-next';

type CoachMarkProps = {
  /** 0: read the post, 1: decode what they want and match the CVs, 2: send and press Next hour, 3: the report shows the real numbers (or nothing at all on a ghosting), and fees build the career rank. */
  step: number;
  placement: CoachPlacement;
  onDismiss: () => void;
};

export const COACH_STEPS = 4;

const TIPS = [
  'Posts pop up as the clock runs. Tap one: the clues are in "What they want"',
  '"Rockstar who ships" = heavy Code. Match the skills, then check the CV',
  'Send your best match before it closes. The hour moves on by itself',
  'Replies show your fit %; big misses get ghosted. Fees earn you promotions',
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
