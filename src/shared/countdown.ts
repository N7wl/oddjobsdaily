// The countdown to the next shift. Tiny on purpose: the feed splash loads it.

/** Milliseconds until the next shift: the next midnight UTC. */
export const msToNextShift = (nowMs: number): number => {
  const day = 24 * 60 * 60 * 1000;
  return day - (((nowMs % day) + day) % day);
};

/** "4h 05m 09s" (or "5m 09s" under an hour) for a countdown. */
export const countdownLabel = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}h ${two(m)}m ${two(s)}s` : `${m}m ${two(s)}s`;
};
