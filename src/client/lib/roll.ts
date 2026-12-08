// The roll reveal on a report card: where the ball comes to rest and the path
// it takes to get there. Pure, so it is tested without a screen.
//
// The field is a rectangle whose left `fit` % is green. The engine rolled a
// whole number 0-99 and hired when roll < fit; the ball rests at the middle
// of that number's 1%-wide column, so it rests in green exactly when the
// engine hired. Nothing here decides anything: the path is worked out
// backwards from the resting spot.
import { hashString, mulberry32 } from '../../shared/rng.ts';

/** How long the ball takes to come to rest. */
export const ROLL_MS = 2500;

/** Width of the field in units of its height, for a path that looks right. */
const ASPECT = 4.5;

/** A roll this close to the fit (in points) is a near miss, or a near hire. */
export const NEAR_POINTS = 10;

export type Point = { x: number; y: number };

export type RollPath = {
  /** Where the ball ends up, as fractions of the field (0-1 each way). */
  rest: Point;
  /** True when the roll landed within NEAR_POINTS of the edge of green. */
  near: boolean;
  /** The ball at `progress` 0 (launched) to 1 (at rest). */
  at: (progress: number) => Point;
};

/** A coordinate that bounces between the walls 0 and `size`. */
const bounce = (value: number, size: number): number => {
  const span = 2 * size;
  const m = ((value % span) + span) % span;
  return m <= size ? m : span - m;
};

/**
 * True when the roll landed within NEAR_POINTS of the edge of green, either
 * side. Never at 0% or 100%, where there is no edge to be near.
 */
export const isNear = (fit: number, roll: number): boolean =>
  fit > 0 && fit < 100 && Math.abs(restX(roll) * 100 - fit) <= NEAR_POINTS;

/** Where a roll rests across the field: the middle of its 1% column. */
export const restX = (roll: number): number =>
  (Math.max(0, Math.min(99, roll)) + 0.5) / 100;

/** True when a ball resting at `x` (0-1) is in the green `fit` % of the field. */
export const inGreen = (x: number, fit: number): boolean => x * 100 < fit;

/**
 * The ball's path for one roll. `key` (post and applicants) only varies the
 * look: the height of the resting spot, the angle and how far the ball
 * travels. The speed falls away to nothing (ease-out), and on a near miss the
 * last stretch runs flat across the edge of green: a hire creeps in from
 * outside, a rejection creeps out.
 */
export const rollPath = (fit: number, roll: number, key: string): RollPath => {
  const rng = mulberry32(hashString(`ball:${key}:${roll}`));
  const rest: Point = { x: restX(roll), y: 0.2 + rng() * 0.6 };
  const hired = inGreen(rest.x, fit);
  const near = isNear(fit, roll);
  const angle =
    (near ? 0.1 + rng() * 0.18 : 0.3 + rng() * 0.6) * (rng() < 0.5 ? -1 : 1);
  const heading = near ? (hired ? -1 : 1) : rng() < 0.5 ? -1 : 1;
  const dx = Math.cos(angle) * heading;
  const dy = Math.sin(angle);
  // Total distance in field heights: five to seven widths.
  const length = ASPECT * (5 + rng() * 2);
  const at = (progress: number): Point => {
    const t = Math.max(0, Math.min(1, progress));
    // At rest the ball is on the roll's own spot, with no rounding in between.
    if (t >= 1) return rest;
    const left = length * (1 - t) ** 3;
    return {
      x: bounce(rest.x * ASPECT - dx * left, ASPECT) / ASPECT,
      y: bounce(rest.y - dy * left, 1),
    };
  };
  return { rest, near, at };
};
