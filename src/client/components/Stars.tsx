type StarsProps = { count: number; size: number };

const STAR =
  'M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7-6.3-3.4-6.3 3.4 1.3-7L1.8 9.2l7.1-.9z';

const SLOTS = [0, 1, 2];

export const Stars = ({ count, size }: StarsProps) => (
  <span
    role="img"
    aria-label={`${count} of 3 stars`}
    className="inline-flex items-end gap-1"
  >
    {SLOTS.map((i) => {
      const filled = i < count;
      return (
        <svg
          key={i}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={filled ? 'anim-thunk' : undefined}
          style={{ animationDelay: `${i * 140}ms` }}
        >
          <path
            d={STAR}
            fill={filled ? 'var(--color-brass)' : 'var(--color-paper-dim)'}
            stroke="var(--color-ink)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    })}
  </span>
);
