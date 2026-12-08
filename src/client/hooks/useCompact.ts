import { useSyncExternalStore } from 'react';

/** Phones (portrait): the pick flow uses its roomy, full-height layout. */
const COMPACT = '(max-width: 599px)';

const subscribe = (onChange: () => void): (() => void) => {
  const mq = window.matchMedia(COMPACT);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
};

/** True on a phone-width screen; tablets and desktop keep the desk layout. */
export const useCompact = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COMPACT).matches,
    () => false
  );
