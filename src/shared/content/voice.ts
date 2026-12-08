// The game's voice for the payoff: performance-review lines by daily grade,
// the app's opening comment on each day's post, and the splash teaser.
// No spoilers anywhere: nothing here names an applicant, a need or a result.
import type { Grade } from '../career.ts';

/**
 * One line from your manager, by today's grade. At least four a grade; the
 * day picks one (reviewLine), so everyone with the same grade on the same
 * day reads the same line and can quote it in the comments.
 */
export const REVIEW_LINES: Record<Grade, readonly string[]> = {
  S: [
    'Performance review: "Exceeds expectations." HR has asked to study you.',
    'Your manager forwarded your report to the whole floor with the subject line "this".',
    'Leadership wants you on a panel called "How I Did It". You are the only speaker.',
    'Every seat filled with the right human. The recruiting gods are taking notes.',
    'Promotion committee met for four minutes. Three of them were applause.',
  ],
  A: [
    'Performance review: "Strong quarter energy." Your manager used a rocket emoji.',
    'The partners said your name in a meeting. In a good way, this time.',
    'Nearly flawless. One candidate is still writing you a thank-you note.',
    'Your pipeline is described internally as "actually a pipeline".',
    'Solid enough to be quoted in the all-hands. Out of context, but still.',
  ],
  B: [
    'Performance review: "Meets expectations." Your manager means it kindly. Probably.',
    'A respectable shift. Nobody cried in the lobby, mostly.',
    'Good, not legendary. The coffee machine still says hi to you.',
    'You hit your numbers. The numbers did not hit back. Today.',
    'Your manager gave you a thumbs-up in the team chat. Not the animated one, but still.',
  ],
  C: [
    'Performance review: "Room to grow." The room is quite large.',
    'Some placements stuck. Some are already updating their CVs.',
    'Your manager scheduled a "quick sync". There is no such thing.',
    'Half the city got a job. The other half got an email starting "Unfortunately".',
    'Not your worst shift. Your manager has not seen your worst shift yet.',
  ],
  D: [
    'Performance review: "Let us circle back." Forever, possibly.',
    'You have been invited to a mandatory workshop called "Reading CVs, Again".',
    'HR left a printed copy of the job description on your chair. Highlighted.',
    'The lobby is still full. Some of them have started a podcast about you.',
    'Tomorrow is a new shift. That is the nicest thing anyone can say today.',
  ],
};

/**
 * The app's first comment on each day's post: a spoiler-free prompt that
 * gets people talking. Uses {company} (the day's Big Tech company) and
 * {n} (today's shift number).
 */
export const OPENING_PROMPTS: readonly string[] = [
  'Who did you send to {company}? Who got ghosted? Share your shift below.',
  'Shift #{n} is open. Post your report card here and tell us your hire of the day.',
  'Be honest: who did you send to {company}, and did they survive the interview?',
  'Who got ghosted today? Name and shame (the company, not the candidate).',
  'Best hire, worst miss. One of each, below. Go.',
  '{company} is hiring today. Did anyone in this thread actually land it?',
  'Post your grade. S-ranks, explain yourselves. D-ranks, we are here for you.',
  'Which post did you leave empty, and do you regret it? Confess below.',
  'Shift #{n}: whose CV fooled you today? Tell the thread.',
  'Drop your report. Bonus points for the most painful rejection email.',
  'Who is your most trusted applicant today, and who will you never send again?',
  'Recruiters, clock out here. Score, grade, and one hire you are proud of.',
];

/**
 * The splash teaser under the day's headline. {company}, {posts} (how many
 * posts go up today) and {team} (the Big Tech team's codename).
 */
export const TEASERS: readonly string[] = [
  '{company} is hiring today. {posts} posts go up before 5pm.',
  '{company} is hiring today. 7 interview rounds. {posts} posts before 5pm.',
  '{company} has one opening on {team}. {posts} posts today.',
  'Rumour on the floor: {company} is hiring. {posts} posts, one shift, no second chances.',
  '{company} wants one person. The city wants {posts} more. Clock in.',
  '{team} at {company} is interviewing today. Bring your best CV reader.',
];
