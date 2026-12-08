// The report card as an email from the client, then a rubber stamp. Pure, so
// it is tested without a screen.
//
// Nothing here decides anything. The engine rolled a whole number 0-99 and
// hired when roll < fit; this module only chooses the email's wording and
// how the stamp wobbles before it comes down on that result.
import { hashString, mulberry32 } from '../../shared/rng.ts';

// ---------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------

/**
 * How the email starts. {names} is who was sent ("A", or "A, B and C"),
 * {client} the company. An opener never says how it went.
 */
export const EMAIL_OPENERS: readonly string[] = [
  'Thank you for your interest in this role at {client}.',
  'Thank you for sending {names} to interview with us.',
  'We appreciate the time {names} took to meet the team.',
  'Thank you for your patience while we reviewed a great many applicants.',
  'We hope this email finds you well. It was a pleasure to meet {names}.',
  'Thanks for applying. We received over 900 applications for this role.',
  'It was great to learn more about {names} and their journey so far.',
  'Thank you for completing every stage of our interview process.',
];

/** The line the email stops on: the stamp finishes the sentence. */
export const EMAIL_CLIFFHANGERS: readonly string[] = [
  'After careful consideration, we have decided to...',
  'The hiring panel met this morning, and its decision is to...',
  'This was not an easy choice. In the end, we chose to...',
  'Having aligned with all stakeholders, we are going to...',
  'We have read the feedback from every round, and we will...',
  'We are writing to let you know that we have decided to...',
  'After much discussion and one long lunch, we have opted to...',
];

/** Who signs for the client: picked per post, so a post always has the same sender. */
export const EMAIL_SENDERS: readonly string[] = [
  'Hiring Team',
  'Talent Team',
  'People Team',
  'Careers (no-reply)',
  'HR (do not reply)',
];

/** The whole body of the email about a post nobody was sent to. */
export const EMAIL_NOBODY = 'This position has now closed. We did not receive an application from your agency.';

const at = (list: readonly string[], index: number): string => list[index % list.length] ?? '';

const fill = (template: string, values: Record<string, string>): string =>
  Object.entries(values).reduce((text, [key, value]) => text.split(`{${key}}`).join(value), template);

export type EmailWording = { opener: string; cliffhanger: string };

/**
 * The wording of the `order`-th report card of a shift (0 for the first card
 * of the day). The day picks where each list starts and every card takes the
 * next entry, so an opener only comes round again after every other opener
 * has been used, and the same for the cliffhangers. The two lists differ in
 * length, so the pairs keep changing too.
 */
export const emailWording = (day: string, order: number, names: string, client: string): EmailWording => {
  const step = Math.max(0, Math.floor(order));
  const opener = at(EMAIL_OPENERS, (hashString(`opener:${day}`) % EMAIL_OPENERS.length) + step);
  const cliffhanger = at(EMAIL_CLIFFHANGERS, (hashString(`cliff:${day}`) % EMAIL_CLIFFHANGERS.length) + step);
  return { opener: fill(opener, { names, client }), cliffhanger };
};

/** "Hearth & Hustle Hiring Team": the From line. */
export const emailSender = (client: string, jobId: string): string =>
  `${client} ${at(EMAIL_SENDERS, hashString(`sender:${jobId}`))}`;

/** The Subject line: the applicants and the job title. */
export const emailSubject = (title: string, names: string | null): string =>
  names === null ? `Position closed: ${title}` : `Re: ${names} for ${title}`;

// ---------------------------------------------------------------------------
// The stamp
// ---------------------------------------------------------------------------

export type StampFace = 'hired' | 'rejected';

/** The stamp showing one face for a while, tilted `tilt` degrees. */
export type StampBeat = { face: StampFace; ms: number; tilt: number };

export type StampSchedule = {
  /** What the hovering stamp shows, in order, before it comes down. */
  beats: StampBeat[];
  /** How long the hover lasts: the beats added up. */
  ms: number;
  /** 0 (a sure thing either way) to 1 (a coin toss). */
  tension: number;
};

/** The shortest a face shows: long enough to read it. */
export const STAMP_MIN_BEAT_MS = 70;

/** How close to a coin toss a fit is: 1 at 50%, 0 at 0% and at 100%. */
export const stampTension = (fit: number): number => {
  const f = Math.max(0, Math.min(100, fit));
  return 1 - Math.abs(f - 50) / 50;
};

/**
 * How the stamp hovers over the email for a fit %. It flips between HIRED and
 * REJECTED and spends about `fit` % of the time on HIRED, so a 90% fit looks
 * safe and a 40% fit does not: the closer to a coin toss, the more flips, the
 * longer the hover and the harder the tilt. At 100% it never shows REJECTED
 * and at 0% never HIRED. `key` (post and applicants) only varies the rhythm.
 *
 * The hover is only the wait: what the stamp says when it comes down is the
 * engine's result and nothing in here.
 */
export const stampSchedule = (fit: number, key: string): StampSchedule => {
  const f = Math.max(0, Math.min(100, Math.round(fit)));
  const tension = stampTension(f);
  const rng = mulberry32(hashString(`stamp:${key}:${f}`));
  const jitter = () => 0.75 + rng() * 0.5;
  const likely: StampFace = f >= 50 ? 'hired' : 'rejected';
  const other: StampFace = likely === 'hired' ? 'rejected' : 'hired';
  const certain = f === 0 || f === 100;
  // An odd number of beats: the hover starts and ends on the likely side.
  const count = certain ? 3 : 3 + 2 * Math.round(tension * 4);
  const total = certain ? 600 : 1000 + 900 * tension;
  const faces = Array.from({ length: count }, (_, i): StampFace => (certain || i % 2 === 0 ? likely : other));
  const weights = faces.map(jitter);
  const share = (face: StampFace): number => (face === 'hired' ? f / 100 : 1 - f / 100);
  const weightOf = (face: StampFace): number =>
    faces.reduce((sum, x, i) => (x === face ? sum + (weights[i] ?? 0) : sum), 0);
  const sums: Record<StampFace, number> = { hired: weightOf('hired'), rejected: weightOf('rejected') };
  // Degrees: a wide stamp tilted far would not fit its row.
  const amp = certain ? 1.5 : 2 + 7 * tension;
  const beats = faces.map((face, i): StampBeat => {
    const part = sums[face] > 0 ? (weights[i] ?? 0) / sums[face] : 0;
    const lean = certain ? (i % 2 === 0 ? -1 : 1) : face === 'hired' ? -1 : 1;
    return {
      face,
      ms: Math.max(STAMP_MIN_BEAT_MS, Math.round(total * share(face) * part)),
      tilt: Math.round(lean * amp * (0.7 + rng() * 0.3) * 10) / 10,
    };
  });
  return { beats, ms: beats.reduce((sum, b) => sum + b.ms, 0), tension };
};

// ---------------------------------------------------------------------------
// The timeline: typing, the pause, the hover
// ---------------------------------------------------------------------------

/** One character of the email, typed. */
export const TYPE_MS = 13;
/** The breath between the opener and the cliffhanger. */
export const PARAGRAPH_MS = 220;
/** The pause on the cliffhanger before the stamp shows up. */
export const CLIFF_MS = 420;

export type EmailFrame = {
  /** Characters typed so far, of the opener, a space and the cliffhanger. */
  typed: number;
  /** The hovering stamp, or null while the email is still being typed. */
  stamp: StampBeat | null;
  /** True once the hover is over: the stamp comes down. */
  done: boolean;
};

/** How many characters the body has: the opener, a space, the cliffhanger. */
export const bodyLength = (wording: EmailWording): number => wording.opener.length + 1 + wording.cliffhanger.length;

/** How long the email takes from the first character to the stamp coming down. */
export const emailMs = (wording: EmailWording, schedule: StampSchedule): number =>
  bodyLength(wording) * TYPE_MS + PARAGRAPH_MS + CLIFF_MS + schedule.ms;

/** What the card shows `elapsed` ms after it came up. */
export const emailFrame = (wording: EmailWording, schedule: StampSchedule, elapsed: number): EmailFrame => {
  const all = bodyLength(wording);
  const first = wording.opener.length + 1;
  const t = Math.max(0, elapsed);
  const openerEnd = first * TYPE_MS;
  if (t < openerEnd) return { typed: Math.floor(t / TYPE_MS), stamp: null, done: false };
  if (t < openerEnd + PARAGRAPH_MS) return { typed: first, stamp: null, done: false };
  const typingEnd = openerEnd + PARAGRAPH_MS + (all - first) * TYPE_MS;
  if (t < typingEnd) {
    return { typed: first + Math.floor((t - openerEnd - PARAGRAPH_MS) / TYPE_MS), stamp: null, done: false };
  }
  if (t < typingEnd + CLIFF_MS) return { typed: all, stamp: null, done: false };
  let left = t - typingEnd - CLIFF_MS;
  for (const beat of schedule.beats) {
    if (left < beat.ms) return { typed: all, stamp: beat, done: false };
    left -= beat.ms;
  }
  return { typed: all, stamp: null, done: true };
};
