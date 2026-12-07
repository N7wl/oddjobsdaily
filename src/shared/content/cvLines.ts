// CV lines shown on an applicant's card. A line with a traitId hints at that
// hidden trait (a careful reader can guess it) without using the tag's own
// words. Lines with traitId null are neutral: funny, and a hint at nothing.
import type { CvLineDef } from '../types.ts';

const hint = (traitId: string, texts: string[]): CvLineDef[] =>
  texts.map((text, i) => ({ id: `cv-${traitId}-${i + 1}`, text, traitId }));

const neutral = (texts: string[]): CvLineDef[] =>
  texts.map((text, i) => ({
    id: `cv-neutral-${String(i + 1).padStart(2, '0')}`,
    text,
    traitId: null,
  }));

export const CV_LINES: CvLineDef[] = [
  ...hint('startup-sweaty', [
    'Built 4 apps this weekend. None of them work. The grind continues tonight.',
    'Sleep is a side quest. Currently locked in on 3 side projects.',
    'Sweaty and proud. Last day off: unknown. Calls 70 hours "a good start".',
  ]),
  ...hint('startup-balance', [
    'Hobbies: evenings, weekends and all 25 days of annual leave.',
    'Laptop closes at 5:00pm. This is not up for discussion.',
    'Left my last job when the "two week sprint" turned 9 months old.',
  ]),
  ...hint('legacy-whisperer', [
    'Still runs a website from 2008. It has a guestbook. It works.',
    'Favourite code is older than I am. Reads old comments like bedtime stories.',
    'Daily laptop is from 2006. Says it "has character". My biggest flex.',
  ]),
  ...hint('legacy-rewrite', [
    'Rewrote my to-do app 6 times. It has one to-do left: rewrite it.',
    'Believes any code older than 2 years is cooked. Mine included.',
    "Only uses tools released this year. Last year's tools are mid.",
  ]),
  ...hint('meetings-enjoyer', [
    'Calendar-maxxing: 90% full, and I love it. Always happy to hop on a quick call.',
    'Runs a weekly sync for my flatmates. 11 agenda points. 3 attendees.',
    'Top skill: "let\'s take this offline". Second skill: booking the follow-up.',
  ]),
  ...hint('meetings-allergic', [
    'Camera off since 2021. Mic off since 2022. Got promoted anyway. Aura.',
    'Turns every "quick call" into a 2 line message. You\'re welcome.',
    'Longest stand-up I ever attended: 4 minutes. Then I sat down.',
  ]),
  ...hint('office-regular', [
    'Owns 5 lanyards. Knows every vending machine code by heart.',
    'Misses the printer queue, the desk plant and small talk by the kettle.',
    'Has a favourite parking spot. Has a backup favourite parking spot.',
  ]),
  ...hint('office-badger', [
    'Coffee badging champion: swipe in at 9:00, coffee at 9:05, home by 9:30.',
    'Hybrid creep survivor. 2 desk days became 4. I became a rumour.',
    'Thinks a 20 minute commute is a second job. An unpaid one.',
  ]),
  ...hint('remote-hermit', [
    'Solved 500 coding puzzles. Has not spoken to a human since March.',
    'Home desk has 3 monitors, 2 cats and zero coworkers. Peak setup.',
    'Locked in means: pyjamas on, door shut, chat status "away".',
  ]),
  ...hint('remote-lonely', [
    'Works best with someone nearby. Anyone. The house plant is not enough.',
    'Worked from the sofa once. Cleaned the whole kitchen instead. Skill issue.',
    'Needs background chatter to think. Basically lives in a cafe.',
  ]),
  ...hint('ai-pilled', [
    'Vibe coded 12 apps this year. Cannot explain how any of them work.',
    'A chatbot wrote this CV. And the cover letter. And this line.',
    'Asks the chatbot what to have for lunch. It has not been wrong yet.',
    'Tokenmaxxing: asked the chatbot 900 questions today. Three were about work.',
  ]),
  ...hint('ai-skeptic', [
    'Writes every line by hand. Yes, every line. No, it is not faster.',
    'Certified human. No bots were used to write this CV, and you can tell.',
    'Reads the bot\'s answer, says "slop", then does it myself in 3 hours.',
  ]),
  ...hint('oncall-night-owl', [
    'Locked in from 1am to 4am. Please do not ask about mornings.',
    'Replies to emails at 3am. Thinks that is a normal time to reply.',
    'Sleeps with the laptop open, just in case something breaks.',
  ]),
  ...hint('oncall-sleeper', [
    'Sleepmaxxing: in bed by 9:30pm, phone in another room. Sleep score: 94.',
    'Do Not Disturb is on from 6pm to 9am. And for most of lunch.',
    'Believes no bug is ever urgent. Has slept through 3 outages to prove it.',
  ]),
  ...hint('clients-smooth', [
    'Once got a 5 star review from a customer who came for a refund.',
    "Remembers every customer's dog's name. Sends the dogs birthday cards.",
    'Can say "great question" 40 times a day and mean it every time.',
  ]),
  ...hint('clients-blunt', [
    'Honest to a fault. References available, but they are still upset.',
    'Told my last customer the truth about their logo. Now open to work.',
    'Feedback style: "respectfully, this is mid". Still working on "respectfully".',
  ]),

  ...neutral([
    "312 applications. 4 online tests. 0 offers. We're so back, any day now.",
    'Open to work. Open to anything. Open to the sandwich shop, ngl.',
    'Online test (OA): 14 of 14 passed. Rejected 3 minutes later.',
    '5 YOE, if group projects count as years of experience. Please say yes.',
    'Proudly entry level since 2022.',
    'Skills: typing fast, spreadsheets and staying calm when ghosted.',
    'Reached the final round 8 times. Offers: 0. Feedback: "not the right fit".',
    "Computer science degree. Mostly used to fix my uncle's wifi.",
    'Rejected by a car wash for lack of car wash experience.',
    'Still waiting on a return offer from an internship I did not get.',
    'In my unemployment era. It is a longer era than planned.',
    'Sent 212 cover letters into the void. Every one starts with "I am excited".',
    'Biggest weakness: I answer this question honestly.',
    'The word "detail-oriented" appears on this CV twice. Twice.',
    'Can start immediately. Could have started in June, ngl.',
    'Not cracked, not cooked. Somewhere in the mid. Hire me anyway.',
    'Ghosted by 3 recruiters and one career coach I was paying.',
    'Has 14 tabs of job posts open. 9 are the same ghost job, reposted.',
    'References: my mum says I am cracked. She does not know what it means.',
    'Rage applied 4 minutes after the post went up. Was applicant number 900.',
    'Did the puzzle grind for 2 years. The interview asked about my hobbies.',
    'Told to be high agency. Emailed the CEO. Now blocked by the CEO.',
    'Doomjobbing again. Just applied to be a lighthouse keeper.',
    'Cover letter opens with "Dear [Company Name]". I stand by it.',
  ]),
];
