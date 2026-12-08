// Dev-only: one fixed, scripted shift for the preview scenes, so every
// screen can be screenshotted with the same people and posts whatever the
// day's content is. Add &live to the preview URL to see the day's real
// generated puzzle instead. Never bundled into the app.
import { CHARACTERS, REGULARS, TRAITS as TRAIT_DEFS } from '../../shared/content';
import { type Strength, needStrength } from '../../shared/content/jargon';
import { generatePuzzle, outcomeFor, solvePerfect } from '../../shared/engine';
import type { Assignment, CharacterDef, Puzzle, Role, ShiftJob, ShiftWorker, Skill, Tag, WorkerStatus } from '../../shared/types';

export const FIXTURE_DAY = '2026-12-08';

type Trait = ShiftWorker['quirk'];

const trait = (id: string, tag: Tag, mod: 2 | -2, text: string, feedback: string): Trait => ({
  id,
  tag,
  mod,
  text,
  feedback,
});

const TRAITS = {
  meetingsMinus: trait(
    'fx-meetings-minus',
    'meetings',
    -2,
    'Thinks every meeting is an email',
    '{worker} asked if the meeting about meetings could be an email. Instant aura loss. Rejected.'
  ),
  meetingsPlus: trait(
    'fx-meetings-plus',
    'meetings',
    2,
    'Lives for a full calendar',
    '{worker} booked a follow-up before the interview ended. Even the client needed a break.'
  ),
  aiPlus: trait(
    'fx-ai-plus',
    'ai',
    2,
    'Ships twice as fast with an AI pair',
    '{worker} let the AI answer every question. The AI was wrong with total confidence.'
  ),
  aiMinus: trait(
    'fx-ai-minus',
    'ai',
    -2,
    'Refuses to touch AI tools',
    '{worker} called the AI assistant "autocomplete with a marketing budget". To its face.'
  ),
  clientsPlus: trait(
    'fx-clients-plus',
    'clients',
    2,
    'Clients trust them on sight',
    '{worker} was so charming the client forgot to ask a single technical question.'
  ),
  legacyMinus: trait(
    'fx-legacy-minus',
    'legacy',
    -2,
    'Says "who wrote this" out loud',
    '{worker} opened the 2009 code and said "who wrote this, it is diabolical". The CEO wrote it.'
  ),
  startupMinus: trait(
    'fx-startup-minus',
    'startup',
    -2,
    'Asks about work-life balance first',
    '{worker} asked the startup founder about work-life balance. He crashed out. Rejected.'
  ),
  startupPlus: trait(
    'fx-startup-plus',
    'startup',
    2,
    'Thrives when everything is on fire',
    '{worker} pitched the founder a better startup mid-interview. He did not take it well.'
  ),
  oncallPlus: trait(
    'fx-oncall-plus',
    'oncall',
    2,
    'Sleeps with the pager, happily',
    '{worker} answered a pager during the interview. It was not their pager.'
  ),
  oncallMinus: trait(
    'fx-oncall-minus',
    'oncall',
    -2,
    'The pager goes in a drawer',
    '{worker} saw "on-call weekends", said "not my canon event" and left mid-interview.'
  ),
  remotePlus: trait(
    'fx-remote-plus',
    'remote',
    2,
    'Does their best work in slippers',
    '{worker} took the video call from bed. The camera was on. Rejected.'
  ),
  remoteMinus: trait(
    'fx-remote-minus',
    'remote',
    -2,
    'Needs an office to function',
    '{worker} asked where the desk was. The job is fully remote. It got awkward fast.'
  ),
  officePlus: trait(
    'fx-office-plus',
    'office',
    2,
    'Loves a commute and a desk plant',
    '{worker} asked for a parking spot before a salary. The office has no car park.'
  ),
};

/** A character from the cast (characters.ts): name, stage, age, role and about line. */
const cast = (name: string): CharacterDef => {
  const found = Object.values(CHARACTERS)
    .flat()
    .find((c) => c.name === name);
  if (!found) throw new Error(`fixtures: no character named ${name}`);
  return found;
};

/**
 * A generated applicant: a character from the cast with scripted skills,
 * trait and CV line, so the scripted moves below play out the same way.
 */
const person = (
  id: string,
  character: string,
  bio: string,
  skills: [number, number, number],
  quirk: Trait
): ShiftWorker => {
  const c = cast(character);
  return {
    id,
    name: c.name,
    role: c.role,
    stage: c.stage,
    age: c.age,
    about: c.about,
    bio,
    skills: { muscle: skills[0], brains: skills[1], charm: skills[2] },
    quirk,
    regular: false,
    status: 'normal',
  };
};

/**
 * A regular exactly as regulars.ts has them: name, role, about, skills and
 * trait. `bio` picks which of their CV lines to show.
 */
const regular = (id: string, bio: number, status: WorkerStatus): ShiftWorker => {
  const reg = REGULARS.find((r) => r.id === id);
  if (!reg) throw new Error(`fixtures: no regular with id ${id}`);
  const def = TRAIT_DEFS.find((t) => t.id === reg.traitId);
  if (!def) throw new Error(`fixtures: no trait with id ${reg.traitId}`);
  return {
    id: reg.id,
    name: reg.name,
    role: reg.role,
    stage: reg.stage,
    age: reg.age,
    about: reg.about,
    bio: reg.bios[bio] ?? reg.bios[0] ?? '',
    skills: { ...reg.skills },
    quirk: trait(def.id, def.tag, def.mod, def.text, def.feedback[0] ?? ''),
    regular: true,
    status,
  };
};

// The regulars: OpenToWork (burnt out) goes on the team post, Vibecoder
// takes the AI post at 9am, and Larper (fired up) one of the QA openings.
const LOBBY: ShiftWorker[] = [
  regular('opentowork', 1, 'burntOut'),
  regular('vibecoder', 0, 'normal'),
  regular('larper', 4, 'firedUp'),
  person(
    'a01',
    'Selftaught',
    "Rewrote my last job's codebase for fun. They asked me to stop.",
    [4, 3, 2],
    TRAITS.legacyMinus
  ),
  person(
    'a02',
    'Debugger',
    'Applied to 800 jobs this month. Locked in. Zero replies. Chat, am I cooked?',
    [1, 4, 4],
    TRAITS.startupMinus
  ),
];

const WALK_INS: ShiftWorker[] = [
  person('a03', 'Maintainer', 'Fixed a production outage from a wedding. Not my wedding.', [4, 4, 1], TRAITS.oncallPlus),
  person('a04', 'Lurker', 'Solved 500 coding puzzles. Has not spoken to a human since March.', [3, 4, 2], TRAITS.remotePlus),
  person('a05', 'Quant', 'Has a favourite meeting room. Has a second favourite meeting room.', [2, 5, 2], TRAITS.remoteMinus),
  person('a06', 'Networker', 'Brings a desk plant to every interview. The plant has references.', [3, 2, 4], TRAITS.officePlus),
  person('a07', 'Fullstack', 'Schedules a sync to plan the sync. Attendance is always perfect.', [5, 2, 2], TRAITS.meetingsPlus),
  person('a08', 'Leetcoder', 'Open to work. Open to anything. Open to the sandwich shop, to be honest.', [4, 3, 2], TRAITS.meetingsMinus),
  person('a09', 'Mogger', 'Once talked a client out of a refund and into an upgrade.', [2, 3, 4], TRAITS.clientsPlus),
  person('a10', 'Intern', 'Writes every line by hand. Calls autocomplete "cheating".', [3, 3, 3], TRAITS.aiMinus),
  person('a11', 'Cracked', 'Self-described "cracked engineer". The projects section is one to-do app.', [4, 2, 3], TRAITS.startupPlus),
  person('a12', 'Overthinker', 'Phone has been on Do Not Disturb since 2019.', [3, 4, 2], TRAITS.oncallMinus),
];

/** Two "What they want" lines per skill and strength, in the vocabulary of content/jargon.ts. */
const WANT_LINES: Record<Skill, Record<Strength, [string, string]>> = {
  muscle: {
    light: ['Some hands-on coding is a plus', 'Basic fixing, when asked nicely'],
    solid: ['Proven track record of shipping', 'Comfortable fixing it twice'],
    heavy: ['Rockstar who ships on day one', 'You build in your sleep'],
  },
  brains: {
    light: ['Basic attention to detail', 'Some analysis now and then'],
    solid: ['Strong analytical skills', 'Confident with numbers'],
    heavy: ['Data-driven self-starter. Top 1% only', 'Obsessed with detail'],
  },
  charm: {
    light: ['A referral is a plus', 'A friend on the team helps'],
    solid: ['Strong internal relationships', 'A proven network'],
    heavy: ['Only if the CEO knows your dad', "Founder's friends only"],
  },
};

/** The lines a fixture post shows for its needs: one per skill, two when it needs a single skill. */
const wantsFor = (needs: Partial<Record<Skill, number>>, team: boolean): string[] => {
  const skills = (['muscle', 'brains', 'charm'] satisfies Skill[]).filter((s) => needs[s] !== undefined);
  return skills.flatMap((s) => {
    const [first, second] = WANT_LINES[s][needStrength(needs[s] ?? 0, team)];
    return skills.length === 1 ? [first, second] : [first];
  });
};

const post = (
  id: string,
  title: string,
  client: string,
  blurb: string,
  role: Role,
  tags: Tag[],
  needs: Partial<Record<Skill, number>>,
  slots: 1 | 2 | 3,
  duration: 1 | 2 | 3,
  pay: number,
  arrives: number,
  patience: number,
  lines: ShiftJob['lines']
): ShiftJob => ({
  id,
  title,
  client,
  blurb,
  wants: wantsFor(needs, slots === 3),
  role,
  tags,
  needs,
  slots,
  team: slots === 3,
  duration,
  pay,
  arrives,
  patience,
  lines,
});

const POSTS: ShiftJob[] = [
  post(
    'j01',
    'Entry-Level Backend Dev',
    'Blorp Systems',
    'Entry level, they said. Needs 5 years with a tool from last year. Must be cracked. Pay is mid.',
    'backend',
    ['legacy'],
    { muscle: 4, brains: 3 },
    1,
    1,
    40,
    0,
    2,
    {
      great: '{worker} read the 2009 code without flinching. Blorp made an offer before lunch.',
      ok: '{worker} got the job, mostly because nobody else stayed past the code tour.',
      missed: 'Blorp Systems reposted the job with "7 years experience" this time.',
    }
  ),
  post(
    'j02',
    'QA Tester (Ghost Job?)',
    'Reposted Weekly Ltd',
    'Posted 14 months ago. Reposted every Monday. Nobody has ever been hired. Be the first.',
    'qa',
    ['meetings', 'office'],
    { brains: 3, charm: 3 },
    2,
    2,
    30,
    0,
    1,
    {
      great: '{worker} is the first hire in 14 months. The team threw a party. In a meeting room.',
      ok: '{worker} got in. HR had to look up how hiring works.',
      missed: 'The post went up again on Monday. Still nobody has ever been hired.',
    }
  ),
  post(
    'j03',
    'Intern: Babysit the AI',
    'Promptly',
    'The AI writes the code. You say "good job" and fix it at night. We call this AI-first.',
    'intern',
    ['ai'],
    { brains: 3 },
    1,
    1,
    20,
    0,
    2,
    {
      great: '{worker} and the AI finish each other\'s sentences. Promptly is thrilled.',
      ok: '{worker} got the internship. The AI wrote the offer letter. It has typos.',
      missed: 'Promptly gave the internship to a second AI. They do not get along.',
    }
  ),
  post(
    'j04',
    'Frontend Dev, "We\'re a Family"',
    'Hearth & Co',
    'We are a family here. Pizza once a quarter. Unlimited time off that nobody has ever taken.',
    'frontend',
    ['startup', 'office'],
    { muscle: 3, charm: 4 },
    1,
    2,
    50,
    1,
    2,
    {
      great: '{worker} was adopted on the spot. There is already a mug with their name on it.',
      ok: '{worker} is in the family now. Slightly distant cousin, but in.',
      missed: 'Hearth & Co hired the founder\'s actual cousin instead.',
    }
  ),
  post(
    'j05',
    'Launch Squad: Ships Friday',
    'Moonshot Labs',
    'Three people, one launch, four days. The pager is shared. So is the blame. Equity is "coming soon".',
    'backend',
    ['startup', 'oncall'],
    { muscle: 10, brains: 9 },
    3,
    2,
    100,
    2,
    2,
    {
      great: '{team} shipped on Thursday. Moonshot Labs does not know what to do with a free Friday.',
      ok: '{team} shipped on Friday at 11:58pm. It counts.',
      missed: 'Moonshot Labs moved the launch to "Q-next". Nobody was surprised.',
    }
  ),
  post(
    'j06',
    'Data Analyst, Dashboard Farm',
    'Chartreuse Analytics',
    'You will build dashboards. Nobody will open them. The dashboards about dashboard usage are the saddest.',
    'data',
    ['remote'],
    { brains: 5 },
    1,
    1,
    40,
    2,
    1,
    {
      great: '{worker} built a dashboard somebody actually opened. A company first.',
      ok: '{worker} got the job. The first dashboard has one viewer: {worker}.',
      missed: 'Chartreuse made a dashboard of unfilled roles. It has one bar.',
    }
  ),
  post(
    'j07',
    'Backend Dev, 7 Interview Rounds',
    'Gauntlet Inc',
    'Round 1 is a vibe check. Round 7 is the CEO\'s dog. The take-home task is our actual product.',
    'backend',
    ['meetings'],
    { muscle: 5 },
    2,
    2,
    50,
    3,
    2,
    {
      great: '{worker} cleared all seven rounds. The dog approved first.',
      ok: '{worker} passed six rounds and the dog abstained. Hired anyway.',
      missed: 'Gauntlet Inc added an eighth round. Still no candidates.',
    }
  ),
  post(
    'j08',
    'Support Engineer (Client Calls)',
    'Ringback',
    'Clients call. You answer. They are never calling to say thanks. Headset provided, patience not.',
    'qa',
    ['clients', 'oncall'],
    { charm: 5 },
    1,
    1,
    40,
    3,
    1,
    {
      great: '{worker} turned an angry call into a five-star review. Ringback framed it.',
      ok: '{worker} survived the test call. The client only hung up once.',
      missed: 'The phones at Ringback are still ringing. Nobody was sent.',
    }
  ),
  post(
    'j09',
    'Intern: Rename All Variables',
    'TidyByte',
    'The old team named everything x, x2 and final_final. You will fix that. All of it. By hand.',
    'intern',
    ['legacy'],
    { muscle: 2, brains: 2 },
    2,
    1,
    20,
    4,
    2,
    {
      great: '{worker} renamed 4,000 variables and enjoyed it. TidyByte is a little worried.',
      ok: '{worker} got the internship. "x2" is now "x_two". Progress.',
      missed: 'final_final is now final_final_v2. TidyByte gave up waiting.',
    }
  ),
  post(
    'j10',
    'Frontend Dev, Pixel Perfect',
    'Nudge Studio',
    'The designer moves a button one pixel a day. You move it back. Fully remote, fully watched.',
    'frontend',
    ['remote', 'ai'],
    { muscle: 4, charm: 2 },
    1,
    1,
    40,
    5,
    1,
    {
      great: '{worker} moved the button one pixel left. The designer cried. Happy tears.',
      ok: '{worker} got the job after a 40 minute debate about one shade of blue.',
      missed: 'The button is still one pixel off. Nudge Studio is not okay.',
    }
  ),
  post(
    'j11',
    'Data Engineer, Pipeline Duty',
    'Sluice',
    'The pipeline breaks at 3am. Always 3am. You will learn to love the pager, or at least fear it less.',
    'data',
    ['oncall'],
    { muscle: 3, brains: 4 },
    1,
    2,
    60,
    5,
    2,
    {
      great: '{worker} fixed the 3am failure at 2:59am. Sluice suspects witchcraft.',
      ok: '{worker} got the job. The pipeline still breaks, but now someone picks up.',
      missed: 'It is 3am. The pipeline is down. Sluice has nobody to call.',
    }
  ),
  post(
    'j12',
    'QA Lead, Finds 41 Bugs',
    'Regress & Sons',
    'Find the bugs. Explain the bugs to people who wrote the bugs. Smile while doing it.',
    'qa',
    ['meetings', 'clients'],
    { brains: 4, charm: 3 },
    1,
    1,
    50,
    6,
    1,
    {
      great: '{worker} found 41 bugs before lunch and nobody cried. Regress & Sons is in awe.',
      ok: '{worker} found the bugs. The bug meeting ran long. Hired anyway.',
      missed: 'Regress & Sons shipped with all 41 bugs. Reviews are in.',
    }
  ),
];

/**
 * How the scripted sends (FIXTURE_MOVES) are meant to end. Hiring is a roll
 * against the fit %, seeded per post, so each post gets the first seed under
 * which the real engine gives these results: the preview never fakes an
 * outcome, it picks its luck. A fate the fit rules out (a rejection at 100%)
 * is left to the engine.
 */
const FATES: Record<string, [string[], 'hired' | 'rejected'][]> = {
  j01: [[['a01'], 'rejected']],
  j02: [
    [['a02'], 'hired'],
    [['larper'], 'hired'],
  ],
  j03: [[['vibecoder'], 'hired']],
  j05: [[['a01', 'a03', 'opentowork'], 'hired']],
  j06: [[['a05'], 'rejected']],
  j07: [
    [['a07'], 'hired'],
    [['a08'], 'rejected'],
  ],
  j09: [
    [['a04'], 'hired'],
    [['a06'], 'hired'],
  ],
  j10: [[['a10'], 'rejected']],
  j11: [[['a05'], 'hired']],
  j12: [[['a09'], 'hired']],
};

const EVERYONE = [...LOBBY, ...WALK_INS];

const fated = (job: ShiftJob): ShiftJob => {
  const fates = (FATES[job.id] ?? []).map(([ids, want]) => ({
    members: ids.flatMap((id) => EVERYONE.filter((w) => w.id === id)),
    want,
  }));
  const possible = fates.filter(({ members, want }) => {
    const { fit } = outcomeFor(members, job);
    return want === 'hired' ? fit > 0 : fit < 100;
  });
  for (let seed = 1; seed < 20_000; seed++) {
    const candidate: ShiftJob = { ...job, roll: seed };
    const fits = possible.every(
      ({ members, want }) => (outcomeFor(members, candidate).rating === 'rejected') === (want === 'rejected')
    );
    if (fits) return candidate;
  }
  return job;
};

const JOBS: ShiftJob[] = POSTS.map(fated);

// ---------------------------------------------------------------------------
// ?stress: every text at the longest the spec allows
// ---------------------------------------------------------------------------

const FILLER = ' and then some more words to fill the line right up to the limit of what the spec allows here';

/** `text` padded with filler words to exactly `n` characters. */
const stretch = (text: string, n: number): string => {
  let out = text.replace(/[.!?]$/, '');
  while (out.length < n) out += FILLER;
  return `${out.slice(0, n - 1).trimEnd()}.`;
};

const LONG_NAMES = [
  'Bartholomew',
  'Oluwaseun',
  'Maximiliana',
  'Christopher',
  'Anastasiya',
  'Konstantin',
  'Guadalupe',
  'Siddhartha',
  'Evangeline',
  'Fitzgerald',
  'Wilhelmina',
  'Montgomery',
  'Bernadette',
  'Cornelius',
  'Seraphina',
];

const stressWorker = (w: ShiftWorker, i: number): ShiftWorker => ({
  ...w,
  name: LONG_NAMES[i % LONG_NAMES.length] ?? w.name,
  role: stretch(w.role, 40).replace(/\.$/, ''),
  about: stretch(w.about ?? '', 120),
  bio: stretch(w.bio, 80),
  quirk: {
    ...w.quirk,
    text: stretch(w.quirk.text, 40).replace(/\.$/, ''),
    feedback: stretch(w.quirk.feedback, 110),
  },
});

const stressJob = (j: ShiftJob): ShiftJob => ({
  ...j,
  title: stretch(j.title, 34).replace(/\.$/, ''),
  client: stretch(j.client, 26).replace(/\.$/, ''),
  blurb: stretch(j.blurb, 140),
  // Three lines, each as long as a line may be.
  wants: [...(j.wants ?? []), 'Some hands-on coding is a plus'].slice(0, 3).map((w) => stretch(w, 64).replace(/\.$/, '')),
  // Tags and needs stay as scripted, so the shift plays out the same way.
  pay: j.team ? 120 : 60,
  lines: {
    great: stretch(j.lines.great, 110),
    ok: stretch(j.lines.ok, 110),
    missed: stretch(j.lines.missed, 110),
  },
});

const perfect = (workers: ShiftWorker[], walkIns: ShiftWorker[], jobs: ShiftJob[]): number => {
  try {
    return solvePerfect(workers, walkIns, jobs);
  } catch {
    return jobs.reduce((sum, j) => sum + (j.team ? j.pay : j.pay * j.slots), 0);
  }
};

/**
 * The preview's shift. It starts from a real generated puzzle, so any field
 * the Puzzle type gains later is already there, and then swaps in the
 * scripted people and posts above.
 */
export const fixturePuzzle = (stress: boolean): Puzzle => {
  const workers = stress ? LOBBY.map(stressWorker) : LOBBY;
  const walkIns = stress ? WALK_INS.map((w, i) => stressWorker(w, i + LOBBY.length)) : WALK_INS;
  const jobs = stress ? JOBS.map(stressJob) : JOBS;
  return {
    ...generatePuzzle(FIXTURE_DAY, { burntOutId: null, firedUpId: null }),
    shiftNumber: stress ? 1024 : 2,
    workers,
    walkIns,
    jobs,
    perfectScore: perfect(workers, walkIns, jobs),
  };
};

/**
 * A scripted shift with a bit of everything: great and close hires, four
 * rejections (so traits get revealed), the team post, a two-person post with
 * one hire and one rejection, posts nobody was sent to, walk-ins most hours
 * and, at the end, an empty queue (an empty seat).
 */
export const FIXTURE_MOVES: Assignment[] = [
  // 9am: Selftaught meets the legacy code (rejected), Vibecoder and the AI
  // (hired), Debugger and Larper take the two QA openings (both hired).
  { jobId: 'j01', workerIds: ['a01'], hour: 0 },
  { jobId: 'j03', workerIds: ['vibecoder'], hour: 0 },
  { jobId: 'j02', workerIds: ['a02', 'larper'], hour: 0 },
  // 11am: the team post with OpenToWork, and Quant goes fully remote
  // (rejected). j04 is left to close.
  { jobId: 'j05', workerIds: ['a01', 'a03', 'opentowork'], hour: 2 },
  { jobId: 'j06', workerIds: ['a05'], hour: 2 },
  // 1pm: Fullstack (hired) and Leetcoder (rejected) share a post; two interns.
  { jobId: 'j07', workerIds: ['a07', 'a08'], hour: 4 },
  { jobId: 'j09', workerIds: ['a04', 'a06'], hour: 4 },
  // 2pm: Intern and the AI tools (rejected), Quant on pipeline duty (hired on a roll).
  { jobId: 'j10', workerIds: ['a10'], hour: 5 },
  { jobId: 'j11', workerIds: ['a05'], hour: 5 },
  // 3pm: Mogger and the clients (hired).
  { jobId: 'j12', workerIds: ['a09'], hour: 6 },
];
