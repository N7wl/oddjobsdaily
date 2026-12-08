// Words and small formatters for the screen. Every on-screen name of a
// skill, role or tag comes from src/shared/config.ts. This module stays free
// of the engine, so the splash (inline view) can use it cheaply.
import { SKILL_LABELS, TAG_LABELS } from '../../shared/config.ts';
import type { ChemistryHit, JobDef, Rating, Skill, Tag, WorkerStatus } from '../../shared/types.ts';

export const SKILLS: Skill[] = ['muscle', 'brains', 'charm'];

/** One letter per skill for the tight lobby badge: C, L, N. */
export const skillInitial = (skill: Skill): string => SKILL_LABELS[skill].charAt(0);

/** The stamp on a report card and on the result sheet. */
export const RATING_LABEL: Record<Rating, string> = {
  great: 'HIRED',
  ok: 'HIRED',
  rejected: 'REJECTED',
  missed: 'MISSED',
};

/** What the rating meant for the fee, in a few plain words. */
export const RATING_NOTE: Record<Rating, string> = {
  great: 'A 100% fit: no luck needed. Full fee.',
  ok: 'The roll landed in green. Full fee.',
  rejected: 'The roll landed outside green. No fee.',
  missed: 'Nobody was sent. No fee.',
};

/** Ribbon on a regular for today's status. */
export const STATUS_RIBBON: Record<WorkerStatus, string | null> = {
  normal: null,
  burntOut: 'burnt out',
  firedUp: 'fired up',
};

export const STATUS_NOTE: Record<WorkerStatus, string | null> = {
  normal: null,
  burntOut: 'Burnt out today: -1 to every skill, already counted above.',
  firedUp: 'Fired up today: +1 to every skill, already counted above.',
};

/** 0 -> "9am", 3 -> "12pm", 4 -> "1pm", 8 -> "5pm". */
export const hourLabel = (h: number): string => {
  const h24 = 9 + h;
  const h12 = h24 > 12 ? h24 - 12 : h24;
  return `${h12}${h24 >= 12 ? 'pm' : 'am'}`;
};

/** 0 -> "9:00 AM", 4 -> "1:00 PM". */
export const clockLabel = (h: number): string => {
  const h24 = 9 + h;
  const h12 = h24 > 12 ? h24 - 12 : h24;
  return `${h12}:00 ${h24 >= 12 ? 'PM' : 'AM'}`;
};

export const money = (n: number): string => `$${n}`;

/** "+$10" or "-$10": a chemistry bonus. */
export const signedMoney = (n: number): string => (n < 0 ? `-$${-n}` : `+$${n}`);

export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;

export const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

export type Need = { skill: Skill; need: number };

/**
 * How much of a skill a post asks for, as a word. Before the interview this
 * is all the player gets: the exact number shows only in the report.
 */
export type NeedLevel = 'some' | 'solid' | 'heavy';

/**
 * The clue for a need. For one person (skills run 1 to 5): up to 3 is
 * "some" (an average applicant covers it), 4 is "solid" (a strong one),
 * 5 and up is "heavy" (the best in the lobby, or a trait that helps).
 * The team post's number is a total for three people judged together, so
 * its bands are wider: up to 9 (3 each), 10 or 11, 12 and up.
 */
export const needLevel = (need: number, team: boolean): NeedLevel => {
  const [some, solid] = team ? [9, 11] : [3, 4];
  if (need <= some) return 'some';
  return need <= solid ? 'solid' : 'heavy';
};

/** "Code: solid": one need as its clue, never the number. */
export const needClue = (skill: Skill, need: number, team: boolean): string =>
  `${SKILL_LABELS[skill]}: ${needLevel(need, team)}`;

/** The post's needed skills, in Code, Logic, Nepo order. */
export const needList = (needs: Partial<Record<Skill, number>>): Need[] =>
  SKILLS.flatMap((skill) => {
    const need = needs[skill];
    return need === undefined ? [] : [{ skill, need }];
  });

type PostShape = Pick<JobDef, 'slots' | 'team' | 'pay' | 'duration'>;

/** "1 opening", "2 openings", "Team of 3". */
export const slotsLabel = (job: PostShape): string => {
  if (job.team) return `Team of ${job.slots}`;
  return job.slots === 1 ? '1 opening' : `${job.slots} openings`;
};

/** "$40 per hire", or "$100 for the team" on the team post. */
export const payLabel = (job: PostShape): string =>
  job.team ? `${money(job.pay)} for the team` : `${money(job.pay)} per hire`;

/** Short pay for a slip: "$40 each", "$40" (one opening), "$100 team". */
export const payShort = (job: PostShape): string => {
  if (job.team) return `${money(job.pay)} team`;
  return job.slots === 1 ? money(job.pay) : `${money(job.pay)} each`;
};

/** "1 hr interview". */
export const lengthLabel = (job: PostShape): string => `${job.duration} hr interview`;

/** Hours left before the post closes: "last call" in the final hour. */
export const leftLabel = (left: number): string => (left <= 1 ? 'last call' : `closes in ${left} hr`);

const MUTUALS = ['2', '12', '48', '150', '500+'];

/**
 * The Nepo number as a job-site joke: 1 is "2 mutual connections", 5 is
 * "500+ mutual connections". Numbers off the 1-5 scale (a burnt out or
 * fired up regular) read as its nearest end.
 */
export const mutualConnections = (nepo: number): string => {
  const step = Math.min(MUTUALS.length, Math.max(1, Math.round(nepo)));
  return `${MUTUALS[step - 1] ?? '2'} mutual connections`;
};

/** "Lots of meetings -2": where a trait counts and by how much. */
export const traitEffect = (tag: Tag, mod: number): string => `${TAG_LABELS[tag]} ${signed(mod)}`;

/** 3 -> "back at 12pm", 8 (closing) -> "back at 5pm", 9 -> "back after closing". */
export const backLabel = (backHour: number, closingHour: number): string =>
  backHour > closingHour ? 'back after closing' : `back at ${hourLabel(backHour)}`;

/** Replaces {key} placeholders a line may still carry. */
export const fillLine = (template: string, values: Record<string, string>): string =>
  Object.entries(values).reduce((text, [key, value]) => text.split(`{${key}}`).join(value), template);

/** A chemistry line with the two names filled in and its bonus: "... (+$10)". */
export const chemistryText = (hit: ChemistryHit, nameOf: (id: string) => string | undefined): string => {
  const a = nameOf(hit.workerIds[0]) ?? 'One';
  const b = nameOf(hit.workerIds[1]) ?? 'the other';
  return `${fillLine(hit.line, { a, b })} (${signedMoney(hit.bonus)})`;
};

/** FNV-1a, 32-bit, unsigned. Used only for cosmetic variety. */
export const hashId = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 7" for "2026-12-07". */
export const shortDay = (day: string): string => {
  const [, month, date] = day.split('-').map(Number);
  return `${MONTHS[(month ?? 1) - 1] ?? ''} ${date ?? ''}`.trim();
};

/** Community pick lines ("x% sent the same people") show from this many players. */
export const MIN_PLAYERS_FOR_PICKS = 5;
