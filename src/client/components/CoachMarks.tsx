type CoachMarkProps = {
  /** 0: tap a job, 1: tap workers, 2: press Send, 3: press Next hour. */
  step: number;
  onDismiss: () => void;
};

export const COACH_STEPS = 4;

const TIPS = [
  'Tap a job',
  'Tap workers to build a team',
  'Press Send',
  'Press Next hour',
];

// Steps 0-2 sit at the foot of the board: 0 points up at the tickets, 1 down
// at the badges, 2 down and right at the Send button. Step 3 sits just above
// the Next hour button.
const PLACEMENT = ['bottom-2', 'bottom-2', 'bottom-2', 'bottom-full mb-1'];
const ARROW = ['up', 'down', 'down', 'down'];

export const CoachMark = ({ step, onDismiss }: CoachMarkProps) => (
  <div
    role="status"
    className={`coach anim-bob ${PLACEMENT[step] ?? 'bottom-2'}`}
    data-arrow={ARROW[step] ?? 'down'}
    data-arrow-x={step === 2 ? 'right' : 'center'}
  >
    <span className="label opacity-90">
      Tip {step + 1}/{COACH_STEPS}
    </span>
    <span className="font-bold">{TIPS[step] ?? ''}</span>
    <button type="button" className="coach-ok on-dark" onClick={onDismiss}>
      Got it
    </button>
  </div>
);
