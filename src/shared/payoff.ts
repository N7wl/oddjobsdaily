// The result screen's payoff and the daily hook, as pure functions: the
// review line, the shift's highlights, one community fun fact, the splash
// headline, the app's opening comment and the countdown to the next shift.
// Reads results only: nothing here touches scoring, the roll or the solver.
import type { Grade } from './career.ts';
import { BIG_TECH } from './content/bigTech.ts';
import { OPENING_PROMPTS, REVIEW_LINES, TEASERS } from './content/voice.ts';
import { allApplicants, teamLabel } from './engine.ts';
import { hashString } from './rng.ts';
import type { CommunityStats, JobResult, Puzzle, ShiftJob, ShiftResult, ShiftWorker } from './types.ts';

/** The day picks one line from a list, the same for everyone that day. */
const pickFor = <T>(items: readonly T[], seed: string): T | undefined =>
  items[hashString(seed) % Math.max(1, items.length)];

const fill = (text: string, values: Record<string, string>): string =>
  text.replace(/\{([a-z]+)\}/g, (all, key: string) => values[key] ?? all);

/** Today's performance-review line for a grade. */
export const reviewLine = (grade: Grade, day: string): string =>
  pickFor(REVIEW_LINES[grade], `review:${day}:${grade}`) ?? '';

/** The day's one Big Tech post, if it has one. */
const bigPostOf = (puzzle: Puzzle): ShiftJob | undefined => puzzle.jobs.find((j) => j.tier === 'big');

/**
 * The splash headline: today's Big Tech company (null on a day without one)
 * and a teaser line. Built from the shift's shape only, never from who fits
 * where, so it spoils nothing.
 */
export const dailyHeadline = (puzzle: Puzzle): { company: string | null; teaser: string } => {
  const big = bigPostOf(puzzle);
  const posts = String(puzzle.jobs.length);
  if (big === undefined) {
    return { company: null, teaser: `${posts} posts go up before 5pm. Same shift for everyone.` };
  }
  const line = pickFor(TEASERS, `teaser:${puzzle.day}`) ?? TEASERS[0] ?? '';
  return { company: big.client, teaser: fill(line, { company: big.client, team: BIG_TECH.find((b) => b.name === big.client)?.team ?? big.title, posts }) };
};

/** The app's opening comment on a day's post: a spoiler-free prompt. */
export const openingPrompt = (puzzle: Puzzle): string => {
  const big = bigPostOf(puzzle);
  const usable = big === undefined ? OPENING_PROMPTS.filter((p) => !p.includes('{company}')) : OPENING_PROMPTS;
  const line = pickFor(usable, `prompt:${puzzle.day}`) ?? '';
  return fill(line, { company: big?.client ?? '', n: String(puzzle.shiftNumber) });
};

export type HighlightKind = 'hire' | 'miss' | 'ghosted';

/** One highlight card: who (faces), a title, and the one-line story. */
export type Highlight = {
  kind: HighlightKind;
  /** "Hire of the day", "Worst miss", "Ghosted by Oragle". */
  heading: string;
  workers: ShiftWorker[];
  /** The applicant or team named in the card. */
  name: string;
  /** The post in one line: "Data Wrangler at Oragle". */
  post: string;
  /** The figure on the right: "+$270", "92% fit", "$0". */
  figure: string;
  bigTech: boolean;
};

const postLine = (job: ShiftJob): string => `${job.title} at ${job.client}`;

const hiredOutcome = (o: { rating: string }): boolean => o.rating === 'great' || o.rating === 'ok';

/**
 * Up to three highlights of a shift, in this order:
 * - Hire of the day: the biggest fee landed (the Big Tech post when it hit).
 * - Worst miss: the highest fit that still got rejected (without an email
 *   only when nothing else was), else the best-paid post nobody was sent to.
 * - Ghosted by: a company that never replied (the highest fit ghosted),
 *   unless that same rejection is already the worst miss.
 */
export const highlightsOf = (puzzle: Puzzle, result: ShiftResult): Highlight[] => {
  const people = allApplicants(puzzle);
  const jobOf = (id: string): ShiftJob | undefined => puzzle.jobs.find((j) => j.id === id);
  const who = (ids: readonly string[]): ShiftWorker[] =>
    ids.flatMap((id) => people.filter((w) => w.id === id));
  const out: Highlight[] = [];

  // Hire of the day: a team post's fee is one fee for the whole team.
  type Hire = { jr: JobResult; job: ShiftJob; ids: string[]; fee: number };
  const hires: Hire[] = [];
  for (const jr of result.jobs) {
    const job = jobOf(jr.jobId);
    if (job === undefined) continue;
    if (job.team) {
      if (jr.outcomes.some(hiredOutcome)) hires.push({ jr, job, ids: jr.workerIds, fee: jr.earned });
    } else {
      for (const o of jr.outcomes) if (hiredOutcome(o)) hires.push({ jr, job, ids: [o.workerId], fee: o.earned });
    }
  }
  const big = hires.find((h) => h.job.tier === 'big');
  const best = big ?? [...hires].sort((a, b) => b.fee - a.fee)[0];
  if (best !== undefined) {
    const workers = who(best.ids);
    out.push({
      kind: 'hire',
      heading: 'Hire of the day',
      workers,
      name: teamLabel(workers.map((w) => w.name)),
      post: postLine(best.job),
      figure: `+$${best.fee}`,
      bigTech: best.job.tier === 'big',
    });
  }

  // Rejections, highest fit first (a team's rejection counts once).
  type Reject = { job: ShiftJob; ids: string[]; fit: number; ghosted: boolean };
  const rejects: Reject[] = [];
  for (const jr of result.jobs) {
    const job = jobOf(jr.jobId);
    if (job === undefined) continue;
    const rejected = jr.outcomes.filter((o) => o.rating === 'rejected');
    if (job.team) {
      const first = rejected[0];
      if (first !== undefined) rejects.push({ job, ids: jr.workerIds, fit: first.fit, ghosted: first.ghosted });
    } else {
      for (const o of rejected) rejects.push({ job, ids: [o.workerId], fit: o.fit, ghosted: o.ghosted });
    }
  }
  rejects.sort((a, b) => b.fit - a.fit);
  const ghost = rejects.find((r) => r.ghosted);
  const miss = rejects.find((r) => !r.ghosted);

  if (miss !== undefined) {
    const workers = who(miss.ids);
    out.push({
      kind: 'miss',
      heading: 'Worst miss',
      workers,
      name: teamLabel(workers.map((w) => w.name)),
      post: postLine(miss.job),
      figure: `${miss.fit}% fit`,
      bigTech: miss.job.tier === 'big',
    });
  } else {
    // Nobody rejected (or only ghosted): the best-paid post left empty.
    const empty = result.jobs
      .filter((jr) => jr.workerIds.length === 0)
      .flatMap((jr) => {
        const job = jobOf(jr.jobId);
        return job === undefined ? [] : [job];
      })
      .sort((a, b) => b.pay * (b.team ? 1 : b.slots) - a.pay * (a.team ? 1 : a.slots))[0];
    if (empty !== undefined) {
      out.push({
        kind: 'miss',
        heading: 'Worst miss',
        workers: [],
        name: 'Nobody sent',
        post: postLine(empty),
        figure: `$0 of $${empty.team ? empty.pay : empty.pay * empty.slots}`,
        bigTech: empty.tier === 'big',
      });
    }
  }

  if (ghost !== undefined) {
    const workers = who(ghost.ids);
    out.push({
      kind: 'ghosted',
      heading: `Ghosted by ${ghost.job.client}`,
      workers,
      name: teamLabel(workers.map((w) => w.name)),
      post: ghost.job.title,
      figure: 'No reply',
      bigTech: ghost.job.tier === 'big',
    });
  }
  return out;
};

/**
 * One fun fact from the day's community numbers: the most common choice on
 * the Big Tech post (or on the post the crowd agreed on most). null below
 * `minPlayers` players, or when nothing stands out.
 */
export const funStat = (puzzle: Puzzle, community: CommunityStats | null, minPlayers: number): string | null => {
  if (community === null || community.players < Math.max(1, minPlayers)) return null;
  const people = allApplicants(puzzle);
  const nameOf = (key: string): string =>
    teamLabel(key.split('+').map((id) => people.find((w) => w.id === id)?.name ?? 'someone'));

  type Top = { job: ShiftJob; key: string; count: number };
  const topOf = (job: ShiftJob): Top | null => {
    const picks = community.picks[job.id] ?? {};
    let top: Top | null = null;
    for (const [key, count] of Object.entries(picks)) {
      if (count > 0 && (top === null || count > top.count)) top = { job, key, count };
    }
    return top;
  };
  const big = bigPostOf(puzzle);
  const bigTop = big === undefined ? null : topOf(big);
  const top =
    bigTop ??
    puzzle.jobs
      .map(topOf)
      .filter((t): t is Top => t !== null)
      .sort((a, b) => b.count - a.count)[0] ??
    null;
  if (top === null) return null;
  const pct = Math.min(100, Math.round((100 * top.count) / community.players));
  const where = top.job.tier === 'big' ? top.job.client : `"${top.job.title}"`;
  return top.key === 'missed'
    ? `${pct}% of recruiters sent nobody to ${where}.`
    : `${pct}% of recruiters sent ${nameOf(top.key)} to ${where}.`;
};

/** Milliseconds until the next shift: the next midnight UTC. */
export const msToNextShift = (nowMs: number): number => {
  const day = 24 * 60 * 60 * 1000;
  return day - (((nowMs % day) + day) % day);
};

/** "4h 05m 09s" (or "5m 09s" under an hour) for a countdown. */
export const countdownLabel = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}h ${two(m)}m ${two(s)}s` : `${m}m ${two(s)}s`;
};
