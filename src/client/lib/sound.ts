// Quiet sound effects. Six short takes, bundled by Vite (`new URL(...,
// import.meta.url)` is Vite's asset import, and it also loads under plain
// Node for the unit tests). Nothing plays before the player's first tap,
// nothing here ever throws, and a missing or blocked sound is simply silent.

export type SoundName =
  'stamp' | 'coin' | 'paper' | 'crumple' | 'bell' | 'punch';

const URLS: Record<SoundName, string> = {
  stamp: new URL('../assets/sounds/stamp.mp3', import.meta.url).href,
  coin: new URL('../assets/sounds/coin.mp3', import.meta.url).href,
  paper: new URL('../assets/sounds/paper.mp3', import.meta.url).href,
  crumple: new URL('../assets/sounds/crumple.mp3', import.meta.url).href,
  bell: new URL('../assets/sounds/bell.mp3', import.meta.url).href,
  punch: new URL('../assets/sounds/punch.mp3', import.meta.url).href,
};
const NAMES: SoundName[] = [
  'stamp',
  'coin',
  'paper',
  'crumple',
  'bell',
  'punch',
];

/** Everything plays quietly. */
export const MASTER_VOLUME = 0.3;
/** The same sound twice within this long plays once. */
export const REPEAT_MS = 120;
/** The coin or the crumple after a result stamp. */
export const AFTER_STAMP_MS = 250;

/** In localStorage beside the other nh:v4: keys; "off" means muted. */
export const MUTE_KEY = 'nh:v4:sound';

// ---------- the mute setting (on by default) ----------

const listeners = new Set<() => void>();
// Used only when storage is blocked: the choice then lasts this visit.
let memoryMuted: boolean | null = null;

export const isMuted = (): boolean => {
  if (memoryMuted !== null) return memoryMuted;
  try {
    return localStorage.getItem(MUTE_KEY) === 'off';
  } catch {
    return false;
  }
};

export const setMuted = (muted: boolean): void => {
  memoryMuted = null;
  try {
    if (muted) localStorage.setItem(MUTE_KEY, 'off');
    else localStorage.removeItem(MUTE_KEY);
  } catch {
    memoryMuted = muted;
  }
  for (const l of listeners) {
    try {
      l();
    } catch {
      // A listener's trouble is not the toggle's.
    }
  }
};

/** For useSyncExternalStore. */
export const subscribeSound = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// ---------- playing ----------

let disabled = false;
let unlocked = false;
let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
const buffers = new Map<SoundName, AudioBuffer>();
const lastPlayed = new Map<SoundName, number>();

const now = (): number => {
  try {
    return performance.now();
  } catch {
    return Date.now();
  }
};

// Decoding needs no tap: an offline context does it while the page loads,
// and its buffers play in the live context once the first tap opens it.
let decoder: OfflineAudioContext | null = null;
const decode = (name: SoundName, data: ArrayBuffer) => {
  try {
    if (decoder === null) {
      if (typeof OfflineAudioContext !== 'function') return;
      decoder = new OfflineAudioContext(1, 1, 44100);
    }
    decoder.decodeAudioData(data).then(
      (b) => buffers.set(name, b),
      () => undefined
    );
  } catch {
    // This take stays silent.
  }
};

/** The first tap: the browser lets sound start from here on. */
const unlock = () => {
  if (disabled) return;
  try {
    unlocked = true;
    if (ctx === null) {
      if (typeof AudioContext !== 'function') return;
      ctx = new AudioContext();
      gain = ctx.createGain();
      gain.gain.value = MASTER_VOLUME;
      gain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
  } catch {
    ctx = null;
  }
};

let preloaded = false;
/** Fetches the six takes once, and waits for the first tap. */
export const preloadSounds = (): void => {
  if (preloaded || disabled) return;
  preloaded = true;
  try {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    const onTap = () => {
      unlock();
      window.removeEventListener('pointerdown', onTap, true);
      window.removeEventListener('keydown', onTap, true);
    };
    window.addEventListener('pointerdown', onTap, true);
    window.addEventListener('keydown', onTap, true);
    for (const name of NAMES) {
      fetch(URLS[name])
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((data) => {
          if (data !== null) decode(name, data);
        })
        .catch(() => undefined);
    }
  } catch {
    // No sound, then.
  }
};

/** Plays one sound, quietly, if it may. Never throws, never waits. */
export const play = (name: SoundName): void => {
  try {
    if (disabled || !unlocked || isMuted()) return;
    const t = now();
    const last = lastPlayed.get(name);
    if (last !== undefined && t - last < REPEAT_MS) return;
    lastPlayed.set(name, t);
    const c = ctx;
    const buffer = buffers.get(name);
    const out = gain;
    if (c === null || out === null || buffer === undefined) return;
    if (c.state === 'suspended') c.resume().catch(() => undefined);
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(out);
    src.start();
  } catch {
    // A sound that cannot play stays silent.
  }
};

/** Plays a sound a little later (the coin after a stamp). */
export const playLater = (name: SoundName, ms: number): void => {
  try {
    if (disabled) return;
    setTimeout(() => play(name), ms);
  } catch {
    // Silent.
  }
};

/** The &still preview: no sound at all. */
export const disableSound = (): void => {
  disabled = true;
};
