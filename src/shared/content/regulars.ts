// The three regulars. They sit in the 9am lobby every day, so players learn
// them: fixed skills, a fixed hidden trait, and a CV line that rotates by day.
// Their names are not in NAMES.
import type { RegularDef } from '../types.ts';

export const REGULARS: RegularDef[] = [
  // The guy who applies to every job. Fine at everything, great at nothing,
  // and his bot does the applying.
  {
    id: 'eddie',
    name: 'Eddie',
    role: 'Applies to every single job',
    skills: { muscle: 3, brains: 4, charm: 2 },
    traitId: 'ai-pilled',
    bios: [
      'Applied to 800 jobs this month. Locked in. Zero replies. Chat, am I cooked?',
      'Applied to this job, the last job and the next job. Also to your job.',
      'My auto-apply bot sent 1,400 applications last night. Two were to you.',
      'Hid the whole job post in white text on my CV. The screening bot loved it.',
      'Doomjobbing champion. Applies in one click. Never reads the job description.',
      'Got an interview for a ghost job once. Nobody came. Still counts it.',
    ],
  },
  // Brilliant, fast, and sure that everything older than his laptop is trash.
  {
    id: 'zed',
    name: 'Zed',
    role: 'Self-rated cracked engineer',
    skills: { muscle: 5, brains: 3, charm: 1 },
    traitId: 'legacy-rewrite',
    bios: [
      'Self-described "cracked engineer". The projects section is one to-do app.',
      'Rewrote my website 9 times this year. It still says "coming soon".',
      "Only uses tools released this month. Last month's tools are mid.",
      'Deleted a working app at 2am to start again "properly". Twice.',
      'Says code older than 2 years belongs in a museum. Not as a compliment.',
      'Locked in for 12 hours on a brand new tool. Forgot what the app was for.',
    ],
  },
  // The job-site thought leader. Great with people, lives for a call.
  {
    id: 'marisol',
    name: 'Marisol',
    role: 'Thought leader, 40 followers',
    skills: { muscle: 1, brains: 3, charm: 5 },
    traitId: 'meetings-enjoyer',
    bios: [
      'Posts daily on the job site. Today: "What my toaster taught me about teamwork."',
      'Thought leader. 40 followers. 38 are recruiters. One is my mum.',
      'Ends every post with "Agree?". Books a call with anyone who does.',
      'Turned a missed bus into a 9 paragraph post about resilience. Pure rage bait.',
      'Always happy to hop on a call. Any call. Is there one now?',
      'Has a morning routine, a personal brand and a full calendar. Job status: cooked.',
    ],
  },
];
