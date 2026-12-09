import { useSyncExternalStore } from 'react';
import { isMuted, setMuted, subscribeSound } from '../lib/sound';

const useMuted = (): boolean =>
  useSyncExternalStore(subscribeSound, isMuted, () => false);

/** A speaker, with a cross through it when muted. */
const Speaker = ({ muted }: { muted: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    {muted ? (
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    ) : (
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.8 7.8 0 0 1 0 11" />
    )}
  </svg>
);

/** The header's speaker button, beside "?". */
export const SoundButton = () => {
  const muted = useMuted();
  return (
    <button
      type="button"
      className="sound-btn flex h-[44px] w-[34px] shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0"
      aria-label="Mute sound"
      aria-pressed={muted}
      data-muted={muted}
      onClick={() => setMuted(!muted)}
    >
      <span
        aria-hidden="true"
        className="help-btn sound-icon flex h-[28px] w-[28px] items-center justify-center"
      >
        <Speaker muted={muted} />
      </span>
    </button>
  );
};

/** The same switch, as a line in the "How to play" sheet. */
export const SoundSetting = () => {
  const muted = useMuted();
  return (
    <button
      type="button"
      className="btn-quiet howto-sound"
      role="switch"
      aria-checked={!muted}
      onClick={() => setMuted(!muted)}
    >
      <Speaker muted={muted} /> Sound effects: {muted ? 'off' : 'on'}
    </button>
  );
};
