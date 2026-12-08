// The roll behind a report card, in words. Pure, so it is tested without a
// screen. The engine rolled a whole number 0-99 and hired when roll < fit;
// nothing here decides anything.

/** A roll this close to the fit (in points) is a near miss, or a near hire. */
export const NEAR_POINTS = 10;

/** The engine's rule, for wording a result that is already known. */
export const rollHires = (fit: number, roll: number): boolean => roll < fit;

/**
 * True when the roll came within NEAR_POINTS of the fit, either side. Never
 * at 0% or 100%, where there is nothing to be near.
 */
export const isNear = (fit: number, roll: number): boolean =>
  fit > 0 && fit < 100 && Math.abs(roll + 0.5 - fit) <= NEAR_POINTS;

/** What a roll has to do to hire at this fit: "Under 43 hires." */
export const rollRule = (fit: number): string => {
  if (fit <= 0) return 'Nothing hires at 0%.';
  return fit >= 100 ? 'Every roll hires at 100%.' : `Under ${fit} hires.`;
};

/** "Rolled 94. Under 43 hires.": the one honest line about the roll. */
export const rollLine = (fit: number, roll: number): string => `Rolled ${roll}. ${rollRule(fit)}`;

/** "So close." or "Just made it." on a near thing, otherwise null. */
export const nearWords = (fit: number, roll: number): string | null => {
  if (!isNear(fit, roll)) return null;
  return rollHires(fit, roll) ? 'Just made it.' : 'So close.';
};
