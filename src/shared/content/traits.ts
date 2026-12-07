// Hidden traits. One +2 and one -2 trait for each of the 8 post tags.
// `text` shows after the reveal. `feedback` lines are what the client says
// when the applicant comes back rejected: each uses {worker} and makes the
// trait obvious, on any kind of post (so they never assume the post's tags).
import type { TraitDef } from '../types.ts';

export const TRAITS: TraitDef[] = [
  // ---- Fast-paced startup ----
  {
    id: 'startup-sweaty',
    text: 'Ships at 2am, for fun',
    tag: 'startup',
    mod: 2,
    feedback: [
      "{worker} pushed 3 updates to the client's site during the interview. Nobody asked. A flex too far. Rejected.",
      '{worker} asked if weekends are "optional or encouraged". Too sweaty, even for them. Rejected.',
      '{worker} called a 60 hour week "a nice warm-up". Even the founder told {worker} to rest. Rejected.',
    ],
  },
  {
    id: 'startup-balance',
    text: 'Laptop shuts at 5:00pm sharp',
    tag: 'startup',
    mod: -2,
    feedback: [
      '{worker} asked about work-life balance first. The founder has not blinked since. Cooked.',
      'The interview ran until 5:01pm. {worker} was already in the lift. Rejected.',
      '{worker} asked what "fast-paced" means in hours. Nobody had ever counted. Rejected.',
    ],
  },

  // ---- Legacy code ----
  {
    id: 'legacy-whisperer',
    text: 'Loves crusty old code',
    tag: 'legacy',
    mod: 2,
    feedback: [
      '{worker} asked to see the oldest file they had, then called it "beautiful". Rejected, politely.',
      '{worker} said code peaked in 2009 and it has all been mid since. Nobody on the panel agreed. Rejected.',
      '{worker} brought a floppy disk "just in case". There was no slot for it, or for {worker}.',
    ],
  },
  {
    id: 'legacy-rewrite',
    text: 'Wants to rewrite everything',
    tag: 'legacy',
    mod: -2,
    feedback: [
      '{worker} opened the old code and said "who wrote this slop?" The CEO wrote it. Rejected.',
      '{worker} offered to rewrite the whole product by Friday. It took them 11 years. Delulu. Rejected.',
      '{worker} said "just delete it and start again" 4 times. Once was about the company. Rejected.',
    ],
  },

  // ---- Lots of meetings ----
  {
    id: 'meetings-enjoyer',
    text: 'Genuinely loves meetings',
    tag: 'meetings',
    mod: 2,
    feedback: [
      '{worker} booked a follow-up meeting during the interview. Then a pre-meeting for that. Rejected.',
      '{worker} said "let\'s circle back" so often the interview never ended. NPC behaviour. Rejected.',
      '{worker} brought an agenda, a timekeeper and 30 slides. It was a 10 minute phone call. Rejected.',
    ],
  },
  {
    id: 'meetings-allergic',
    text: 'Allergic to meetings',
    tag: 'meetings',
    mod: -2,
    feedback: [
      '{worker} asked if the meeting about meetings could be an email. Instant aura loss. Rejected.',
      '{worker} left after 9 minutes and said "this could have been a message". Rejected.',
      '{worker} joined the call on mute with the camera off and stayed that way. Ghosted, live. Rejected.',
    ],
  },

  // ---- Office 5 days ----
  {
    id: 'office-regular',
    text: 'Loves the office. Yes, really.',
    tag: 'office',
    mod: 2,
    feedback: [
      '{worker} asked to see the desks, the printer and the car park, then gave each a score. Rejected.',
      '{worker} arrived 2 hours early "to feel the commute". Security got nervous. Rejected.',
      '{worker} asked to come in on Saturdays too, just to sit at the desk. Desk-maxxing. Rejected, gently.',
    ],
  },
  {
    id: 'office-badger',
    text: 'Swipes in, gets coffee, goes home',
    tag: 'office',
    mod: -2,
    feedback: [
      '{worker} came in, took a free coffee and left before the first question. Coffee badging, live. Rejected.',
      '{worker} asked how many office days are "really checked". HR is checking now. Rejected.',
      '{worker} called a 4 minute commute "a side quest I\'ll skip". Rejected.',
    ],
  },

  // ---- Fully remote ----
  {
    id: 'remote-hermit',
    text: 'Does their best work alone at home',
    tag: 'remote',
    mod: 2,
    feedback: [
      '{worker} did the whole interview from under a blanket. Cracked answers. Still rejected.',
      '{worker} asked if the team could never meet. Not rarely. Never. Rejected.',
      'Asked "where do you see yourself in 5 years?", {worker} said "at home". Rejected.',
    ],
  },
  {
    id: 'remote-lonely',
    text: 'Gets nothing done at home',
    tag: 'remote',
    mod: -2,
    feedback: [
      '{worker} kept the interviewer on the call for 2 extra hours, "just for company". Rejected.',
      '{worker} said home is too quiet and the fridge is too close. Honest. Rejected.',
      '{worker} asked if someone could sit and watch them work, "for the vibes". Rejected.',
    ],
  },

  // ---- AI-first ----
  {
    id: 'ai-pilled',
    text: 'AI-pilled. Prompts everything.',
    tag: 'ai',
    mod: 2,
    feedback: [
      '{worker} sent an AI to the AI interview. The bots got on great. {worker} is still unemployed.',
      '{worker} asked the AI before answering "what is your name?". It got it right. Still rejected.',
      '{worker} vibe coded the test in 4 minutes, then could not explain one line of it. Rejected.',
    ],
  },
  {
    id: 'ai-skeptic',
    text: 'Trusts no bot. Checks it all twice.',
    tag: 'ai',
    mod: -2,
    feedback: [
      '{worker} did the online test by hand, on paper. Certified human. Also certified slow. Rejected.',
      '{worker} called the company chatbot "slop" out loud. It was the CEO\'s idea. Rejected.',
      '{worker} asked the AI interviewer to prove it was human. It could not. {worker} walked out.',
    ],
  },

  // ---- On-call ----
  {
    id: 'oncall-night-owl',
    text: 'Wide awake at 3am anyway',
    tag: 'oncall',
    mod: 2,
    feedback: [
      '{worker} asked which nights are on-call, then asked for all of them. The panel got worried.',
      '{worker} booked the interview for 3am, "when I\'m locked in". Nobody else came. Rejected.',
      '{worker} said alarms going off at night are "kind of cosy". HR ended the call. Rejected.',
    ],
  },
  {
    id: 'oncall-sleeper',
    text: 'Phone on silent after 6pm',
    tag: 'oncall',
    mod: -2,
    feedback: [
      '{worker} asked "is there on-call?" before saying hello. Then asked again. Rejected.',
      "They rang {worker} with an offer at 6:05pm. Phone on silent. Offer gone by 9am. It's so over.",
      '{worker} said "if it breaks at night, it can stay broken until 9". Fair. Rejected.',
    ],
  },

  // ---- Client-facing ----
  {
    id: 'clients-smooth',
    text: 'Can calm down any angry client',
    tag: 'clients',
    mod: 2,
    feedback: [
      '{worker} got on so well with the receptionist that the interview never started. Rejected.',
      '{worker} was so nice that the panel forgot to ask any questions. Too much aura. No notes, no offer.',
      '{worker} stopped to calm an angry customer in the lobby. Side quest done, interview missed. Rejected.',
    ],
  },
  {
    id: 'clients-blunt',
    text: 'Too honest with clients',
    tag: 'clients',
    mod: -2,
    feedback: [
      '{worker} told the client their app is mid. To their face. Correct, but rejected.',
      'Asked "any questions for us?", {worker} said "why is your website like that?". Rejected.',
      '{worker} heard "the customer is always right" and replied "skill issue". Rejected.',
    ],
  },
];
