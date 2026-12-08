// Big Tech posts on screen: which post is one, and the company behind it.
import { BIG_TECH } from '../../shared/content/bigTech.ts';
import type { BigTechDef, JobDef, JobResult, ShiftJob } from '../../shared/types.ts';

/** The tag every Big Tech post wears. */
export const BIG_TECH_TAG = 'Big Tech';

export const isBigTech = (job: Pick<JobDef, 'tier'>): boolean => job.tier === 'big';

/** The Big Tech company behind a post, or null on any other post. */
export const companyOf = (job: Pick<JobDef, 'tier' | 'client'>): BigTechDef | null =>
  isBigTech(job) ? (BIG_TECH.find((b) => b.name === job.client) ?? null) : null;

/**
 * The Big Tech line of the result screen: what became of the day's one long
 * shot. `names` are the people sent, joined. null when the day has no Big
 * Tech post (a day stored before they existed).
 */
export const bigTechVerdict = (
  job: ShiftJob | undefined,
  result: JobResult | undefined,
  names: string
): { landed: boolean; text: string } | null => {
  if (job === undefined || !isBigTech(job)) return null;
  if (result === undefined || result.outcomes.length === 0) {
    return { landed: false, text: `${job.client} never heard from you. Nobody was sent.` };
  }
  const hired = result.outcomes.some((o) => o.rating === 'great' || o.rating === 'ok');
  return hired
    ? { landed: true, text: `${names} landed ${job.client}. +$${result.earned}.` }
    : { landed: false, text: `${job.client} passed on ${names}. $0 of $${job.pay}.` };
};
