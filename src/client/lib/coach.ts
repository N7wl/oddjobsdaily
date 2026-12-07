/** The tips, in order. The wildcard tip only shows on a shift with a wildcard. */
export type CoachStep = 'slip' | 'pick' | 'send' | 'wildcard' | 'next';

export const coachSteps = (hasWildcard: boolean): CoachStep[] =>
  hasWildcard ? ['slip', 'pick', 'send', 'wildcard', 'next'] : ['slip', 'pick', 'send', 'next'];
