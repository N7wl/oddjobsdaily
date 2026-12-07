type CoachMarkProps = {
  /** 0: tap a job, 1: tap a worker, 2: press Next hour. */
  step: number;
  onDismiss: () => void;
};

const TIPS = [
  'Tap a job ticket.',
  'Tap a worker to send them.',
  'Press Next hour.',
];

// Step 0 sits at the foot of the board pointing up at the tickets; step 1 in
// the same spot pointing down at the badges; step 2 just above the button.
const PLACEMENT = ['bottom-2', 'bottom-2', 'bottom-full mb-1'];

export const CoachMark = ({ step, onDismiss }: CoachMarkProps) => (
  <div
    role="status"
    className={`coach anim-bob ${PLACEMENT[step] ?? 'bottom-2'}`}
    data-arrow={step === 0 ? 'up' : 'down'}
  >
    <span className="label opacity-90">Tip {step + 1}/3</span>
    <span className="font-bold">{TIPS[step] ?? ''}</span>
    <button type="button" className="coach-ok on-dark" onClick={onDismiss}>
      Got it
    </button>
  </div>
);
