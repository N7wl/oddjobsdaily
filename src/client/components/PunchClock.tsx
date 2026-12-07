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
      <circle cx="24" cy="24" r="22.5" fill="var(--color-brass)" />
      <circle
        cx="24"
        cy="24"
        r="19.5"
        fill="var(--color-paper)"
        stroke="var(--color-ink)"
        strokeWidth="1.5"
      />
      {TICKS.map((t) => (
        <line
          key={t}
          x1="24"
          y1="6.5"
          x2="24"
          y2={t % 3 === 0 ? 10.5 : 8.6}
          stroke="var(--color-ink)"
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
        stroke="var(--color-ink)"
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
          stroke="var(--color-accent)"
          strokeWidth="3"
          strokeLinecap="round"
          transform={`rotate(${sweeping ? 0 : angle} 24 24)`}
        />
      </g>
      <circle cx="24" cy="24" r="2.2" fill="var(--color-ink)" />
    </svg>
  );
};

type PunchClockProps = {
  hour: number;
  /** An old day's post: says "Archive shift" where the hour count goes. */
  archive: boolean;
};

/** The slim header's clock: face, time card and which hour of the shift. */
export const PunchClock = ({ hour, archive }: PunchClockProps) => (
  <div className="flex min-w-0 items-center gap-[6px]">
    <ClockFace hour={hour} size={34} sweeping={false} />
    <div className="min-w-0">
      <p
        className="clock-card m-0 px-[6px] font-type text-[15px] leading-[20px] font-bold whitespace-nowrap"
        aria-live="polite"
      >
        {clockLabel(hour)}
      </p>
      <p className="clock-hour label m-0 mt-[1px] whitespace-nowrap">
        {archive ? 'Archive shift' : `Hour ${hour + 1} of 8`}
      </p>
    </div>
  </div>
);
