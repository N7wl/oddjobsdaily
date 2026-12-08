import { useEffect, useState } from 'react';
import { HOUR_SECONDS } from '../lib/liveHour';

/** With the clock frozen (the &still preview), it stands at this share of the hour. */
export const FROZEN_SHARE = 0.5;

/** Longest step one tick may take, so a throttled background timer never skips ahead. */
const MAX_STEP_S = 1;
const TICK_MS = 200;

type HourClock = {
  hour: number;
  /** The clock stops: a result email, the tutorial, the help sheet or the result screen is open. */
  paused: boolean;
  /** The &still preview: the clock never moves. */
  frozen: boolean;
};

/** Whether the browser tab is hidden. */
const useHidden = (): boolean => {
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const onChange = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return hidden;
};

/**
 * The share of the current hour gone, 0 to 1. It starts at 0 each hour (and
 * after a reload), runs on real time while nothing pauses it and stops at 1;
 * the play screen then moves the hour on.
 */
export const useHourClock = ({ hour, paused, frozen }: HourClock): number => {
  const hidden = useHidden();
  const [clock, setClock] = useState({ hour, seconds: 0 });
  const running = !paused && !hidden && !frozen;

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const step = Math.min(MAX_STEP_S, (now - last) / 1000);
      last = now;
      setClock((c) => ({
        hour,
        seconds: Math.min(HOUR_SECONDS, (c.hour === hour ? c.seconds : 0) + step),
      }));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running, hour]);

  if (frozen) return FROZEN_SHARE;
  return clock.hour === hour ? clock.seconds / HOUR_SECONDS : 0;
};
