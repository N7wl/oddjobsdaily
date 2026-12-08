// A tiny hand-made shift for the client unit tests. Not part of the app.
import { generatePuzzle, rollFor } from '../../shared/engine.ts';
import type { Assignment, Puzzle, ShiftJob, ShiftWorker, Skill, Tag } from '../../shared/types.ts';

const person = (
  id: string,
  skills: [number, number, number],
  tag: Tag,
  mod: 2 | -2,
  regular = false
): ShiftWorker => ({
  id,
  name: id.toUpperCase(),
  role: 'Tester',
  bio: `${id} CV line.`,
  skills: { muscle: skills[0], brains: skills[1], charm: skills[2] },
  quirk: { id: `t-${id}`, text: `${id} trait`, tag, mod, feedback: '{worker} came back.' },
  regular,
  status: 'normal',
});

const post = (
  id: string,
  needs: Partial<Record<Skill, number>>,
  slots: 1 | 2 | 3,
  duration: 1 | 2 | 3,
  pay: number,
  arrives: number,
  patience: number,
  tags: Tag[] = []
): ShiftJob => ({
  id,
  title: `Post ${id}`,
  client: 'Client',
  blurb: 'Blurb.',
  role: 'backend',
  tags,
  needs,
  slots,
  team: slots === 3,
  duration,
  pay,
  arrives,
  patience,
  lines: { great: '{worker} great.', ok: '{worker} ok.', missed: 'Nobody came.' },
});

/**
 * `job` with a roll seed under which these applicants, judged together, roll
 * `atLeast` or more: a sure rejection at any fit of `atLeast` % or less.
 */
const rejecting = (job: ShiftJob, workerIds: string[], atLeast: number): ShiftJob => {
  for (let seed = 1; seed < 100_000; seed++) {
    const candidate: ShiftJob = { ...job, roll: seed };
    if (rollFor(candidate, workerIds) >= atLeast) return candidate;
  }
  return job;
};

/**
 * Five in the lobby, three walk-ins, four posts:
 * p1 (1 opening, Code 3, legacy), p2 (2 openings, Logic 3), p3 (team, Code 9,
 * arrives at 10am), p4 (1 opening, People 5, 10am only).
 */
export const testPuzzle = (): Puzzle => ({
  ...generatePuzzle('2026-12-08', { burntOutId: null, firedUpId: null }),
  workers: [
    person('w1', [5, 1, 1], 'legacy', -2, true),
    person('w2', [2, 2, 2], 'ai', 2),
    person('w3', [1, 5, 1], 'ai', 2),
    person('w4', [1, 1, 5], 'ai', -2),
    person('w5', [4, 2, 2], 'remote', 2),
  ],
  walkIns: [person('q1', [4, 3, 2], 'office', 2), person('q2', [3, 3, 3], 'office', -2), person('q3', [2, 3, 4], 'ai', 2)],
  jobs: [
    post('p1', { muscle: 3 }, 1, 1, 40, 0, 2, ['legacy']),
    // w4 (Logic 1 of 3, 33% fit) rolls a rejection on p2.
    rejecting(post('p2', { brains: 3 }, 2, 1, 30, 0, 1), ['w4'], 33),
    // w2 + w4 + q2 (Code 6 of 9, 67% fit) roll a rejection on p3.
    rejecting(post('p3', { muscle: 9 }, 3, 2, 100, 1, 2), ['w2', 'w4', 'q2'], 67),
    post('p4', { charm: 5 }, 1, 1, 50, 1, 1),
  ],
  perfectScore: 250,
});

/**
 * 9am: w1 to p1 (hired, great) and w3 + w4 to p2 (w3 hired, w4 rejected).
 * At 10am q1 and q2 walk in and w4 is back with the trait known.
 */
export const NINE_AM: Assignment[] = [
  { jobId: 'p1', workerIds: ['w1'], hour: 0 },
  { jobId: 'p2', workerIds: ['w3', 'w4'], hour: 0 },
];
