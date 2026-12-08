// The report card as an email from the client, then a rubber stamp. Pure, so
// it is tested without a screen.
//
// Nothing here decides anything. The engine rolled a whole number 0-99 and
// hired when roll < fit; this module only chooses the email's wording and
// when the stamp comes down on that result.
import { hashString } from '../../shared/rng.ts';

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
// The timeline: typing, the pause, then the stamp
// ---------------------------------------------------------------------------

/** One character of the email, typed. */
export const TYPE_MS = 13;
/** The breath between the opener and the cliffhanger. */
export const PARAGRAPH_MS = 220;
/** The pause on the cliffhanger before the stamp comes down. */
export const CLIFF_MS = 420;

export type EmailFrame = {
  /** Characters typed so far, of the opener, a space and the cliffhanger. */
  typed: number;
  /** True once the typing and the pause are over: the stamp comes down, once, on the result. */
  done: boolean;
};

/** How many characters the body has: the opener, a space, the cliffhanger. */
export const bodyLength = (wording: EmailWording): number => wording.opener.length + 1 + wording.cliffhanger.length;

/** How long the email takes from the first character to the stamp coming down. */
export const emailMs = (wording: EmailWording): number => bodyLength(wording) * TYPE_MS + PARAGRAPH_MS + CLIFF_MS;

/** What the card shows `elapsed` ms after it came up. */
export const emailFrame = (wording: EmailWording, elapsed: number): EmailFrame => {
  const all = bodyLength(wording);
  const first = wording.opener.length + 1;
  const t = Math.max(0, elapsed);
  const openerEnd = first * TYPE_MS;
  if (t < openerEnd) return { typed: Math.floor(t / TYPE_MS), done: false };
  if (t < openerEnd + PARAGRAPH_MS) return { typed: first, done: false };
  const typingEnd = openerEnd + PARAGRAPH_MS + (all - first) * TYPE_MS;
  if (t < typingEnd) return { typed: first + Math.floor((t - openerEnd - PARAGRAPH_MS) / TYPE_MS), done: false };
  return { typed: all, done: t >= typingEnd + CLIFF_MS };
};
