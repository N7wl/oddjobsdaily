// How a generated applicant describes themselves, picked by their top skill
// (muscle = Code, brains = Logic, charm = People). Flavour only: these never
// hint at the hidden trait. 28 characters at most.
import type { Skill } from '../types.ts';

export const ROLES: Record<Skill, string[]> = {
  muscle: [
    'Self-taught frontend dev',
    'Bootcamp grad',
    'Full-stack, allegedly',
    'Weekend app builder',
    'Hackathon regular',
    'Tutorial graduate',
    'CS grad, class of cooked',
  ],
  brains: [
    'Spreadsheet wizard',
    'Puzzle grinder',
    'Maths degree, no regrets',
    'Chess club treasurer',
    'Bug detective',
    'Professional overthinker',
    'Quiz night captain',
  ],
  charm: [
    'Ex-barista, now in tech',
    'Group project leader',
    'Career switcher from sales',
    'Team morale officer',
    'Talks to users for fun',
    'Knows every recruiter',
    'Former tour guide',
  ],
};
