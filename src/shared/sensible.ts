// The "sensible player" used to set the star thresholds (S1) and checked by
// the balance report: someone who plays by what the cards show and cannot see
// the luck. Not used by the game itself.
import {
  allApplicants,
  applicantStates,
  canAssign,
  fitFor,
  HOURS_PER_SHIFT,
  isBigTech,
  TEAM_SIZE,
  visibleSkills,
} from './engine.ts';
import type { Assignment, Puzzle, ShiftJob, ShiftWorker, Skill } from './types.ts';

/** The sensible player only sends at this visible fit % or better. */
export const SENSIBLE_MIN_FIT = 50;

const SKILL_KEYS: readonly Skill[] = ['muscle', 'brains', 'charm'];

/**
 * What the player can see of an applicant for a post: the skills on the card
 * (status included) plus the trait once a rejection has revealed it.
 */
const seenSkills = (worker: ShiftWorker, job: ShiftJob, traitKnown: boolean): Record<Skill, number> => {
  const seen = visibleSkills(worker);
  if (traitKnown && job.tags.includes(worker.quirk.tag)) {
    for (const skill of SKILL_KEYS) seen[skill] = Math.max(0, seen[skill] + worker.quirk.mod);
  }
  return seen;
};

type Pick = { job: ShiftJob; workerIds: string[]; fit: number };

/**
 * The order sends are made in: the highest fit first, except that the Big
 * Tech post goes before everything else. It pays 2.5 to 3 times a normal
 * post, so anyone playing by the cards takes that shot with the best person
 * free before the lobby is spent on smaller fees.
 */
const rank = (pick: Pick): number => (isBigTech(pick.job) ? 1000 + pick.fit : pick.fit);

/**
 * A whole shift by the sensible player. Each hour, over and over: for every
 * open post work out the best visible fit among the free applicants (a normal
 * post takes its best applicants, one per opening, each at SENSIBLE_MIN_FIT
 * or better; the team post its best three together), then make the send with
 * the highest fit, the Big Tech post first (ties: the higher pay, then post
 * order). Stops for the hour
 * when no send reaches SENSIBLE_MIN_FIT.
 */
export const sensiblePlan = (puzzle: Puzzle): Assignment[] => {
  const plan: Assignment[] = [];
  const everyone = allApplicants(puzzle);
  for (let hour = 0; hour < HOURS_PER_SHIFT; hour++) {
    for (;;) {
      const states = applicantStates(puzzle, plan, hour);
      const free = everyone
        .map((worker) => ({ worker, state: states.find((s) => s.workerId === worker.id) }))
        .filter((x) => x.state?.where === 'lobby' && !plan.some((a) => a.hour === hour && a.workerIds.includes(x.worker.id)));
      let best: Pick | null = null;
      for (const job of puzzle.jobs) {
        if (hour < job.arrives || hour >= job.arrives + job.patience) continue;
        if (plan.some((a) => a.jobId === job.id)) continue;
        let pick: Pick | null = null;
        if (job.team) {
          for (let a = 0; a < free.length; a++) {
            for (let b = a + 1; b < free.length; b++) {
              for (let c = b + 1; c < free.length; c++) {
                const trio = [free[a], free[b], free[c]].filter((x) => x !== undefined);
                if (trio.length !== TEAM_SIZE) continue;
                const total: Record<Skill, number> = { muscle: 0, brains: 0, charm: 0 };
                for (const x of trio) {
                  const seen = seenSkills(x.worker, job, x.state?.traitKnown === true);
                  for (const skill of SKILL_KEYS) total[skill] += seen[skill];
                }
                const fit = fitFor(total, job);
                if (pick === null || fit > pick.fit) pick = { job, workerIds: trio.map((x) => x.worker.id), fit };
              }
            }
          }
        } else {
          const ranked = free
            .map((x) => ({ id: x.worker.id, fit: fitFor(seenSkills(x.worker, job, x.state?.traitKnown === true), job) }))
            .filter((x) => x.fit >= SENSIBLE_MIN_FIT)
            .sort((p, q) => q.fit - p.fit)
            .slice(0, job.slots);
          const top = ranked[0];
          if (top !== undefined) pick = { job, workerIds: ranked.map((x) => x.id), fit: top.fit };
        }
        if (pick === null || pick.fit < SENSIBLE_MIN_FIT) continue;
        if (best === null || rank(pick) > rank(best) || (rank(pick) === rank(best) && pick.job.pay > best.job.pay)) best = pick;
      }
      if (best === null) break;
      const next: Assignment = { jobId: best.job.id, workerIds: best.workerIds, hour };
      if (!canAssign(puzzle, plan, next)) break;
      plan.push(next);
    }
  }
  return plan;
};
