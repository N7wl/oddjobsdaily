// Game-wide switches and on-screen names. Owned by the orchestrator.
import type { Role, Skill, Tag } from './types.ts';

/** The game's name everywhere on screen, in post titles and in share text. */
export const GAME_NAME = 'Recruiting Heaven';

/**
 * Trait-pair chemistry on posts with 2 or more applicants. When false the
 * engine ignores every ChemistryRule, perfectScore is computed without it and
 * the UI shows no chemistry anywhere.
 */
export const CHEMISTRY_ENABLED = true;

export const SKILL_LABELS: Record<Skill, string> = {
  muscle: 'Code',
  brains: 'Logic',
  charm: 'People',
};

export const ROLE_LABELS: Record<Role, string> = {
  frontend: 'Frontend',
  backend: 'Backend',
  data: 'Data',
  qa: 'QA',
  intern: 'Intern',
};

/** Short chip text on job posts. */
export const TAG_LABELS: Record<Tag, string> = {
  startup: 'Fast-paced startup',
  legacy: 'Legacy code',
  meetings: 'Lots of meetings',
  office: 'Office 5 days',
  remote: 'Fully remote',
  ai: 'AI-first',
  oncall: 'On-call',
  clients: 'Client-facing',
};
