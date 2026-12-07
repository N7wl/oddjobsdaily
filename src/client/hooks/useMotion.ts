import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { countValue } from '../lib/feedback';

const REDUCE = '(prefers-reduced-motion: reduce)';

const subscribe = (onChange: () => void): (() => void) => {
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
};

/** True when the player asked for less motion: show final states only. */
export const useReducedMotion = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCE).matches,
    () => false
  );

/**
 * A number that counts up (or down) to `target` over `duration` ms. With
 * `animate` false it is always exactly `target`. `initial` is the value it
 * starts from on mount (the target itself, unless counting up from $0).
 */
export const useCountUp = (
  target: number,
  duration: number,
  animate: boolean,
  initial: number = target
): number => {
  const [shown, setShown] = useState(initial);
  const shownRef = useRef(initial);

  useEffect(() => {
    if (!animate) {
      shownRef.current = target;
      return;
    }
    const from = shownRef.current;
    if (from === target) return;
    const start = performance.now();
    let id = 0;
    const step = (now: number) => {
      const value = countValue(from, target, (now - start) / duration);
      shownRef.current = value;
      setShown(value);
      if (value !== target) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [target, duration, animate]);

  return animate ? shown : target;
};
