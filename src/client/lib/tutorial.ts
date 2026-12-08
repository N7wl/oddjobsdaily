// The words of the guided first hire (the tutorial), the two later tips and
// the "How to play" sheet. The moving parts are in components/Tutorial.tsx.
import type { Skill } from '../../shared/types.ts';

/**
 * The key to "What they want": each skill with one phrase a post uses for
 * it. Every phrase is quoted from a real post (tutorial.test.ts holds them
 * to the content and to the jargon rules), so the key is true.
 */
export const SKILL_KEY: { skill: Skill; means: string; example: string }[] = [
  { skill: 'muscle', means: 'building, shipping, fixing', example: 'Rockstar who ships on day one' },
  { skill: 'brains', means: 'numbers, puzzles, debugging', example: 'Comfortable with numbers' },
  { skill: 'charm', means: 'connections', example: 'Golf with the boss now and then helps' },
];

export const TOUR_TEXT = {
  find: 'Welcome to the agency. A job just opened. Tap it.',
  read: 'Posts never say what they need. Decode the corporate-speak.',
  hand: 'Every applicant has three stats: C Code, L Logic, N Nepo. Tap one to read the CV.',
  send: 'Good enough? Send them. Nobody is a perfect fit.',
  clock: "They're at the interview. The clock is live now: 9 to 5, new posts every hour.",
  // The player strayed: short lines that lead back.
  pick: 'Good enough? Pick them. Nobody is a perfect fit.',
  away: "They're at an interview. Go back and try someone else.",
  back: 'Close this, then tap an open job.',
  none: 'No open jobs right now. Move the clock on.',
} as const;

/** "Pick 2 more. Tap a card." on a post that takes more than the picks so far. */
export const pickMoreText = (missing: number): string => `Pick ${missing} more. Tap a card to read the CV.`;

export const TIP_TEXT = {
  reply: 'This shows what they really wanted. A hire pays the fee.',
  ghost: 'Ghosted. No email, no reason. Welcome to recruiting.',
} as const;

/** The four stamps, one line each, for the "How to play" sheet. */
export const STAMP_KEY: { label: string; tone: 'great' | 'ok' | 'rejected' | 'ghosted'; means: string }[] = [
  { label: 'HIRED', tone: 'great', means: 'A full fit. You get the fee.' },
  { label: 'HIRED JUST', tone: 'ok', means: 'Not a full fit, but luck held. Full fee.' },
  { label: 'REJECTED', tone: 'rejected', means: 'No fee. The email says why.' },
  { label: 'GHOSTED', tone: 'ghosted', means: 'A big miss. No email, no fee.' },
];

/** How long the last step (the live clock) stays up by itself. */
export const CLOCK_STEP_MS = 6000;
