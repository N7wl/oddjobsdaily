import type { JobDef } from '../types.ts';
import { BRAINS_JOBS } from './jobs-brains.ts';
import { CHARM_JOBS } from './jobs-charm.ts';
import { CREW_JOBS } from './jobs-crew.ts';
import { MUSCLE_JOBS } from './jobs-muscle.ts';

export { WORKERS } from './workers.ts';
export {
  ANNOUNCE_LINES,
  MOG_LINES,
  MOVES,
  REQUIREMENTS_LINE,
  WILDCARDS,
  isScoringMove,
} from './wildcards.ts';

export const JOBS: JobDef[] = [...MUSCLE_JOBS, ...BRAINS_JOBS, ...CHARM_JOBS, ...CREW_JOBS];
