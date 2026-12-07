import type { Rating, Skill, WorkerStatus } from '../../shared/types';

export const SKILLS: Skill[] = ['muscle', 'brains', 'charm'];

export const SKILL_LABEL: Record<Skill, string> = {
  muscle: 'MUSCLE',
  brains: 'BRAINS',
  charm: 'CHARM',
};

export const SKILL_SHORT: Record<Skill, string> = {
  muscle: 'MUS',
  brains: 'BRN',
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

export const needsText = (needs: Partial<Record<Skill, number>>): string =>
  needList(needs)
    .map(({ skill, need }) => `${SKILL_LABEL[skill]} ${need}`)
    .join('  ');

export type Need = { skill: Skill; need: number };

/** The job's needed skills, in MUSCLE, BRAINS, CHARM order. */
export const needList = (needs: Partial<Record<Skill, number>>): Need[] =>
  SKILLS.flatMap((skill) => {
    const need = needs[skill];
    return need === undefined ? [] : [{ skill, need }];
  });

/** 1 -> "Solo job", 3 -> "Crew of up to 3". */
export const crewText = (teamMax: number): string =>
  teamMax <= 1 ? 'Solo job' : `Crew of up to ${teamMax}`;

/** FNV-1a, 32-bit, unsigned. Used only for cosmetic variety. */
export const hashId = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};
