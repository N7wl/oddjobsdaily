import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Calls `onDone` once `ms` of running time has passed. While `running` is
 * false the clock stands still and keeps what is left, so a pause and a
 * resume carry on from where it stopped. Mount it afresh (with a key) to
 * start over.
 */
export const useCountdown = (ms: number, running: boolean, onDone: () => void): void => {
  const left = useRef(ms);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const id = window.setTimeout(() => done.current(), Math.max(0, left.current));
    return () => {
      window.clearTimeout(id);
      left.current -= performance.now() - start;
    };
  }, [running]);
};
