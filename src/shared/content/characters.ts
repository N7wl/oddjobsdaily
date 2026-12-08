// The cast. Every generated applicant is one of these characters: a job-hunt
// type everybody has met online. A character is a name, a role line (what
// they call themselves) and an `about` line (what everybody else says).
// They are grouped by top skill (muscle = Code, brains = Logic, charm =
// People): the engine deals a character whose group matches the applicant's
// best skill, so Leetcoder always leads with Code and Yapper with People.
//
// The hidden trait is still dealt at random each day and hinted at by the CV
// line, so nothing here may say how a character feels about the 8 post tags
// (startup hours, old code, meetings, the office, remote work, AI, on-call,
// clients). Names are one word, no pronouns in the text, and the three
// regulars (see regulars.ts) are not in this list.
import type { CharacterDef, Skill } from '../types.ts';

export const CHARACTERS: Record<Skill, CharacterDef[]> = {
  muscle: [
    {
      name: 'Leetcoder',
      role: '900 puzzles solved, 0 apps shipped',
      about: 'Can invert a binary tree on a whiteboard, blindfolded. Nobody has ever paid to see it.',
    },
    {
      name: 'Bootcamper',
      role: 'Changed careers 12 weeks ago',
      about: 'Sold phones in spring, full-stack by summer. The certificate is framed. The portfolio is the course project.',
    },
    {
      name: 'Cracked',
      role: 'Cracked, according to Cracked',
      about: 'Types 140 words a minute. Most of the words are wrong, but the speed is real.',
    },
    {
      name: 'Hackathoner',
      role: 'Won 9 hackathons, finished 0 apps',
      about: 'Builds a working demo in 24 hours. The demo stops working at hour 25. So does Hackathoner.',
    },
    {
      name: 'Cloner',
      role: 'Has cloned every app you use',
      about: 'Built the same to-do app in 14 languages. Has still not done the to-dos.',
    },
    {
      name: 'Maintainer',
      role: 'Maintains a library 3 people use',
      about: 'Unpaid, unthanked and proud. Two of the three users have filed complaints.',
    },
    {
      name: 'Dropout',
      role: 'Left uni to build. Build what?',
      about: 'Quit in week 3 because the famous founders did. Now has the same degree as them and none of the companies.',
    },
    {
      name: 'Indiehacker',
      role: 'Makes $4 a month, before tax',
      about: 'Runs 11 apps with 9 users between them. Calls it a portfolio. The bank calls it a hobby.',
    },
    {
      name: 'Gamedev',
      role: 'Making the dream game since 2019',
      about: 'The game has a 40 page story and one grey cube that jumps. To be fair, the cube jumps really well.',
    },
    {
      name: 'Fullstack',
      role: 'Full-stack: can break both ends',
      about: 'Front end, back end and the bit in the middle that nobody owns. Broke all three before lunch.',
    },
    {
      name: 'Speedrunner',
      role: 'Did the 4 year degree in 2',
      about: 'Skipped the tutorials, the prerequisites and most of the sleep. No memory of second year at all.',
    },
    {
      name: 'Selftaught',
      role: 'Learned it all from videos at 2x',
      about: '4,000 hours of videos at double speed. Talks in the accent of whoever was teaching that week.',
    },
    {
      name: 'Tinkerer',
      role: 'Runs a server in the wardrobe',
      about: 'The home lab has 6 machines, 40 blinking lights and one job: hosting a blog about the home lab.',
    },
  ],
  brains: [
    {
      name: 'Quant',
      role: 'Wanted finance, got this lobby',
      about: 'Does mental maths at parties. Has been to one party. Worked out the odds of a second: low.',
    },
    {
      name: 'Doomer',
      role: 'Says the whole market is cooked',
      about: 'Has a chart that proves nobody gets hired ever again. Still applies every morning, just in case.',
    },
    {
      name: 'Overthinker',
      role: 'Still on question 1 of the test',
      about: 'Found 14 edge cases in "what is your name?". Will get back to you on the surname.',
    },
    {
      name: 'Postgrad',
      role: "Did a master's to dodge the market",
      about: 'Took a second degree to wait out the job market. The market waited too.',
    },
    {
      name: 'Academic',
      role: 'Wrote 200 pages on one algorithm',
      about: 'The thesis has 3 readers and one of them is a spell checker. Explains everything from first principles, slowly.',
    },
    {
      name: 'Pedant',
      role: 'Well, technically',
      about: 'Will correct your grammar, your maths and your coffee order. Is right every time, which makes it worse.',
    },
    {
      name: 'Grandmaster',
      role: 'Rated 1400. Plays like 2400 (says)',
      about: 'Treats hiring like an opening to study. Has a prepared line against "tell me about yourself".',
    },
    {
      name: 'Tracker',
      role: '600 applications, one spreadsheet',
      about: 'The sheet has colour codes, a dashboard and a forecast. The forecast is not good.',
    },
    {
      name: 'Olympiad',
      role: 'Peaked at a maths contest, age 16',
      about: 'Won a medal for sums as a teenager and brings it up within 40 seconds. Timer starts now.',
    },
    {
      name: 'Lurker',
      role: 'Read every thread, posted nothing',
      about: 'Knows every salary, every interview question and every horror story. Has never typed a single reply.',
    },
    {
      name: 'Optimizer',
      role: 'Min-maxing the job hunt',
      about: 'Only applies on Tuesdays at 9:04am because a thread said so. Results so far: same as everyone.',
    },
    {
      name: 'Debugger',
      role: 'Found the bug. And 6 new ones.',
      about: 'Finds any bug by staring at it until it confesses. One bug stared back. They do not talk about it.',
    },
    {
      name: 'Planner',
      role: 'Has a 5 year plan, updated hourly',
      about: 'There is a roadmap for the career, the week and this conversation. You are already behind schedule.',
    },
    {
      name: 'Intern',
      role: 'On internship number 6',
      about: 'Six internships, six goodbye cakes, zero return offers. Has heard "we will keep your CV on file" in 4 accents.',
    },
  ],
  charm: [
    {
      name: 'Mogger',
      role: 'Has never read a job description',
      about: 'Has never needed to. Walks in, and the job feels the mog from all the way across the room.',
    },
    {
      name: 'Yapper',
      role: 'Talks for an hour, says nothing',
      about: 'Answers every question with a story. The story has a prequel. Nobody has ever heard an ending.',
    },
    {
      name: 'Glazer',
      role: 'Compliments everything in sight',
      about: 'Called the interviewer\'s lanyard "iconic" and the car park "visionary". Somehow it keeps working.',
    },
    {
      name: 'Networker',
      role: '4,000 connections, has met 6',
      about: "Remembers your name, your dog's name and your manager's name. Has no idea what you actually do.",
    },
    {
      name: 'Nepobaby',
      role: 'Dad knows a guy',
      about: 'Got the last three jobs through a family friend called Uncle Dave. Is here because Uncle Dave retired.',
    },
    {
      name: 'Founder',
      role: 'Founder of a company of one',
      about: 'CEO, CTO and intern of a startup with no product. Gets paid in shares of it.',
    },
    {
      name: 'Influencer',
      role: 'Day in my life as a job seeker',
      about: 'Films a morning routine for 212 followers. Step 1 is coffee. Step 2 is filming step 1 again.',
    },
    {
      name: 'Rizzler',
      role: 'Passed HR, failed the test',
      about: 'Reached the final round on eye contact alone. The technical round does not accept eye contact.',
    },
    {
      name: 'President',
      role: 'President of 4 student clubs',
      about: 'Ran the chess club, the film club and two clubs that only ever met to elect a president.',
    },
    {
      name: 'Ghoster',
      role: 'Will reply to you. Eventually.',
      about: 'Accepted 3 offers and turned up to none. Calls it payback for every recruiter who went quiet.',
    },
    {
      name: 'Jobhopper',
      role: '5 jobs in 4 years, all a great fit',
      about: 'Leaves after exactly 10 months with a farewell post and a pay rise. It is always the same post.',
    },
    {
      name: 'Sigma',
      role: 'Has a quote for every situation',
      about: 'Stares into the distance and calls it strategy. Every quote is from the same person: Sigma.',
    },
    {
      name: 'Namedropper',
      role: 'Once shared a lift with a CEO',
      about: 'Stood next to a famous founder for 9 floors in 2023. It comes up roughly every 9 minutes.',
    },
    {
      name: 'Hustler',
      role: 'Sells a course on getting hired',
      about: 'Unemployed for 14 months, and teaching a $99 course on landing a job in 30 days. Sales: also cooked.',
    },
    {
      name: 'Auramaxxer',
      role: 'Farming aura in the lobby',
      about: 'Sunglasses on, indoors, silent since 9am. Plus 1,000 aura. Minus one interview, which was at 9:30.',
    },
  ],
};
