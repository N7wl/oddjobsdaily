// The three regulars. They sit in the 9am lobby every day, so players learn
// them: fixed skills, a fixed hidden trait, an `about` line, and a CV line
// that rotates by day and hints at the trait. Their names are not in
// CHARACTERS.
import type { RegularDef } from '../types.ts';

export const REGULARS: RegularDef[] = [
  // The graduate with the green banner. Knows every job post by heart and
  // tells everyone, clients included, exactly what is wrong with them.
  {
    id: 'opentowork',
    name: 'OpenToWork',
    role: 'Applied to 500 jobs. 499 said no.',
    about: 'Still waiting to hear back on the last one. Knows the requirements of every job ever posted. Says the market is cooked.',
    skills: { muscle: 3, brains: 4, charm: 2 },
    traitId: 'clients-blunt',
    bios: [
      'Applied to 800 jobs this month. Locked in. Zero replies. Chat, am I cooked?',
      'Told the last interviewer their job post was a ghost job. It was. No offer.',
      'Biggest weakness: says what everyone is thinking. Biggest strength: same.',
      'Asked "what is the real salary?" in round one. There was no round two.',
      'Left a 1 star review of an interview. During the interview.',
      'Entry level, needs 5 years of experience. Pointed this out. Was not thanked.',
    ],
  },
  // Ships an app a day and has not read a line of any of them.
  {
    id: 'vibecoder',
    name: 'Vibecoder',
    role: 'Ships fast, reads none of it',
    about: 'Shipped 40 apps and wrote none of them. Calls the bot "my senior engineer". The bot has not agreed to this.',
    skills: { muscle: 5, brains: 3, charm: 1 },
    traitId: 'ai-pilled',
    bios: [
      'Shipped 6 apps this week. Could not tell you how a single one works.',
      'Has not typed a semicolon since 2024. The bot does the semicolons.',
      'Self-described "cracked engineer". The projects section is one prompt.',
      'Asked a bot to fix the bug. Then asked a second bot to check the first bot.',
      'Wrote this CV in one prompt. The prompt was "make me sound hireable".',
      'Vibes: immaculate. Code: unread. Tests: the users will let us know.',
    ],
  },
  // The job-site thought leader. Great with people, lives for a call.
  {
    id: 'larper',
    name: 'Larper',
    role: 'Incoming CEO, ex-intern',
    about: 'Building in stealth since 2022. Nobody has seen the product, Larper included. Never misses a lanyard or a group photo.',
    skills: { muscle: 1, brains: 3, charm: 5 },
    traitId: 'meetings-enjoyer',
    bios: [
      'Thrilled to announce that I will be thrilled to announce something soon. Agree?',
      'Posts daily on the job site. Today: "What my toaster taught me about teamwork."',
      'Thought leader. 40 followers. 38 are recruiters. One is my mum.',
      'Ends every post with "Agree?". Books a call with anyone who does.',
      'Always happy to hop on a call. Any call. Is there one now?',
      'Humbled to share that my calendar is full. Mostly of calls about my calendar.',
    ],
  },
];
