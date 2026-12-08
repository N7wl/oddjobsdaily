import { clockLabel } from '../lib/format';

type ClockFaceProps = {
  /** Hour index: 0 = 9am. */
  hour: number;
  size: number;
  /** Loading state: the hand sweeps round instead of pointing at the hour. */
  sweeping: boolean;
};

const TICKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export const ClockFace = ({ hour, size, sweeping }: ClockFaceProps) => {
  const angle = ((9 + hour) % 12) * 30;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="22.5" fill="var(--color-tower)" />
      <circle
        cx="24"
        cy="24"
        r="19.5"
        fill="var(--color-tower)"
        stroke="var(--color-lanyard)"
        strokeWidth="1.5"
      />
      {TICKS.map((t) => (
        <line
          key={t}
          x1="24"
          y1="6.5"
          x2="24"
          y2={t % 3 === 0 ? 10.5 : 8.6}
          stroke="var(--color-card)"
          strokeWidth={t % 3 === 0 ? 1.8 : 1}
          transform={`rotate(${t * 30} 24 24)`}
        />
      ))}
      {/* minute hand rests at 12: every turn is on the hour */}
      <line
        x1="24"
        y1="24"
        x2="24"
        y2="9.5"
        stroke="var(--color-card)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <g
        key={sweeping ? 'sweep' : hour}
        className={`clock-hand ${sweeping ? 'anim-sweep' : 'anim-tick'}`}
      >
        <line
          x1="24"
          y1="24"
          x2="24"
          y2="13.5"
          stroke="var(--color-lanyard)"
          strokeWidth="3"
          strokeLinecap="round"
          transform={`rotate(${sweeping ? 0 : angle} 24 24)`}
        />
      </g>
      <circle cx="24" cy="24" r="2.2" fill="var(--color-card)" />
    </svg>
  );
};

const FLOORS = [0, 1, 2, 3, 4, 5, 6, 7];

/**
 * The slim header's lift display: the digital time, one lamp per hour of
 * the shift, and which hour it is, like a floor indicator. With `share`
 * (the live clock) the time ticks through the hour.
 */
export const PunchClock = ({ hour, share = 0 }: { hour: number; share?: number }) => (
  <div className="lift">
    <p className="clock-card m-0 px-[7px] font-display text-[15px] leading-[20px] font-bold whitespace-nowrap">
      <span aria-hidden="true">{clockLabel(hour, Math.min(59, Math.floor(share * 60)))}</span>
      <span className="sr-only" aria-live="polite">
        {clockLabel(hour)}
      </span>
    </p>
    <span className="lift-floors" aria-hidden="true">
      {FLOORS.map((f) => (
        <span key={f} data-on={f <= hour} />
      ))}
    </span>
    <p className="clock-hour label m-0 mt-[2px] whitespace-nowrap">Hour {hour + 1} of 8</p>
  </div>
);
