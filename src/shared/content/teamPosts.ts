// Team posts: exactly one per shift. Three applicants are sent together and
// judged on their COMBINED skill, so needs run from 9 to 13. All hired or all
// rejected. Hire lines use {team} (every name sent) and may use {worker}
// (the first one picked). The missed line uses neither.
// Pay: one skill at 9-10 pays 80, 11 pays 90, 12-13 pays 100; two skills
// adding up to 18 pay 100, 19 pays 110, 20 or more pays 120.
import type { JobDef } from '../types.ts';

export const TEAM_POSTS: JobDef[] = [
  {
    id: 'team-demo-day',
    title: 'Demo Day Launch Squad',
    client: 'Napkin Sketch Ventures',
    blurb:
      'Three people, one app, 48 hours until the investors arrive. The app is a drawing on a napkin. The pay is equity in the napkin.',
    wants: [
      'Strong builders, between the three of you',
      'Some investor connections are a plus',
    ],
    role: 'frontend',
    tags: ['startup'],
    needs: { muscle: 10, charm: 9 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 2,
    pay: 110,
    lines: {
      great:
        '{team} locked in and turned the napkin into a working app. The investors clapped. All hired.',
      ok: '{team} shipped the app. It crashed once in the demo and {worker} called it a feature. Hired.',
      missed: 'Nobody was sent. The founder showed the investors the napkin.',
    },
  },
  {
    id: 'team-great-migration',
    title: 'The Great Data Migration',
    client: 'Old Guard Mutual',
    blurb:
      'Move 20 years of records to the new system in one weekend, phones on all night. The old system knows. It is not happy.',
    wants: [
      'Solid hands-on coding across the team',
      'Strong data skills. 20 years of it is watching',
    ],
    role: 'backend',
    tags: ['legacy', 'oncall'],
    needs: { muscle: 10, brains: 10 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 3,
    pay: 120,
    lines: {
      great:
        '{team} moved 20 years of data and lost nothing. The old system retired with honours.',
      ok: '{team} moved it all, but every customer is now called "Test". Fixable. All three hired.',
      missed:
        'Nobody was sent. The old system is still in charge. It seems pleased.',
    },
  },
  {
    id: 'team-war-room',
    title: 'War Room: The Site Is Down',
    client: 'Panic Button Ltd',
    blurb:
      'Everything is down. The CEO is typing in all caps. Three of you, one shared screen, no blame. Not yet.',
    wants: [
      'Three rockstars who ship a fix under shouting',
      'As a team, you must deploy first and explain later',
    ],
    role: 'backend',
    tags: ['oncall'],
    needs: { muscle: 12 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 2,
    pay: 100,
    lines: {
      great:
        '{team} got the site back in 40 minutes. The CEO turned off caps lock. All three hired.',
      ok: '{team} fixed it by turning it off and on again. That took 5 hours. Skill issue, but hired.',
      missed:
        'Nobody was sent. The site is still down. The CEO is still typing in caps.',
    },
  },
  {
    id: 'team-ai-task-force',
    title: 'AI Strategy Task Force',
    client: 'Board Said So Group',
    blurb:
      'The board got AI-pilled and said "do AI". Nobody knows what that means. Three of you will find out, in meetings, with slides.',
    wants: [
      'World-class analysis, on slides',
      'Together you must debug what the board meant',
    ],
    role: 'data',
    tags: ['ai', 'meetings'],
    needs: { brains: 12 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 2,
    pay: 100,
    lines: {
      great:
        '{team} wrote an AI plan so clear that even the board understood it. All three hired.',
      ok: '{team} made 90 slides. The plan was on slide 4. The board stopped at slide 3. Hired anyway.',
      missed:
        'Nobody was sent. The AI plan is still just the word "AI" on a whiteboard.',
    },
  },
  {
    id: 'team-client-pitch',
    title: 'Big Client Pitch Team',
    client: 'Firm Grip Partners',
    blurb:
      'A huge client wants a demo on Thursday. Nothing exists yet. Three of you sell it anyway. Delulu? A bit.',
    wants: [
      'Strong relationships with the client, between you',
      'A proven network. Somebody has to get you in the room',
    ],
    role: 'frontend',
    tags: ['clients'],
    needs: { charm: 11 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 2,
    pay: 90,
    lines: {
      great:
        '{team} sold a product that did not exist, then built it by Friday. All three hired.',
      ok: '{team} won the client by promising a feature nobody can build. Hired. Good luck.',
      missed:
        'Nobody was sent. The demo was a blank screen and a long silence.',
    },
  },
  {
    id: 'team-office-move',
    title: 'Office Move Tech Crew',
    client: 'Fourth Floor Holdings',
    blurb:
      'We are moving floors. 200 desks, 400 screens, one lift. It must all work on Monday. Everyone will ask you why it does not.',
    wants: [
      'Some logic between you: 200 desks, one lift',
      'A friend in facilities is a plus',
    ],
    role: 'qa',
    tags: ['office'],
    needs: { brains: 9, charm: 9 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 3,
    pay: 100,
    lines: {
      great:
        '{team} moved 200 desks and every screen worked on Monday. They still complained. Hired.',
      ok: '{team} got 190 desks working. The other 10 people are "hot desking" now. All three hired.',
      missed:
        'Nobody was sent. On Monday, 200 people stood around one working plug.',
    },
  },
  {
    id: 'team-remote-hackathon',
    title: '24 Hour Online Hackathon Team',
    client: 'Hoodie Prize Events',
    blurb:
      'A team of three for a 24 hour online hackathon. You will never meet. First prize is one hoodie and "exposure".',
    wants: [
      'Strong builders who ship without ever meeting',
      'Comfortable coding for 24 hours, as a team',
    ],
    role: 'backend',
    tags: ['remote', 'startup'],
    needs: { muscle: 11 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 2,
    pay: 90,
    lines: {
      great:
        '{team} won the hackathon without ever meeting. The hoodie is being cut in three. All hired.',
      ok: '{team} came second to one student and 5 chatbots. {worker} slept through the demo. All three hired.',
      missed:
        'Nobody was sent. First prize went to one vibe coder and a chatbot.',
    },
  },
  {
    id: 'team-bug-bash',
    title: 'Weekend Bug Bash',
    client: 'Countdown Apps',
    blurb:
      'We launch on Monday. We found 212 bugs on Friday. Three testers, one weekend. Are we cooked? Depends on you.',
    wants: [
      'Solid debugging, 212 times over',
      'A strong eye for detail, shared between three',
    ],
    role: 'qa',
    tags: ['startup'],
    needs: { brains: 10 },
    slots: 3,
    team: true,
    tier: 'normal',
    duration: 2,
    pay: 80,
    lines: {
      great:
        '{team} cleared all 212 bugs by Sunday night. Monday was boring. THE WAR IS OVER. All three hired.',
      ok: '{team} fixed 200 bugs. The last 12 are now called "known issues". All three hired.',
      missed:
        'Nobody was sent. They launched with 212 bugs. Then there were 213.',
    },
  },
];
