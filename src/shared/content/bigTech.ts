// Big Tech posts (tier 'big'): exactly one per shift. One opening at one of
// the five Big Tech companies, judged alone like any normal post, but the bar
// is far higher and the fee is 2.5 to 3 times a normal one.
// The companies are parodies: every name is made up, and no real name, logo,
// slogan, product or person appears anywhere (content.test.ts bans the real
// names outright).
// House style: 7 interview rounds, badge numbers in the hundreds of
// thousands, free snacks, layoffs by email, "we are a family of 180,000".
// Two posts per company, two per role. Role shapes as the normal posts
// (frontend = Code + Nepo, backend = Code + Logic, data = Logic (+ Code),
// qa = Logic + Nepo, intern = anything).
// Needs (each applicant judged alone, fit % rule): one skill at 9-10, or two
// skills at 6-9 adding up to 15-16. A card shows 5 at most in one skill and 8
// over two, so the best applicant in the lobby looks like a 50-56% fit, and a
// trait that helps lifts the day's best to about 67% (45-70% on a typical
// day): a long shot for a big fee, never a sure thing.
// Pay: a normal post averages $42, so 2.5 to 3 times that is $110 or $120.
// Interview: 2 hours (the 7 rounds are quick; nobody reads the feedback).
import type { BigTechDef, JobDef } from '../types.ts';

export const BIG_TECH: BigTechDef[] = [
  {
    id: 'gooble',
    name: 'Gooble',
    team: 'Project Sunset',
    personality: 'Launches a new chat app every spring and shuts it down every autumn. The snacks never get shut down.',
  },
  {
    id: 'macrohard',
    name: 'Macrohard',
    team: 'Project Reboot',
    personality: 'Have you tried turning the company off and on again? Leadership has. Twice this year.',
  },
  {
    id: 'facebork',
    name: 'Facebork',
    team: 'Team Bork Mode',
    personality: 'A family of 180,000. The family knows your birthday, your badge number and what you nearly typed.',
  },
  {
    id: 'netflicks',
    name: 'Netflicks',
    team: 'Project Cliffhanger',
    personality: 'Greenlights your project on Monday. Cancels it after one season, right on the cliffhanger.',
  },
  {
    id: 'amason',
    name: 'Amason',
    team: 'Project Conveyor',
    personality: 'Times your lunch to the second. Layoffs arrive by email, tracked, with next-day delivery.',
  },
];

export const BIG_TECH_POSTS: JobDef[] = [
  {
    id: 'big-gooble-shutdown-forecasts',
    title: 'Data Scientist, Shutdown Forecasts',
    client: 'Gooble',
    blurb:
      'Predict which of our 40 chat apps we shut down next. 7 interview rounds. Round 6 is a riddle about ping pong balls. Free snacks.',
    wants: [
      'World-class data scientist. Top 1% of the top 1%',
      'Must solve the ping pong riddle. Nobody has',
    ],
    role: 'data',
    tags: ['ai'],
    needs: { brains: 9 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great:
        "{worker} cleared all 7 rounds and got badge number 180,001. The first forecast: {worker}'s own project.",
      ok: '{worker} failed the riddle, but round 7 forgot to check. Badge number 180,001. Hired, just about.',
      missed: 'Nobody was sent. All 7 rounds went ahead with an empty chair. The chair got to round 5.',
    },
  },
  {
    id: 'big-gooble-snack-intern',
    title: 'Summer Intern, Snack Wall',
    client: 'Gooble',
    blurb:
      '40,000 people applied to restock the free snack wall and fix its app. 7 interview rounds for a 10 week internship. Aura, if you land it.',
    wants: [
      '10x intern who ships the snack app on day one',
      'Only if someone senior knows your dad',
    ],
    role: 'intern',
    tags: ['office'],
    needs: { muscle: 8, charm: 7 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: "{worker} beat 40,000 people to the snack wall. Badge number 412,306. We're so back.",
      ok: '{worker} got in off the waitlist. The badge says "Visitor" but the snacks are still free. Hired.',
      missed: 'Nobody was sent. 40,000 other people were. The snack wall is fully staffed.',
    },
  },
  {
    id: 'big-macrohard-badge-doors',
    title: 'Backend Engineer, Badge Doors',
    client: 'Macrohard',
    blurb:
      'Our badge numbers passed 400,000 and the doors only count to 399,999. 7 interview rounds. The last one is with the door.',
    wants: [
      'Rockstar who fixes what 400,000 badges broke',
      'Must debug a door that argues back',
    ],
    role: 'backend',
    tags: ['legacy'],
    needs: { muscle: 8, brains: 7 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} taught the doors to count past 400,000. All 7 rounds passed. The door said yes.',
      ok: '{worker} fixed the doors, but they now open for anyone called Dave. Hired. Dave is thrilled.',
      missed: 'Nobody was sent. 12,000 new hires are still outside. The door is not sorry.',
    },
  },
  {
    id: 'big-macrohard-forced-restarts',
    title: 'QA Lead, Forced Restarts',
    client: 'Macrohard',
    blurb:
      'Test that the update restarts every laptop in the middle of a big demo. It must never miss. 7 rounds, a panel of 9, free snacks.',
    wants: [
      'Obsessed with detail. It must never miss a demo',
      'Panel of 9. You must be golf friends with 5 of them',
    ],
    role: 'qa',
    tags: ['meetings'],
    needs: { brains: 7, charm: 8 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} got the restart to land mid-sentence, every time. The panel of 9 stood up. Hired.',
      ok: '{worker} passed 6 rounds of 7. Round 7 restarted itself halfway. Hired, just about.',
      missed: 'Nobody was sent. The update shipped untested. It restarted the CEO during the earnings call.',
    },
  },
  {
    id: 'big-facebork-family-feed',
    title: 'Frontend Dev, Family Feed',
    client: 'Facebork',
    blurb:
      "We are a family of 180,000. Build the feed where the family rates each other's badge photos. 7 interview rounds. Round 4 is a group hug.",
    wants: [
      'Elite builder. 180,000 relatives will file bugs',
      'Hired through the family only. Whose cousin are you?',
    ],
    role: 'frontend',
    tags: ['office'],
    needs: { muscle: 7, charm: 8 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} joined the family of 180,000 as badge number 180,001. The family liked that.',
      ok: '{worker} skipped the group hug and still got in. A family of 180,001 now. Hired, just about.',
      missed: 'Nobody was sent. The family of 180,000 stayed at 180,000. Nobody noticed.',
    },
  },
  {
    id: 'big-facebork-layoff-emails',
    title: 'Data Analyst, Layoff Emails',
    client: 'Facebork',
    blurb:
      'Find the best time to send a layoff email. Current best: 6am on a Friday, from a no-reply address. We are a family of 180,000, for now.',
    wants: [
      'Ninja who ships to 180,000 inboxes at once',
      'World-class analysis of exactly when it hurts least',
    ],
    role: 'data',
    tags: ['remote'],
    needs: { muscle: 6, brains: 9 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} found the perfect time to send a layoff email: never. Leadership loved the chart. Hired.',
      ok: '{worker} got the offer by email at 6am on a Friday and assumed the worst. Hired, though.',
      missed: 'Nobody was sent. The layoff emails still go out at 6am. One went to the CEO.',
    },
  },
  {
    id: 'big-netflicks-skip-button',
    title: 'Frontend Dev, Skip Button',
    client: 'Netflicks',
    blurb:
      'Own the one button 200 million people press every night. 7 interview rounds, each ends on a cliffhanger. Free snacks, mostly popcorn.',
    wants: [
      'Legend who ships to 200 million screens. No bugs',
      "You must have a friend in the writers' room",
    ],
    role: 'frontend',
    tags: ['clients'],
    needs: { muscle: 9, charm: 6 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} shipped the button and 200 million people pressed it. Renewed for a second season.',
      ok: '{worker} got the job. The button skips the ending too. Viewers call it bold. Hired.',
      missed: 'Nobody was sent. The role was cancelled after one season, on a cliffhanger.',
    },
  },
  {
    id: 'big-netflicks-autoplay-countdown',
    title: 'QA Engineer, Autoplay Countdown',
    client: 'Netflicks',
    blurb:
      'Test the 5 second countdown to the next episode. Watch 9 seasons a week to be sure, phone on all night. 7 rounds. No spoilers.',
    wants: [
      'Debugging guru. 9 seasons a week, no blinking',
      'Obsessed with detail down to the last second',
    ],
    role: 'qa',
    tags: ['oncall'],
    needs: { brains: 9 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} watched 9 seasons in a week and found the bug in episode 3. No spoilers. Hired.',
      ok: '{worker} fell asleep in season 4 and still passed all 7 rounds. Hired, just about.',
      missed: 'Nobody was sent. The countdown now starts the next episode before this one ends.',
    },
  },
  {
    id: 'big-amason-checkout',
    title: 'On-Call Engineer, Checkout',
    client: 'Amason',
    blurb:
      'Keep checkout up while 180,000 colleagues watch the graph. If it dips for a minute, you get a meeting. On call every second week.',
    wants: [
      'World-class fixer. The graph must never dip',
      'You deploy in your sleep. On call, you will',
    ],
    role: 'backend',
    tags: ['oncall'],
    needs: { muscle: 9 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} kept checkout up through the big sale and slept anyway. Badge number 633,018. Hired.',
      ok: 'Checkout dipped for 40 seconds. {worker} wrote a 6 page apology. It was well received. Hired.',
      missed: 'Nobody was sent. Checkout went down at midnight. The graph is now a famous graph.',
    },
  },
  {
    id: 'big-amason-box-intern',
    title: 'Intern, Box Size Science',
    client: 'Amason',
    blurb:
      'Pick the box for each order. One pen ships in a box the size of a fridge. Nobody knows why. 7 rounds, free snacks, badge number 708,411.',
    wants: [
      'Elite puzzle solver. Pen, box, fridge: explain',
      'Only if your uncle already works here',
    ],
    role: 'intern',
    tags: ['startup'],
    needs: { brains: 8, charm: 7 },
    slots: 1,
    team: false,
    tier: 'big',
    duration: 2,
    pay: 110,
    lines: {
      great: '{worker} put a pen in a pen-sized box. Nobody had tried. Return offer on day two.',
      ok: '{worker} shipped one sock in two boxes. Still better than before. Hired, just about.',
      missed: 'Nobody was sent. A single pen went out today in a box the size of a fridge.',
    },
  },
];
