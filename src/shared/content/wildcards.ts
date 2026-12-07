import type { ScoringMove, WildcardDef, WildcardMove } from '../types.ts';

// The daily wildcards, kept apart from the ten regulars. One of them joins
// every shift as its fifth worker, the same one for every player, chosen
// from the date alone (engine dealWildcard). Skills are 1-5 and total 8 or
// 9; the quirk is +2 or -2 like any worker's. Each has one move it can use
// once per shift.
export const WILDCARDS: WildcardDef[] = [
  {
    id: 'mogger',
    name: 'Mogger',
    role: 'Gym regular',
    bio: "Has never read a job description and has never needed to. He walks in, and it feels the mog from all the way across to the point where it's just cleared automatically.",
    skills: { muscle: 3, brains: 1, charm: 5 },
    quirk: { text: 'Loves a crowd. The crowd loves him back.', tag: 'crowds', mod: 2 },
    move: 'mog',
  },
  {
    id: 'opentowork',
    name: 'Open To Work',
    role: 'Computer science graduate',
    bio: 'Sent 500 applications. Got 499 automated rejections and is still waiting to hear back on the last one. Knows the requirements of every job ever posted, and will tell you the market is cooked while doing yours.',
    skills: { muscle: 3, brains: 5, charm: 1 },
    quirk: { text: 'Great with tech. It is the only thing he trained for.', tag: 'tech', mod: 2 },
    move: 'requirements',
  },
  {
    id: 'larper',
    name: 'Larper',
    role: 'Incoming CEO, ex-intern',
    bio: 'Building in stealth since 2022. Nobody has seen the product, including him. Never misses an event, a lanyard or a group photo. Agree?',
    skills: { muscle: 2, brains: 1, charm: 5 },
    quirk: { text: 'Says he works in tech. Has never opened a terminal.', tag: 'tech', mod: -2 },
    move: 'announce',
  },
];

/**
 * What each move is called and what it does, in plain words. `name` is the
 * move's name; `does` is the one sentence that explains it (the start of
 * shift card and the worker card); `button` is the ticket button.
 */
export const MOVES: Record<WildcardMove, { name: string; does: string; button: string }> = {
  mog: {
    name: 'Mog',
    does: 'Once a shift, send Mogger alone to any job and pick Mog: the job counts as great and pays in full, whatever it needs.',
    button: 'Mog it',
  },
  announce: {
    name: 'Thrilled to announce',
    does: 'Once a shift, announce a job Larper is on: if it goes great it pays double, and if not it pays nothing.',
    button: 'Announce it',
  },
  requirements: {
    name: 'Read the requirements',
    does: "Once a shift, show one open job's hidden needs and tags, without sending Open To Work.",
    button: 'Read the requirements',
  },
};

/** Shown above the needs and tags once Open To Work has read a ticket. */
export const REQUIREMENTS_LINE = 'Entry level. Needs 5 years of experience.';

/**
 * Outcome lines for a job a scoring move was used on, in place of the job's
 * own line. {job} is the job's title. A mogged job gets one of MOG_LINES,
 * picked from the job id.
 */
export const MOG_LINES: readonly string[] = [
  '{job} felt the mog from all the way across town and cleared itself.',
  'Mogger walked in. {job} did not wait to be asked.',
  'Nobody saw what Mogger did. The job is done and the client is still staring.',
];

export const ANNOUNCE_LINES: Record<'great' | 'flop', string> = {
  great: 'Thrilled to announce that {job} is done. Here is what it taught me about leadership.',
  flop: 'Humbled to share that {job} did not work out. Failure is just success in stealth. Agree?',
};

/** True for the moves that change the score (stored on an assignment). */
export const isScoringMove = (move: unknown): move is ScoringMove =>
  move === 'mog' || move === 'announce';
