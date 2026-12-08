// Normal job posts (team false). Each applicant sent is judged ALONE.
// 12 posts per role. Role shapes: frontend = Code + People, backend = Code +
// Logic, data = Logic (+ Code), qa = Logic + People, intern = low, anything.
// Needs: one skill at 3-6, or two skills at 2-4 each (intern: 2-3).
// Pay follows the needs:
//   one skill:  3 pays 30, 4 pays 40, 5 pays 50, 6 pays 60
//   two skills: adding up to 4 pays 30, 5 pays 40, 6 pays 50, 7 or 8 pays 60
//   intern:     one skill at 3 or two at 2 pays 20, anything more pays 30
// `great` and `ok` are hire lines with {worker}; `ok` is "hired, just about".
// `missed` shows when nobody was sent and uses no placeholder.
import type { JobDef } from '../types.ts';

const FRONTEND: JobDef[] = [
  {
    id: 'frontend-family',
    title: 'Frontend Dev, "We\'re a Family"',
    client: 'Hearth & Hustle',
    blurb:
      "We're a family here, at our desks, five days a week. Pizza once a quarter. Unlimited time off that nobody has ever taken.",
    wants: [
      'Some hands-on coding, between family activities',
      'Knowing a friend on the team is a plus',
    ],
    role: 'frontend',
    tags: ['startup', 'office'],
    needs: { muscle: 3, charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 50,
    lines: {
      great:
        '{worker} got the job and a family nickname on day one. Nobody asked {worker} first.',
      ok: '{worker} got hired, just about. The family "does not do pay rises", but there is a meditation app.',
      missed: 'Nobody was sent. The family ate the quarterly pizza alone.',
    },
  },
  {
    id: 'frontend-button-mover',
    title: 'Senior Button Mover',
    client: 'Beige Systems Ltd',
    blurb:
      'Move the button 2 pixels left. Sit through 3 meetings to approve it. Move it back. All that interview grind, for this.',
    wants: [
      'Proven track record of shipping small changes',
      'Comfortable fixing the same button twice',
    ],
    role: 'frontend',
    tags: ['meetings'],
    needs: { muscle: 4 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} moved the button and survived all 3 meetings. Button Lead by Friday.',
      ok: '{worker} moved it 3 pixels, not 2. A fourth meeting was booked. Skill issue. Hired anyway.',
      missed:
        'Nobody was sent. The button stayed where it was. It looked fine, ngl.',
    },
  },
  {
    id: 'frontend-due-yesterday',
    title: 'Landing Page, Due Yesterday',
    client: 'Three Weeks Left Inc',
    blurb:
      'Launch was yesterday. The page does not exist yet. The founder calls this "a high agency moment". Bring snacks.',
    wants: [
      'Rockstar who ships on day one. Day one was yesterday',
      'You build in your sleep. There will be no sleep',
    ],
    role: 'frontend',
    tags: ['startup'],
    needs: { muscle: 5 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} built the page in one night and got the offer at sunrise. {worker}: "THE WAR IS OVER."',
      ok: '{worker} shipped the page with a typo in the company name. Close enough. Hired.',
      missed:
        'Nobody was sent. The launch is now "tomorrow", as it has been all month. Delulu.',
    },
  },
  {
    id: 'frontend-live-demo',
    title: 'Live Demo Developer',
    client: 'Smile & Spinner Co',
    blurb:
      'Build the screen, then show it to the client while it is still loading. Keep talking. Never look at the spinner.',
    wants: [
      'Basic coding, enough to start the spinner',
      "Strong existing relationships on the client's side",
    ],
    role: 'frontend',
    tags: ['clients'],
    needs: { muscle: 2, charm: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} talked through a 40 second spinner like it was planned. +100 aura. Hired.',
      ok: 'The demo froze twice. {worker} called it "a dramatic pause". Hired, just about.',
      missed:
        'Nobody was sent. The client watched the spinner alone. It is still spinning.',
    },
  },
  {
    id: 'frontend-2009-site',
    title: 'Frontend for a 2009 Website',
    client: 'Cobweb & Sons Online',
    blurb:
      'The site has a visitor counter and a guestbook. The users love it. Do not make it modern. Just make it load.',
    wants: [
      'Confident fixing code older than you are',
      'A friend among the guestbook regulars is a plus',
    ],
    role: 'frontend',
    tags: ['legacy'],
    needs: { muscle: 4, charm: 2 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 50,
    lines: {
      great:
        '{worker} fixed the guestbook and never touched the visitor counter. The fans are thrilled.',
      ok: '{worker} got it loading, but the counter went back to zero. Hired, with a warning.',
      missed:
        'Nobody was sent. The site is still down. The guestbook fans are writing letters.',
    },
  },
  {
    id: 'frontend-ai-chat-box',
    title: 'AI Chat Box Decorator',
    client: 'Sockwell & Toe',
    blurb:
      'Every app needs an AI chat box now. Ours sells socks. The boss is AI-pilled. Add it anyway. Make it sparkle.',
    wants: [
      'Some hands-on building. The AI does the rest',
      'Golf with the boss now and then helps',
    ],
    role: 'frontend',
    tags: ['ai'],
    needs: { muscle: 3, charm: 2 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} made the sock bot sparkle. Sales did not move. The boss loves it. Hired.',
      ok: "{worker} added the chat box. It only talks about shoes. Hired, they'll fix it later.",
      missed:
        'Nobody was sent. The sock shop has no chat box. The customers are somehow fine.',
    },
  },
  {
    id: 'frontend-remote-ui',
    title: 'Remote UI Dev, Camera Optional',
    client: 'Sofa Systems',
    blurb:
      "Fully remote, so 8,000 people applied in 5 days. Nobody on the team has ever met. We think it's going great. Hard to tell.",
    wants: [
      'Experienced at shipping with zero supervision',
      'Reliable commits. That is how we tell you exist',
    ],
    role: 'frontend',
    tags: ['remote'],
    needs: { muscle: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 40,
    lines: {
      great:
        "{worker} got the job by message. Nobody has seen {worker}'s face. Everyone is happy.",
      ok: '{worker} was hired, just about. The wifi cut out during the offer, but it sounded like a yes.',
      missed: 'Nobody was sent. The team did not notice for 3 weeks.',
    },
  },
  {
    id: 'frontend-night-checkout',
    title: 'Checkout Page Night Fixer',
    client: 'Midnight Basket',
    blurb:
      'The pay button breaks at night, when people shop. You fix it at night, when people sleep. Your phone will buzz. A lot.',
    wants: [
      '10x fixer. The other 9x are asleep',
      'Must deploy a hotfix at 3am without typos',
    ],
    role: 'frontend',
    tags: ['oncall'],
    needs: { muscle: 6 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 60,
    lines: {
      great:
        '{worker} fixed the pay button at 3am in 4 minutes flat. Insanely cracked. Hired.',
      ok: '{worker} fixed it by 5am. Some shoppers gave up and went to bed. Mid, but hired.',
      missed:
        'Nobody was sent. The button broke at midnight. Sales that night: zero. Cooked.',
    },
  },
  {
    id: 'frontend-design-review',
    title: 'Design Review Survivor',
    client: 'Bluer Blue Design',
    blurb:
      'You build the page. Then 9 people from the client discuss the shade of blue for an hour. Every day. Bring opinions.',
    wants: [
      'Basic coding. The page is the easy part',
      "It helps if someone on the client's side knows you",
    ],
    role: 'frontend',
    tags: ['meetings', 'clients'],
    needs: { muscle: 2, charm: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} got 9 people to agree on a blue in 20 minutes. Nobody has done that before. Hired.',
      ok: '{worker} picked a blue. Six people called it mid. Hired anyway, the page was due.',
      missed: 'Nobody was sent. The blue debate is now in week 5.',
    },
  },
  {
    id: 'frontend-dashboard-peace',
    title: 'Dashboard Peacemaker',
    client: 'Grumble Freight',
    blurb:
      'Our biggest client has hated their dashboard since 2013. Sit with them. Fix what you can. Nod at the rest.',
    wants: [
      'Some fixing, where the client lets you',
      'Strong relationship with the client. They hold grudges',
    ],
    role: 'frontend',
    tags: ['clients', 'legacy'],
    needs: { muscle: 3, charm: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} fixed the dashboard and the client said "fine". From them, that is a love letter.',
      ok: '{worker} fixed half of it. The client now hates the other half more. Hired, just about.',
      missed:
        'Nobody was sent. The client added the dashboard to their list of enemies.',
    },
  },
  {
    id: 'frontend-vibe-coder',
    title: 'Vibe Coder (Frontend)',
    client: 'Describe It Harder Inc',
    blurb:
      'Describe the screen to the AI. Whatever slop comes out goes live. If users complain, describe it harder. We launch daily.',
    wants: [
      'Strong network. The founder hires from his group chat',
      'A solid referral beats a portfolio',
    ],
    role: 'frontend',
    tags: ['ai', 'startup'],
    needs: { charm: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} described a whole app before lunch and it mostly worked. Hired, starting now.',
      ok: '{worker} vibe coded an app that works. Nobody knows why, including {worker}. Hired.',
      missed:
        "Nobody was sent. The AI shipped something by itself. We're not opening it.",
    },
  },
  {
    id: 'frontend-application-form',
    title: 'Job Application Form Dev',
    client: 'Box Fifteen Ltd',
    blurb:
      'Applicants upload their CV, then type it all again into 14 boxes. Our form is from 2006. Build box 15. It asks for the CV.',
    wants: [
      'Some coding. Mostly boxes',
      'Basic hands-on building, box by box',
    ],
    role: 'frontend',
    tags: ['legacy'],
    needs: { muscle: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 30,
    lines: {
      great:
        '{worker} built box 15, then quietly made the other 14 fill themselves in. A hero. Hired.',
      ok: '{worker} built box 15. It asks for the CV as a photo. Hired anyway.',
      missed:
        'Nobody was sent. Applicants are still typing their CV into 14 boxes. Then into the void.',
    },
  },
];

const BACKEND: JobDef[] = [
  {
    id: 'backend-entry-level',
    title: 'Entry-Level Backend Dev',
    client: 'Moss & Modem',
    blurb:
      'Entry level. Needs 5 years with a tool from last year, two degrees and 3 languages. Must be cracked. Job title: junior.',
    wants: [
      'Proven track record of shipping. For a junior role',
      "Strong analytical skills, two degrees' worth",
    ],
    role: 'backend',
    tags: ['startup'],
    needs: { muscle: 4, brains: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} really was that cracked. 5 years of experience in 1, somehow. Hired as a junior.',
      ok: '{worker} only had 4 of the 5 impossible years. They let it slide. Hired.',
      missed:
        'Nobody was sent. The post is still up and now asks for 6 years. Ghost job behaviour.',
    },
  },
  {
    id: 'backend-seven-rounds',
    title: 'Backend Dev, 7 Interview Rounds',
    client: 'Loop Loop Loop',
    blurb:
      "Round 1 is a chat. Round 3 is an AI that interrupts you. Round 7 is the CEO's dog. The take-home task is our real product.",
    wants: [
      'Some coding, live, while the AI interrupts',
      'Basic puzzles in rounds 2 to 6',
    ],
    role: 'backend',
    tags: ['meetings', 'ai'],
    needs: { muscle: 3, brains: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 50,
    lines: {
      great:
        '{worker} passed all 7 rounds. The dog was the hardest one. Hired.',
      ok: 'The dog was not sure about {worker}. The other 6 rounds said yes. Hired, just about.',
      missed:
        'Nobody was sent. After 7 rounds they picked an "internal candidate". It was the dog.',
    },
  },
  {
    id: 'backend-old-server',
    title: 'Keeper of the Old Server',
    client: 'Dustbyte Insurance',
    blurb:
      'It lives under a desk on floor 2. Nobody knows the password. It runs payroll. Sit next to it and keep it alive.',
    wants: [
      'Comfortable fixing things nobody dares restart',
      'Some debugging without the password helps',
    ],
    role: 'backend',
    tags: ['legacy', 'office'],
    needs: { muscle: 4, brains: 2 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 50,
    lines: {
      great:
        '{worker} found the password on a sticky note from 2011. Payroll is safe. Hired.',
      ok: '{worker} kept the server alive by never touching it. Technically a win. Hired.',
      missed:
        'Nobody was sent. The server made a new noise today. Payroll is nervous.',
    },
  },
  {
    id: 'backend-quiet-nights',
    title: 'On-Call Dev, "Quiet Nights"',
    client: 'Snooze Button Hosting',
    blurb:
      'The alarm rarely goes off, they say. It went off 14 times last night. "Rarely" is pure cope.',
    wants: [
      'Experienced at hotfixes, half awake',
      'Reliable fixer. "Rarely" means every night',
    ],
    role: 'backend',
    tags: ['oncall'],
    needs: { muscle: 4 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} silenced 14 alarms and still said good morning. Hired for life.',
      ok: '{worker} slept through alarm 9 but caught the other 13. Hired, just about.',
      missed:
        'Nobody was sent. The alarm rang all night. The neighbours answered it.',
    },
  },
  {
    id: 'backend-systems-plumber',
    title: 'Remote Systems Plumber',
    client: 'Pipe Dream Hosting',
    blurb:
      'Connect system A to system B from home. Nobody will speak to you for weeks. After 2,000 unanswered applications, you are ready.',
    wants: [
      'Self-directed ninja who ships with zero supervision',
      'You live and breathe code. Nobody will check',
    ],
    role: 'backend',
    tags: ['remote'],
    needs: { muscle: 5 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} joined A to B without a single call. Locked in. The team sent one thumbs up.',
      ok: '{worker} joined A to C by mistake. Oddly, it works better. Hired.',
      missed: "Nobody was sent. A and B still don't talk. Just like the team.",
    },
  },
  {
    id: 'backend-botsitter',
    title: 'Backend Botsitter',
    client: 'Token Furnace AI',
    blurb:
      'The AI writes 4,000 lines a day. You read all of them. When you find a mistake, it says "you\'re absolutely right".',
    wants: [
      'Basic coding. The AI does the typing',
      'Strong eye for detail across 4,000 lines a day',
    ],
    role: 'backend',
    tags: ['ai'],
    needs: { muscle: 2, brains: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} caught 212 AI mistakes on day one. The AI said "great catch" 212 times. Hired.',
      ok: '{worker} is botsitting now. The AI writes faster than {worker} can read. Hired anyway.',
      missed:
        'Nobody was sent. The AI reviewed its own slop and gave it 10 out of 10.',
    },
  },
  {
    id: 'backend-old-bank',
    title: 'Payments Dev at an Old Bank',
    client: 'Dusty Vault Bank',
    blurb:
      'The system is from 1998 and moves real money. If it stops at 3am, your phone rings. Do not sneeze near it.',
    wants: [
      'World-class debugging on a system older than you',
      'Obsessed with detail. One wrong digit is real money',
    ],
    role: 'backend',
    tags: ['legacy', 'oncall'],
    needs: { brains: 5 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 50,
    lines: {
      great:
        '{worker} changed one line and no money vanished. The bank threw a small party.',
      ok: '{worker} changed one line and 4 cents went missing. The bank sighed and hired {worker}.',
      missed:
        'Nobody was sent. The 1998 code keeps running. It will outlive us all.',
    },
  },
  {
    id: 'backend-founding-engineer',
    title: 'Founding Engineer #1',
    client: 'Seedless Ventures',
    blurb:
      'Sweaty people only. You are the whole team. Also support. Also the 3am alarm. Pay: small, plus 0.01% of a dream.',
    wants: [
      'Strong builder who ships the whole product alone',
      'Some 3am debugging, also by you',
    ],
    role: 'backend',
    tags: ['startup', 'oncall'],
    needs: { muscle: 4, brains: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} became the whole tech team in one interview. The founder says "we\'re so back".',
      ok: '{worker} said yes after reading the 0.01% part twice. Hired, just about.',
      missed:
        'Nobody was sent. The founder is now vibe coding the product alone. It shows.',
    },
  },
  {
    id: 'backend-client-desk',
    title: "Fix-It Dev at the Client's Desk",
    client: 'Pointing Finger Group',
    blurb:
      'Sit in the client\'s office, five days a week, and fix what they point at. Week one is an unpaid "trial task". They point a lot.',
    wants: [
      'Some fixing, of whatever they point at',
      'Basic debugging is a plus',
    ],
    role: 'backend',
    tags: ['clients', 'office'],
    needs: { muscle: 3, brains: 2 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} fixed everything the client pointed at, and one thing they only looked at. Hired.',
      ok: '{worker} fixed most of it. The client is still pointing. Hired, just about.',
      missed: 'Nobody was sent. The client is pointing at an empty chair.',
    },
  },
  {
    id: 'backend-remote-ish',
    title: 'Backend Dev, Remote-ish',
    client: 'Circle Back Co',
    blurb:
      'Fully remote! Plus 6 hours of video calls a day. Your kitchen is the meeting room now. Mute button required.',
    wants: [
      'A little coding between calls',
      'Some analysis, ideally while on mute',
    ],
    role: 'backend',
    tags: ['remote', 'meetings'],
    needs: { muscle: 2, brains: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} wrote real code between call 4 and call 5. Nobody knows how. Hired.',
      ok: '{worker} forgot to unmute for a whole hour. Best meeting of the week. Hired.',
      missed: 'Nobody was sent. The 6 hours of calls went ahead anyway.',
    },
  },
  {
    id: 'backend-database-untangler',
    title: 'Database Untangler',
    client: 'Noodle Ledger',
    blurb:
      'One table has 412 columns. Three are named "temp". One is named "DO NOT USE" and everything uses it. Since 2007.',
    wants: [
      'Some hands-on fixes, gently',
      'Proven puzzle solver. 412 columns of it',
    ],
    role: 'backend',
    tags: ['legacy'],
    needs: { muscle: 3, brains: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} untangled 412 columns and kept "DO NOT USE" alive. A legend. Hired.',
      ok: '{worker} deleted one "temp" column and 3 reports broke. Hired anyway. They are desperate.',
      missed: 'Nobody was sent. A fourth "temp" column appeared overnight.',
    },
  },
  {
    id: 'backend-rejection-emails',
    title: 'Rejection Email Engineer',
    client: 'Not The Right Fit Inc',
    blurb:
      'Our bot rejects people at 2am, 3 minutes after they apply. Make it wait until morning, so it looks like someone read the CV.',
    wants: [
      'Some coding. The bot needs a snooze button',
      'Basic logic: 2am is not morning',
    ],
    role: 'backend',
    tags: ['ai'],
    needs: { muscle: 3, brains: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} made the bot wait 2 working days and use first names. It feels human now. Hired.',
      ok: '{worker} fixed the timing, but every email now starts "Dear [First Name]". Hired.',
      missed:
        'Nobody was sent. The bot rejected 400 people before breakfast. One was the CEO.',
    },
  },
];

const DATA: JobDef[] = [
  {
    id: 'data-unread-dashboards',
    title: 'Analyst, Unread Dashboards',
    client: 'Wobble Analytics',
    blurb:
      'Make charts for the Monday meeting. Nobody looks at them. They ask for more charts. Repeat until Friday.',
    wants: [
      'Strong with charts nobody will open',
      'Comfortable with numbers and with being ignored',
    ],
    role: 'data',
    tags: ['meetings'],
    needs: { brains: 4 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} made a chart so clear that someone looked at it. First time since 2022. Hired.',
      ok: '{worker} made 12 charts. One was upside down. Nobody noticed. Hired.',
      missed:
        "Nobody was sent. The Monday meeting stared at last week's chart again.",
    },
  },
  {
    id: 'data-cat-or-not',
    title: 'AI Trainer: Cat or Not Cat',
    client: 'Not Cat Labs',
    blurb:
      'Click "cat" or "not cat" 6,000 times a day, from home, so the AI can feel smart. Degree required. Dogs are a trick question.',
    wants: [
      'Basic pattern spotting: cat, or not cat',
      'Some attention to detail helps. Dogs exist',
    ],
    role: 'data',
    tags: ['ai', 'remote'],
    needs: { brains: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 30,
    lines: {
      great:
        '{worker} labelled 6,000 cats and 2 very odd dogs. The AI feels smarter already. Hired.',
      ok: '{worker} called a loaf of bread a cat. The AI agrees now. Hired, just about.',
      missed:
        'Nobody was sent. The AI thinks everything is a cat. It may be right.',
    },
  },
  {
    id: 'data-spreadsheet-digger',
    title: 'Spreadsheet Archaeologist',
    client: 'Bean Counter & Sons',
    blurb:
      'The whole company runs on one spreadsheet from 2011. It has 84 tabs. If tab 37 breaks, we are cooked. Nobody knows why.',
    wants: [
      'Spreadsheet wizard. All 84 tabs',
      'Must debug formulas written by people long gone',
    ],
    role: 'data',
    tags: ['legacy'],
    needs: { brains: 5 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 50,
    lines: {
      great:
        '{worker} solved tab 37. It was holding up the whole company. Hired, with a raise.',
      ok: '{worker} worked out tabs 1 to 36. Tab 37 stays a mystery. Hired anyway.',
      missed:
        'Nobody was sent. Someone sorted tab 37 by mistake. Payday is now "sometime in spring".',
    },
  },
  {
    id: 'data-growth-chart',
    title: 'Growth Chart Specialist',
    client: 'Up And To The Right Co',
    blurb:
      "The founder says we're so back. The chart disagrees. Fix the chart before Friday's investor call. The axis is flexible.",
    wants: [
      'Confident with numbers that need to look better',
      'Basic coding, to move the axis',
    ],
    role: 'data',
    tags: ['startup'],
    needs: { brains: 4, muscle: 2 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} found real growth in the numbers. No axis tricks needed. The founder is so back.',
      ok: '{worker} made the chart go up by starting it in a bad month. Hired, no questions.',
      missed:
        'Nobody was sent. The chart went down. The founder calls it "a dip with potential".',
    },
  },
  {
    id: 'data-night-watcher',
    title: 'Night Shift Number Watcher',
    client: 'Nightlight Cloud',
    blurb:
      'Watch the numbers all night. If the line goes red, wake up somebody braver. Entry level. Needs 5 years of staying awake.',
    wants: [
      'Basic number watching. Red is bad',
      'Some attention to detail, ideally while awake',
    ],
    role: 'data',
    tags: ['oncall'],
    needs: { brains: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 30,
    lines: {
      great:
        "{worker} saw the red line at 4am and woke the right person. The first reply of {worker}'s job hunt. Hired.",
      ok: '{worker} woke the wrong person, but politely. The line got fixed. Hired.',
      missed:
        'Nobody was sent. The line went red at 4am. Nobody was there to see it.',
    },
  },
  {
    id: 'data-client-reports',
    title: 'Client Reports Analyst',
    client: 'Seasonal Dip Partners',
    blurb:
      'Explain to the client why their sales fell. You may use the word "seasonal". You may not use the word "you".',
    wants: [
      'Some analysis, phrased gently',
      'A little hands-on coding is a plus',
    ],
    role: 'data',
    tags: ['clients'],
    needs: { brains: 3, muscle: 2 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} said "seasonal" 9 times and the client said thank you. Hired at once.',
      ok: '{worker} said "you" once, then quickly said "seasonal". Hired, just about.',
      missed:
        'Nobody was sent. The client drew their own conclusions. With a red pen.',
    },
  },
  {
    id: 'data-ai-in-everything',
    title: 'Data Scientist, AI in Everything',
    client: 'Lukewarm Labs',
    blurb:
      'AI-maxxing: there is AI in the office kettle, the lift, payroll and the interview you are about to have. Come in and see what works.',
    wants: [
      'Data-driven self-starter. Top 1% only',
      'You debug kettles in your sleep',
    ],
    role: 'data',
    tags: ['ai', 'office'],
    needs: { brains: 6 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} proved the kettle AI works and the payroll AI does not. Useful. Hired.',
      ok: '{worker} tested the lift AI and got stuck in it for an hour. Still wrote the report. Hired.',
      missed:
        'Nobody was sent. The kettle now refuses to boil "for safety reasons".',
    },
  },
  {
    id: 'data-survey-counter',
    title: 'Office Survey Counter',
    client: 'Lanyard Group',
    blurb:
      'Count the staff survey answers. By hand. At your desk, in the office. The survey asks if people like the office.',
    wants: [
      'Reliable with numbers. Counting is the whole job',
      'Strong attention to detail, by hand',
    ],
    role: 'data',
    tags: ['office'],
    needs: { brains: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} counted 900 answers. "No" won by a lot. {worker} was hired to keep quiet.',
      ok: '{worker} lost count at 640 and made a brave guess. Hired, just about.',
      missed:
        'Nobody was sent. The survey results were announced as "very positive". Cope.',
    },
  },
  {
    id: 'data-leaky-pipes',
    title: 'Remote Data Engineer',
    client: 'Leaky Pipe Data',
    blurb:
      'Pipes carry the data from A to B. One of them leaks. You fix it from your sofa, usually at 2am on a Sunday.',
    wants: [
      'Some debugging to find the leak',
      'Confident fixing it from a sofa at 2am',
    ],
    role: 'data',
    tags: ['remote', 'oncall'],
    needs: { brains: 3, muscle: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} fixed the leak from the sofa before anyone woke up. Zero calls. Cracked. Hired.',
      ok: '{worker} fixed the leak with tape, more or less. It holds on weekdays. Hired.',
      missed:
        'Nobody was sent. The data is leaking. Someone put a bucket under it.',
    },
  },
  {
    id: 'data-weekly-forecast',
    title: 'Forecast Analyst, Weekly Guess',
    client: 'Maybe Later Labs',
    blurb:
      "Predict the client's sales for next year. Present it in 4 meetings a week. Be wrong in all 4. Keep smiling.",
    wants: [
      'Strong analysis. Being right is optional',
      'Comfortable building the model four times a week',
    ],
    role: 'data',
    tags: ['meetings', 'clients'],
    needs: { brains: 4, muscle: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        "{worker}'s forecast was right two weeks in a row. The client thinks it is magic. Hired.",
      ok: '{worker} was wrong, but the slides were lovely. Hired, just about.',
      missed:
        'Nobody was sent. They flipped a coin for the forecast. It was closer than usual.',
    },
  },
  {
    id: 'data-ghost-job-counter',
    title: 'Ghost Job Counter',
    client: 'Ghost Town Jobs',
    blurb:
      "Count how many job posts on our startup's site are real. Work from home. Our office is not real either.",
    wants: [
      'Basic analysis: real or not real',
      'Some coding to tally them faster',
    ],
    role: 'data',
    tags: ['remote', 'startup'],
    needs: { brains: 3, muscle: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} found 11 real jobs out of 4,000. More than anyone expected. Hired.',
      ok: '{worker} found 9 real jobs and rage applied to all of them. Hired before any could reply.',
      missed:
        'Nobody was sent. The ghost jobs are still up. One was reposted this morning.',
    },
  },
  {
    id: 'data-salary-range',
    title: 'Salary Range Analyst',
    client: 'Competitive Pay Co',
    blurb:
      'Set the pay range on our startup\'s job posts. It must be wide enough to mean nothing. Current favourite: "competitive".',
    wants: [
      'Solid with numbers. "Competitive" is not one',
      'Experienced in analysis that promises nothing',
    ],
    role: 'data',
    tags: ['startup'],
    needs: { brains: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} set a range so wide it fits everyone and promises nothing. The founder loves it.',
      ok: '{worker} wrote a real number by mistake. The founder panicked. Hired, with a warning.',
      missed: 'Nobody was sent. Every job post now says "pay: yes".',
    },
  },
];

const QA: JobDef[] = [
  {
    id: 'qa-ghost-job',
    title: 'QA Tester (Ghost Job?)',
    client: 'Pending Approval Inc',
    blurb:
      'Posted 14 months ago. Reposted every Monday. Nobody has ever been hired. The office desk is ready, though. Dusty, but ready.',
    wants: [
      'Basic attention to detail is welcome',
      'A referral helps. So would a real opening',
    ],
    role: 'qa',
    tags: ['office'],
    needs: { brains: 2, charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 40,
    lines: {
      great:
        "{worker} got hired. For real. The job existed all along. We're so back.",
      ok: '{worker} got the offer after 14 months. It was rescinded, then un-rescinded by lunch. Hired.',
      missed: 'Nobody was sent. The post will be back on Monday. It always is.',
    },
  },
  {
    id: 'qa-ai-output-checker',
    title: 'AI Output Checker',
    client: 'Hallucinate Labs',
    blurb:
      'The AI says all the tests pass. The AI also wrote the tests. Somebody should look into that. You.',
    wants: [
      'Elite debugging. Trust nothing the AI signs off',
      'Obsessed with detail. The AI is not',
    ],
    role: 'qa',
    tags: ['ai'],
    needs: { brains: 5 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} found out the AI was marking its own homework. 61 real bugs. Hired.',
      ok: '{worker} found some bugs. The AI said "you\'re absolutely right" and made new ones. Hired.',
      missed:
        'Nobody was sent. All tests pass. Nothing works. Everyone is calm.',
    },
  },
  {
    id: 'qa-bug-apology',
    title: 'Bug Apology Specialist',
    client: 'Oops & Co',
    blurb:
      'Clients find the bugs. You say sorry, write it down, then say sorry again. A friendly voice is a must.',
    wants: [
      'Strong relationships with clients who are already cross',
      'Comfortable on first-name terms with every complainer',
    ],
    role: 'qa',
    tags: ['clients'],
    needs: { charm: 4 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great: '{worker} said sorry so well that a client sent flowers. Hired.',
      ok: '{worker} said "sorry you feel that way" once. Once. Hired, with coaching.',
      missed: 'Nobody was sent. The clients said sorry to each other.',
    },
  },
  {
    id: 'qa-midnight-release',
    title: 'Friday Midnight Release Tester',
    client: 'Ship First Ltd',
    blurb:
      'We release at midnight every Friday. You test at 11:58pm. If it breaks in the night, you were the last one to touch it.',
    wants: [
      'Proven at debugging with 2 minutes on the clock',
      'Strong logic under pressure. It is always 11:58pm',
    ],
    role: 'qa',
    tags: ['oncall', 'startup'],
    needs: { brains: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} found the big bug at 11:59pm. Launch saved. Weekend saved. Hired.',
      ok: '{worker} found the bug at 12:01am. Close. It was a long Saturday. Hired.',
      missed:
        'Nobody was sent. They shipped at midnight without testing. By 12:04am it was so over.',
    },
  },
  {
    id: 'qa-ancient-app',
    title: 'Tester of the Ancient App',
    client: "Yesterday's Tech",
    blurb:
      'The app is 19 years old. Every bug is "a feature some client relies on". Learn which ones before you report any.',
    wants: [
      'Strong eye for detail. Bug or feature? You decide',
      'It helps to be a friend of the oldest clients',
    ],
    role: 'qa',
    tags: ['legacy', 'clients'],
    needs: { brains: 4, charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} learned which bugs are sacred and reported the rest. The clients are calm. Hired.',
      ok: '{worker} reported a bug that one client loved. One angry call later, still hired.',
      missed: 'Nobody was sent. The bugs turned 20 this year. There was cake.',
    },
  },
  {
    id: 'qa-meeting-checker',
    title: 'Meeting Outcome Checker',
    client: 'Deck & Deck Consulting',
    blurb:
      'Sit in every meeting. Check if anything was decided. Write down: no. Come back and do it again tomorrow.',
    wants: [
      'Some logic, to spot what was not decided',
      'Friends in the room are a plus',
    ],
    role: 'qa',
    tags: ['meetings'],
    needs: { brains: 3, charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} got one real decision out of a 2 hour meeting. High agency. Hired.',
      ok: '{worker} wrote "no decision" 14 times and stayed polite. Hired.',
      missed:
        'Nobody was sent. The meetings went on. Was anything decided? Nobody checked.',
    },
  },
  {
    id: 'qa-remote-game-tester',
    title: 'Remote Game Tester',
    client: 'Grindset Games',
    blurb:
      'Walk into the same wall 400 times and write down what happens. From home. After 1,000 job applications, you know the feeling.',
    wants: [
      'Basic attention to detail. Same wall, 400 times',
      'Some pattern spotting is welcome',
    ],
    role: 'qa',
    tags: ['remote'],
    needs: { brains: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 30,
    lines: {
      great:
        '{worker} walked into the wall 400 times and fell through on try 399. Bug found. Hired.',
      ok: '{worker} got bored at wall 250 and found a bug in the menu instead. Good side quest. Hired.',
      missed:
        'Nobody was sent. Players found the wall bug on day one. They made videos.',
    },
  },
  {
    id: 'qa-first-tester',
    title: "A Startup's First Ever Tester",
    client: 'Crumbwave',
    blurb:
      'We have never tested anything. Users do that for free. Your real job: tell the founder his app has bugs. Gently.',
    wants: [
      "Founder's friends only. He takes bad news badly",
      'Must be someone he knows. His dad would do',
    ],
    role: 'qa',
    tags: ['startup'],
    needs: { charm: 5 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 50,
    lines: {
      great:
        '{worker} told the founder about 80 bugs and he said thanks. That has never happened before.',
      ok: '{worker} told the founder about the bugs. He went for a long walk. Hired when he got back.',
      missed:
        'Nobody was sent. Users are still testing it for free. Their reviews are the bug list.',
    },
  },
  {
    id: 'qa-office-printers',
    title: 'Office Printer Tester',
    client: 'Stapler Dynamics',
    blurb:
      'Print one page from each of our 60 ancient office printers every morning. Report which ones are angry today.',
    wants: [
      'Knowing a friend in facilities is a plus',
      'Some connections on floor 3, for the angry ones',
    ],
    role: 'qa',
    tags: ['office', 'legacy'],
    needs: { charm: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 30,
    lines: {
      great:
        '{worker} got all 60 printers to print on the same day. It may never happen again. Hired.',
      ok: '{worker} got 58 of 60. Printer 12 knows what it did. Hired.',
      missed: 'Nobody was sent. Printer 12 has started printing by itself.',
    },
  },
  {
    id: 'qa-chatbot-manners',
    title: 'Chatbot Manners Tester',
    client: 'Polite Reply AI',
    blurb:
      'Our support bot keeps telling customers "skill issue". It also screens our job applicants. Chat with it all day. Report every rude reply.',
    wants: [
      'Basic logic. More than the bot has',
      'A referral from a current customer is a bonus',
    ],
    role: 'qa',
    tags: ['ai', 'clients'],
    needs: { brains: 2, charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 40,
    lines: {
      great:
        '{worker} taught the bot to say "happy to help". It almost sounds like it means it. Hired.',
      ok: '{worker} got the bot to stop saying "skill issue". Now it says "cope". Progress. Hired.',
      missed:
        'Nobody was sent. The bot told 300 customers to "try harder" today.',
    },
  },
  {
    id: 'qa-sign-off-lead',
    title: 'Sign-Off Lead, Real Pen',
    client: 'Stamp & Seal Software',
    blurb:
      'Nothing ships without 5 meetings and your signature. In the office. On paper. Perks: a pen. The pen is the whole benefits package.',
    wants: [
      'Some attention to detail before you sign',
      "Strong internal relationships. 5 meetings' worth",
    ],
    role: 'qa',
    tags: ['meetings', 'office'],
    needs: { brains: 3, charm: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 60,
    lines: {
      great:
        '{worker} signed off 3 releases in one week. The old record was 1. Hired.',
      ok: '{worker} lost the pen on day one and found it on day five. Nothing shipped. Hired anyway.',
      missed:
        'Nobody was sent. Nothing has shipped since spring. The pen is still in its box.',
    },
  },
  {
    id: 'qa-status-page',
    title: 'Status Page Writer (Nights)',
    client: 'Looking Into It Ltd',
    blurb:
      'When the site breaks at night, you tell customers "we are looking into it". Nobody is looking into it yet. Sound calm.',
    wants: [
      'A little logic, to guess what broke',
      'Solid relationships with our angriest customers',
    ],
    role: 'qa',
    tags: ['oncall', 'clients'],
    needs: { brains: 2, charm: 4 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 50,
    lines: {
      great:
        '{worker} wrote "we are on it" so calmly that customers said thanks. Then woke the team. Hired.',
      ok: '{worker} posted "everything is fine" during a full outage. Cope, but calm cope. Hired.',
      missed:
        'Nobody was sent. The status page said "all good" all night. It was not all good.',
    },
  },
];

const INTERN: JobDef[] = [
  {
    id: 'intern-babysit-ai',
    title: 'Intern: Babysit the AI',
    client: 'Autocomplete & Co',
    blurb:
      'The AI writes the code. You say "good job" and fix it at night when it breaks. We call this being AI-first.',
    wants: [
      'Basic coding, to tidy up after the AI',
      'Some debugging at night is a plus',
    ],
    role: 'intern',
    tags: ['ai', 'oncall'],
    needs: { muscle: 2, brains: 2 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 20,
    lines: {
      great:
        '{worker} fixed all the AI slop and still told it "good job". Hired.',
      ok: '{worker} fixed most of it. The AI took the credit. Hired, just about.',
      missed:
        'Nobody was sent. Nobody told the AI "good job" today. It noticed.',
    },
  },
  {
    id: 'intern-three-jobs',
    title: 'Intern (3 Jobs in 1)',
    client: 'Scrappy & Co',
    blurb:
      'The pay is "exposure". You will do 3 jobs. One is the founder\'s. Requires 2 past internships. Yes, for an internship.',
    wants: [
      'Some hands-on building, across 3 jobs',
      'A friend of the founder is preferred',
    ],
    role: 'intern',
    tags: ['startup'],
    needs: { muscle: 2, charm: 2 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 20,
    lines: {
      great:
        '{worker} did all 3 jobs by Wednesday. Sweaty. The founder took Thursday off. Hired.',
      ok: '{worker} did 2 of the 3 jobs. The founder had to do his own. Hired, just about.',
      missed: 'Nobody was sent. The founder did 3 jobs badly instead of 1.',
    },
  },
  {
    id: 'intern-coffee-calendars',
    title: 'Intern, Coffee and Calendars',
    client: 'Kettle & Cable',
    blurb:
      'Book the rooms. Bring the coffee. Then sit in the meeting and wonder what anyone in this office does all day.',
    wants: [
      'A family friend on the board is a plus',
      'Some connections welcome. Coffee skills assumed',
    ],
    role: 'intern',
    tags: ['office', 'meetings'],
    needs: { charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 20,
    lines: {
      great:
        "{worker} booked every room right and learned everyone's coffee order. Hired at once.",
      ok: '{worker} booked two meetings into one room. They merged. It went better. Hired.',
      missed:
        'Nobody was sent. Nobody booked a room. The meeting happened in a corridor.',
    },
  },
  {
    id: 'intern-who-are-you',
    title: 'Remote Intern (Who Are You?)',
    client: 'Forty Chats Ltd',
    blurb:
      'You get added to 40 group chats and nobody says hello. On day 3, someone asks who you are. Fair question.',
    wants: [
      'Basic logic, to work out what the job is',
      'It helps if anyone here knows you. Nobody will',
    ],
    role: 'intern',
    tags: ['remote'],
    needs: { brains: 2, charm: 2 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 20,
    lines: {
      great:
        '{worker} said hello in all 40 chats and got 6 replies. That beats 2,000 job applications. Hired.',
      ok: '{worker} was hired, just about. Half the team still thinks {worker} is a bot.',
      missed: 'Nobody was sent. The 40 group chats stay as quiet as the void.',
    },
  },
  {
    id: 'intern-old-system',
    title: 'Intern for the Old System',
    client: 'Hand-Me-Down Systems',
    blurb:
      'Nobody else will touch it, so it is yours. "We will train you": the manual is a photo of a whiteboard from 2012. Half is wiped.',
    wants: [
      'Basic coding. The system is older than you',
      'Some puzzle solving. Half the manual is wiped',
    ],
    role: 'intern',
    tags: ['legacy'],
    needs: { muscle: 2, brains: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 30,
    lines: {
      great:
        '{worker} read the whiteboard photo like a treasure map. The old system runs. Hired.',
      ok: '{worker} guessed the wiped half. Mostly right. Hired, just about.',
      missed: "Nobody was sent. The old system is still nobody's. It knows.",
    },
  },
  {
    id: 'intern-support-desk',
    title: 'Support Desk Intern',
    client: 'Hold Music Ltd',
    blurb:
      'Answer the phones, nights included. Every caller is upset. None of it is your fault. There were 3 interview rounds for this. Three.',
    wants: [
      'A friend among the regular callers is a plus',
      'Basic logic, for turning it off and on again',
    ],
    role: 'intern',
    tags: ['clients', 'oncall'],
    needs: { charm: 3, brains: 2 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 30,
    lines: {
      great:
        '{worker} took 50 angry calls and got 3 thank-yous. That is the company record. Hired.',
      ok: '{worker} left one caller on hold for an hour by mistake. They calmed down. Hired.',
      missed:
        'Nobody was sent. The phones rang all day. The hold music has fans now.',
    },
  },
  {
    id: 'intern-weekend-cover',
    title: 'Weekend Cover Intern',
    client: 'Owl Shift Hosting',
    blurb:
      'The whole team is at a wedding this weekend. You get the alarm phone and one page of notes. The notes say "good luck".',
    wants: [
      'Some debugging, alone, from one page of notes',
      'Basic logic helps. So does luck',
    ],
    role: 'intern',
    tags: ['oncall'],
    needs: { brains: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 20,
    lines: {
      great:
        '{worker} got 6 alarms, fixed 5 and wisely left 1 alone. The team danced all night. Hired.',
      ok: '{worker} rang the team once, during the first dance. It was needed. Hired, just about.',
      missed: 'Nobody was sent. The alarm phone rang all through the speeches.',
    },
  },
  {
    id: 'intern-return-offer',
    title: 'Intern, Return Offer "Likely"',
    client: 'Vaguely Inc',
    blurb:
      'Come to the office five days a week for 12 weeks. The return offer is "being discussed". It has been since 2023.',
    wants: [
      'Basic coding. Nobody will look at it',
      'An uncle in management helps with the return offer',
    ],
    role: 'intern',
    tags: ['office'],
    needs: { muscle: 2, charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 2,
    pay: 30,
    lines: {
      great:
        '{worker} got the internship and a "we\'ll see" about the return offer. That is the best case.',
      ok: '{worker} got in, just about. The return offer is still "being discussed".',
      missed:
        "Nobody was sent. The return offer went to a director's godson, who never interned.",
    },
  },
  {
    id: 'intern-prompt',
    title: 'Prompt Intern',
    client: 'Please & Thank You AI',
    blurb:
      'From your sofa, type nice things to the AI until it does the task. Say please. We count how often you say please.',
    wants: [
      'Some logic, to tell when the AI is bluffing',
      'A referral is preferred. Say please to them too',
    ],
    role: 'intern',
    tags: ['ai', 'remote'],
    needs: { brains: 2, charm: 3 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 30,
    lines: {
      great:
        '{worker} said please 400 times and the AI did everything. Manners-maxxing works. Hired.',
      ok: '{worker} forgot to say thank you once. The AI sulked for an hour. Hired anyway.',
      missed:
        'Nobody was sent. Nobody said please. The AI did nothing all day.',
    },
  },
  {
    id: 'intern-meeting-notes',
    title: 'Meeting Notes Intern',
    client: 'Sync & Sync Again',
    blurb:
      'Join 9 video calls a day from home and write down what was said. Spoiler: it was "let\'s circle back".',
    wants: [
      'Basic attention to detail, 9 calls a day',
      'A friend on any of the calls is a bonus',
    ],
    role: 'intern',
    tags: ['meetings', 'remote'],
    needs: { brains: 2, charm: 2 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 20,
    lines: {
      great:
        '{worker} turned 9 calls into 3 lines of notes. The team even read them. Hired.',
      ok: '{worker} wrote "circle back" 61 times. Accurate. Hired, just about.',
      missed:
        'Nobody was sent. Nobody took notes. Nobody remembers the 9 calls.',
    },
  },
  {
    id: 'intern-human-scanner',
    title: 'Intern, You Are the Scanner',
    client: 'Tall Pile Paperworks',
    blurb:
      "Type 3,000 paper forms into the office computer. The scanner broke in 2016. You are the scanner now. Master's degree preferred.",
    wants: [
      "Basic keyboard skills. 3,000 forms' worth",
      'Some attention to detail. Forms have many boxes',
    ],
    role: 'intern',
    tags: ['legacy', 'office'],
    needs: { muscle: 2, brains: 2 },
    slots: 1,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 20,
    lines: {
      great:
        '{worker} typed 3,000 forms with 2 typos. Better than the scanner ever was. Hired.',
      ok: '{worker} typed 2,400 forms and hid the rest in a drawer. Hired, just about.',
      missed:
        'Nobody was sent. The paper pile got taller. It has its own desk now.',
    },
  },
  {
    id: 'intern-stand-up-timer',
    title: 'Stand-Up Timer Intern',
    client: 'Just One More Thing Co',
    blurb:
      'Our remote team has a daily "quick stand-up" on video. It runs 55 minutes. Hold the timer. Cough at "one more thing".',
    wants: [
      'Some networking with whoever says "one more thing"',
      'A friend on the team is nice to have',
    ],
    role: 'intern',
    tags: ['meetings', 'remote'],
    needs: { charm: 3 },
    slots: 2,
    team: false,
    tier: 'normal',
    duration: 1,
    pay: 20,
    lines: {
      great:
        '{worker} got the stand-up down to 12 minutes with one firm cough. Hired at once.',
      ok: '{worker} got it down to 40 minutes, then joined the chat about the weekend. Hired.',
      missed:
        "Nobody was sent. Today's stand-up is still going. Some people have sat down.",
    },
  },
];

export const POSTS: JobDef[] = [
  ...FRONTEND,
  ...BACKEND,
  ...DATA,
  ...QA,
  ...INTERN,
];
