// Shared test fixtures for engine.test.ts and balance.test.ts. It has no tests
// of its own; it is named *.test.ts so it is type-checked with the test config
// (Node types) and never shipped.
import { dayString } from './engine.ts';
import { mulberry32, randomInt, shuffled, weightedIndex } from './rng.ts';
import type { Rng } from './rng.ts';
import type {
  DayModifiers,
  JobDef,
  ShiftJob,
  ShiftWorker,
  Skill,
  Tag,
  WorkerDef,
  WorkerStatus,
} from './types.ts';

export const NO_MODS: DayModifiers = { burntOutId: null, firedUpId: null };

export const SKILL_LIST: readonly Skill[] = ['muscle', 'brains', 'charm'];
export const TAG_LIST: readonly Tag[] = [
  'animals',
  'water',
  'heights',
  'kids',
  'tech',
  'food',
  'spooky',
  'crowds',
];

export const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error('fixture missing');
  return value;
};

/** Day `offset` days after LAUNCH_DAY. */
export const dayAt = (offset: number): string =>
  dayString(new Date(Date.UTC(2026, 11, 7 + offset)));

export const worker = (
  id: string,
  skills: [number, number, number],
  tag: Tag,
  mod: 2 | -2,
  name: string = id.charAt(0).toUpperCase() + id.slice(1)
): WorkerDef => ({
  id,
  name,
  role: `${id} role`,
  bio: `${id} bio`,
  skills: { muscle: skills[0], brains: skills[1], charm: skills[2] },
  quirk: { text: `${id} quirk`, tag, mod },
});

export const job = (
  id: string,
  tags: Tag[],
  needs: Partial<Record<Skill, number>>,
  duration: 1 | 2 | 3 | 4,
  pay: number,
  teamMax: 1 | 2 | 3 = 1
): JobDef => ({
  id,
  title: `Job ${id}`,
  client: `Client ${id}`,
  blurb: `Blurb ${id}`,
  why: `Why ${id}`,
  tags,
  needs,
  teamMax,
  duration,
  pay,
  lines: {
    great: `{team} aced ${id}. Go {worker}!`,
    ok: `{worker} managed ${id}.`,
    messy: `{team} fumbled ${id}.`,
    disaster: `{worker} wrecked ${id}.`,
    missed: `{worker} and {team} never came for ${id}.`,
  },
});

export const staffed = (def: WorkerDef, status: WorkerStatus = 'normal'): ShiftWorker => ({
  ...def,
  status,
});

export const timed = (def: JobDef, arrives: number, patience: number): ShiftJob => ({
  ...def,
  arrives,
  patience,
});

// ---------------------------------------------------------------------------
// Real-style roster: ten workers, skills 1-5 summing to 9, quirks +-2.
// ---------------------------------------------------------------------------

export const ROSTER: WorkerDef[] = [
  worker('bruno', [5, 1, 3], 'spooky', -2, 'Big Bruno'),
  worker('kai', [4, 2, 3], 'water', 2),
  worker('gus', [5, 2, 2], 'heights', -2),
  worker('nadia', [3, 3, 3], 'food', 2),
  worker('pip', [1, 5, 3], 'tech', 2),
  worker('finch', [2, 5, 2], 'kids', -2, 'Mr. Finch'),
  worker('winnie', [1, 4, 4], 'crowds', -2),
  worker('doris', [2, 3, 4], 'kids', 2),
  worker('dave', [2, 2, 5], 'animals', -2),
  worker('tilly', [4, 4, 1], 'heights', 2),
];

// ---------------------------------------------------------------------------
// Realistic job pool (SPEC rule 5): 45 solo jobs, 18 teamMax 2, 12 teamMax 3.
// teamMax is the intended crew size (not a limit in play). Team jobs are
// mostly 1-2 hours. Every team job can be done great by some roster team of
// its intended size or less and by no single normal worker; every solo job can
// be done great by some worker.
// ---------------------------------------------------------------------------

const normalRoster = ROSTER.map((def) => staffed(def));

const teamSum = (team: readonly WorkerDef[], def: JobDef, skill: Skill): number => {
  let total = 0;
  for (const member of team) {
    const quirk = def.tags.includes(member.quirk.tag) ? member.quirk.mod : 0;
    total += Math.max(0, member.skills[skill] + quirk);
  }
  return total;
};

const isGreat = (team: readonly WorkerDef[], def: JobDef): boolean =>
  SKILL_LIST.every((skill) => {
    const need = def.needs[skill];
    return need === undefined || teamSum(team, def, skill) >= need;
  });

/** Every team of exactly `size` from `pool`. */
export const combos = <T>(pool: readonly T[], size: number): T[][] => {
  if (size === 0) return [[]];
  const out: T[][] = [];
  pool.forEach((item, i) => {
    for (const rest of combos(pool.slice(i + 1), size - 1)) out.push([item, ...rest]);
  });
  return out;
};

const greatBySize = (def: JobDef, size: number): boolean =>
  combos(normalRoster, size).some((team) => isGreat(team, def));

const pickTags = (rng: Rng): Tag[] => {
  const tags = shuffled(rng, TAG_LIST);
  return tags.slice(0, 1 + weightedIndex(rng, [3, 2]));
};

const inRange = (rng: Rng, low: number, high: number): number =>
  low + randomInt(rng, high - low + 1);

const clampPay = (pay: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, pay));

const DURATIONS: readonly (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];

const soloJob = (rng: Rng, id: string): JobDef => {
  const needs: Partial<Record<Skill, number>> = {};
  const skills = shuffled(rng, SKILL_LIST);
  let difficulty: number;
  if (rng() < 0.6) {
    const n = inRange(rng, 3, 6);
    needs[must(skills[0])] = n;
    difficulty = n - 2;
  } else {
    const a = inRange(rng, 2, 4);
    const b = inRange(rng, 2, 4);
    needs[must(skills[0])] = a;
    needs[must(skills[1])] = b;
    difficulty = a + b - 4;
  }
  const duration = must(DURATIONS[weightedIndex(rng, [30, 40, 25, 5])]);
  const pay = clampPay(10 * (difficulty + 1) + (duration >= 3 ? 10 : 0), 20, 60);
  return job(id, pickTags(rng), needs, duration, pay, 1);
};

const crewJob = (rng: Rng, id: string, teamMax: 2 | 3): JobDef => {
  const needs: Partial<Record<Skill, number>> = {};
  const skills = shuffled(rng, SKILL_LIST);
  const [low, high, minPay, maxPay] = teamMax === 2 ? [6, 9, 50, 90] : [9, 13, 80, 120];
  const two = rng() < 0.4;
  const a = inRange(rng, low, high);
  needs[must(skills[0])] = a;
  let extra = 0;
  if (two) {
    const b = inRange(rng, low, high);
    needs[must(skills[1])] = b;
    extra = 10 + 10 * Math.floor((b - low) / 2);
  }
  const duration = must(DURATIONS[weightedIndex(rng, [45, 40, 15])]);
  const pay = clampPay(minPay + 10 * (a - low) + extra, minPay, maxPay);
  return job(id, pickTags(rng), needs, duration, pay, teamMax);
};

/** Deterministic realistic pool. Keeps drawing until each kind has its count. */
export const realisticPool = (seed = 2026): JobDef[] => {
  const rng = mulberry32(seed);
  const pool: JobDef[] = [];
  const add = (count: number, make: (id: string) => JobDef, prefix: string): void => {
    let made = 0;
    let attempts = 0;
    while (made < count) {
      attempts++;
      if (attempts > 10_000) throw new Error(`cannot build ${prefix} jobs`);
      const def = make(`${prefix}${String(made + 1).padStart(2, '0')}`);
      if (def.teamMax === 1) {
        if (!greatBySize(def, 1)) continue;
      } else {
        if (greatBySize(def, 1)) continue;
        let doable = false;
        for (let size = 2; size <= def.teamMax; size++) doable ||= greatBySize(def, size);
        if (!doable) continue;
      }
      pool.push(def);
      made++;
    }
  };
  add(45, (id) => soloJob(rng, id), 's');
  add(18, (id) => crewJob(rng, id, 2), 'p');
  add(12, (id) => crewJob(rng, id, 3), 't');
  return pool;
};

export const FIXTURE_POOL: JobDef[] = realisticPool();
