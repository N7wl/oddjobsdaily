// The marks around an applicant's card (see ApplicantCard.tsx for the card).

/** The small yellow star that marks a regular. */
export const RegularMark = () => (
  <svg className="regular-mark" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7-6.3-3.4-6.3 3.4 1.3-7L1.8 9.2l7.1-.9z"
      fill="var(--color-lanyard)"
      stroke="var(--color-ink)"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

/** A seat nobody is in: its applicant was hired and no walk-in came. */
export const EmptySeat = () => (
  <div className="badge badge-empty" role="img" aria-label="Empty seat">
    <span aria-hidden="true">empty seat</span>
  </div>
);
