type StarsProps = {
  count: number;
  size: number;
  /**
   * When set, the filled stars stamp in one by one from this many ms on
   * (the result screen's intro). When null they thunk in straight away.
   */
  startMs: number | null;
};

const STAR =
  'M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7-6.3-3.4-6.3 3.4 1.3-7L1.8 9.2l7.1-.9z';

const SLOTS = [0, 1, 2];

/** Gap between one star stamping and the next, in ms. */
export const STAR_GAP_MS = 160;

const Star = ({ size, filled }: { size: number; filled: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="block">
    <path
      d={STAR}
      fill={filled ? 'var(--color-lanyard)' : 'var(--color-card-dim)'}
      stroke="var(--color-ink)"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

export const Stars = ({ count, size, startMs }: StarsProps) => (
  <span
    role="img"
    aria-label={`${count} of 3 stars`}
    className="inline-flex items-end gap-1"
  >
    {SLOTS.map((i) => (
      <span key={i} className="relative block" style={{ width: size, height: size }}>
        {/* the empty slot stays underneath, so a star stamps into it */}
        <Star size={size} filled={false} />
        {i < count && (
          <span
            className={`absolute inset-0 ${startMs === null ? 'anim-thunk' : 'anim-stamp'}`}
            style={{ animationDelay: `${(startMs ?? 0) + i * (startMs === null ? 140 : STAR_GAP_MS)}ms` }}
          >
            <Star size={size} filled />
          </span>
        )}
      </span>
    ))}
  </span>
);
