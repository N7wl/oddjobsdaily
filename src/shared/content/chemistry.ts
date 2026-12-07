// Chemistry: two traits that meet in one send (2-slot posts and the team
// post). {a} is the applicant with trait `a`, {b} the one with trait `b`.
// Three good pairs, three bad pairs.
import type { ChemistryRule } from '../types.ts';

export const CHEMISTRY: ChemistryRule[] = [
  {
    id: 'vibe-and-verify',
    a: 'ai-pilled',
    b: 'ai-skeptic',
    bonus: 20,
    line: '{a} vibe coded the whole app. {b} found 41 bugs before lunch. The perfect duo.',
  },
  {
    id: 'no-calls-club',
    a: 'meetings-allergic',
    b: 'remote-hermit',
    bonus: 10,
    line: '{a} and {b} agreed to never call each other. All the work was done by 2pm. Pure aura.',
  },
  {
    id: 'good-cop-honest-cop',
    a: 'clients-smooth',
    b: 'clients-blunt',
    bonus: 10,
    line: '{b} told the client the hard truth. {a} got them to say thank you. Good cop, honest cop.',
  },
  {
    id: 'endless-meeting',
    a: 'meetings-enjoyer',
    b: 'office-regular',
    bonus: -10,
    line: '{a} said "let\'s circle back". {b} said "let\'s touch base". Two NPCs, one meeting room, no end.',
  },
  {
    id: 'rewrite-war',
    a: 'legacy-whisperer',
    b: 'legacy-rewrite',
    bonus: -10,
    line: '{a} loves the old code. {b} deleted it over lunch and called it a flex. They talk through HR now.',
  },
  {
    id: 'two-am-pings',
    a: 'startup-sweaty',
    b: 'startup-balance',
    bonus: -10,
    line: '{a} sent 60 messages at 2am. {b} read none of them, on principle. The project is cooked.',
  },
];
