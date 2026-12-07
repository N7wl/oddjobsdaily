import type { Rating, ShiftWorker, Skill, WorkerStatus } from '../../shared/types';

export const SKILLS: Skill[] = ['muscle', 'brains', 'charm'];

export const SKILL_LABEL: Record<Skill, string> = {
  muscle: 'MUSCLE',
  brains: 'INTELLIGENCE',
  charm: 'CHARM',
};

/**
 * The label in the fixed-width skill slots (result need bars, worker card).
 * INTELLIGENCE does not fit there without the bundled fonts, even fitted
 * (it breaks mid-word), so those slots say INT. Spoken labels keep SKILL_LABEL.
 */
export const SKILL_SLOT_LABEL: Record<Skill, string> = {
  muscle: 'MUSCLE',
  brains: 'INT',
  charm: 'CHARM',
};

export const SKILL_SHORT: Record<Skill, string> = {
  muscle: 'MUS',
  brains: 'INT',
  charm: 'CHM',
};

export const RATING_LABEL: Record<Rating, string> = {
  great: 'GREAT',
  ok: 'OK',
  messy: 'MESSY',
  disaster: 'DISASTER',
  missed: 'MISSED',
};

export const STATUS_MOD: Record<WorkerStatus, number> = {
  normal: 0,
  burntOut: -1,
  firedUp: 1,
};

/** Ribbon on a worker's portrait for today's status. */
export const STATUS_RIBBON: Record<WorkerStatus, string | null> = {
  normal: null,
  burntOut: 'burnt out',
  firedUp: 'fired up',
};

/** A worker's skills as they count today, status included. */
export const skillsToday = (w: ShiftWorker): { skill: Skill; value: number }[] => {
  const mod = STATUS_MOD[w.status];
  return SKILLS.map((skill) => ({ skill, value: w.skills[skill] + mod }));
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

export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;

export const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

export type Need = { skill: Skill; need: number };

/**
 * The job's needed skills, in MUSCLE, INTELLIGENCE, CHARM order. Result screen
 * only: needs stay hidden during play (rule 14).
 */
export const needList = (needs: Partial<Record<Skill, number>>): Need[] =>
  SKILLS.flatMap((skill) => {
    const need = needs[skill];
    return need === undefined ? [] : [{ skill, need }];
  });

/** 3 -> "back at 12pm", 8 (closing) -> "back at 5pm", 9 -> "back after closing". */
export const backLabel = (backHour: number, closingHour: number): string =>
  backHour > closingHour ? 'back after closing' : `back at ${hourLabel(backHour)}`;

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

/** Community pick lines ("x% sent the same team") show from this many players. */
export const MIN_PLAYERS_FOR_PICKS = 5;
