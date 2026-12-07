// Tiny deterministic RNG helpers. Pure: no Math.random, no Date, no imports.

export type Rng = () => number;

/** FNV-1a 32-bit hash of a string, as an unsigned 32-bit integer. */
export const hashString = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // Final avalanche so that similar strings (consecutive days) spread well.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
};

/** mulberry32 PRNG. Returns floats in [0, 1). */
export const mulberry32 = (seed: number): Rng => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Integer in [0, maxExclusive). */
export const randomInt = (rng: Rng, maxExclusive: number): number =>
  Math.floor(rng() * maxExclusive);

/** Fisher-Yates shuffle. Returns a new array; the input is not changed. */
export const shuffled = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    const a = out[i];
    const b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
};

/**
 * Index chosen with probability proportional to its weight.
 * Returns 0 when the weights are empty or sum to 0.
 */
export const weightedIndex = (rng: Rng, weights: readonly number[]): number => {
  let total = 0;
  for (const w of weights) total += w;
  if (total <= 0) return 0;
  let roll = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll < 0) return i;
  }
  return Math.max(0, weights.length - 1);
};
