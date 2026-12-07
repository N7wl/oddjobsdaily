import { navigateTo, showToast } from '@devvit/web/client';
import { type CSSProperties, useEffect, useState } from 'react';
import { teamKey, teamLabel, teamSkills } from '../../shared/engine';
import type {
  CommunityStats,
  JobResult,
  Puzzle,
  Skill,
} from '../../shared/types';
import { useCountUp, useReducedMotion } from '../hooks/useMotion';
import type { Archive, ResultView } from '../hooks/useShift';
import { postShare } from '../lib/api';
import { savedPeek } from '../lib/storage';
import { wildcardSummary } from '../lib/wildcard';
import { MIN_PLAYERS_FOR_PICKS, hourLabel, money, percentOf, shortDay } from '../lib/format';
import { NeedBars } from './NeedBars';
import { RatingStamp } from './RatingStamp';
import { STAR_GAP_MS, Stars } from './Stars';
import { WorkerPortrait } from './WorkerPortrait';

type ResultScreenProps = {
  puzzle: Puzzle;
  view: ResultView;
  /** Set on an old day's post: no streak, and a way to today's post. */
  archive: Archive | null;
  /** Refetches community stats; resolves false when it failed. */
  onRefresh: () => Promise<boolean>;
};

type ShareState = 'idle' | 'pending' | 'done';

// The clock-out intro: the score counts up from $0, the stars stamp in one
// by one, then everything else fades in. A tap anywhere skips to the end.
const SCORE_COUNT_MS = 900;
const STAMP_MS = 240;
const FADE_MS = 300;

/** When the rest of the screen starts fading in, for `stars` filled stars. */
const restAt = (stars: number): number =>
  SCORE_COUNT_MS + Math.max(0, stars - 1) * STAR_GAP_MS + (stars > 0 ? STAMP_MS : 0);

const pickLine = (
  community: CommunityStats | null,
  job: JobResult
): string | null => {
  // Below a handful of players a percentage says more about chance than the crowd.
  if (!community || community.players < MIN_PLAYERS_FOR_PICKS) return null;
  const missed = job.workerIds.length === 0;
  const key = missed ? 'missed' : teamKey(job.workerIds);
  const count = community.picks[job.jobId]?.[key] ?? 0;
  const pct = Math.min(100, percentOf(count, community.players));
  return missed ? `${pct}% also missed it` : `${pct}% sent the same team`;
};

const jobsCount = (n: number): string => (n === 1 ? '1 job' : `${n} jobs`);

/**
 * Rule 8 team skill of the team that was sent (zeros when missed), from the
 * engine. null when the result names a job or worker this puzzle lacks.
 */
const teamHad = (
  puzzle: Puzzle,
  jr: JobResult
): Record<Skill, number> | null => {
  try {
    return teamSkills(puzzle, jr.workerIds, jr.jobId);
  } catch {
    return null;
  }
};

type ResultRowProps = {
  puzzle: Puzzle;
  jr: JobResult;
  first: boolean;
  picked: string | null;
};

/**
 * One job on the timesheet: stamp, title, pay and team in a row that opens
 * to show the outcome line and the reveal (rule 16). The first row starts
 * open.
 */
const ResultRow = ({ puzzle, jr, first, picked }: ResultRowProps) => {
  const [open, setOpen] = useState(first);
  const job = puzzle.jobs.find((j) => j.id === jr.jobId);
  const team = jr.workerIds.flatMap((id) => puzzle.workers.filter((w) => w.id === id));
  const who = team.length > 0 ? teamLabel(team.map((w) => w.name)) : null;
  const had = teamHad(puzzle, jr);
  const panelId = `reveal-${jr.jobId}`;
  return (
    <li className={first ? '' : 'sheet-row'}>
      <button
        type="button"
        className="result-row"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="w-[100px] shrink-0">
          <RatingStamp rating={jr.rating} variant="stamp" move={jr.move} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="text-[14px] leading-[18px] font-bold">{job?.title ?? 'Odd job'}</span>
          {team.length > 0 ? (
            <span className="flex -space-x-[5px]" aria-hidden="true">
              {team.map((w) => (
                <span key={w.id} className="mini-portrait">
                  <WorkerPortrait workerId={w.id} size={20} />
                </span>
              ))}
            </span>
          ) : (
            <span className="label text-ink-soft">Nobody sent</span>
          )}
          <span className="sr-only">{who !== null ? `Sent ${who}.` : ''}</span>
        </span>
        <span className="shrink-0 text-[15px] leading-[18px] font-bold">+{money(jr.earned)}</span>
        <span className="result-caret" aria-hidden="true" data-open={open} />
      </button>
      {open && (
        <div id={panelId} className="pb-3 pl-[2px]">
          <p className="m-0 text-[14px] leading-[20px]">{jr.line}</p>
          {who !== null && (
            <p className="label m-0 mt-1 text-ink-soft">
              Sent {who}
              {jr.hour !== null ? ` at ${hourLabel(jr.hour)}` : ''}
            </p>
          )}
          {job !== undefined && (
            <div className="mt-2">
              <div className="mb-[6px] flex flex-wrap items-center gap-1">
                <span className="label mr-1 text-ink-soft">What it took</span>
                {job.tags.map((tag) => (
                  <span key={tag} className="tag-chip paper-chip">
                    {tag}
                  </span>
                ))}
              </div>
              {had !== null && <NeedBars needs={job.needs} have={had} />}
              {job.why !== '' && <p className="why-note m-0 mt-2">{job.why}</p>}
            </div>
          )}
          {picked !== null && (
            <p className="m-0 mt-2 font-label text-[12px] leading-[16px] font-bold text-accent-deep">
              {picked}
            </p>
          )}
        </div>
      )}
    </li>
  );
};

export const ResultScreen = ({
  puzzle,
  view,
  archive,
  onRefresh,
}: ResultScreenProps) => {
  const { result, player, community, local } = view;
  const [share, setShare] = useState<ShareState>('idle');
  const [refreshing, setRefreshing] = useState(false);
  const reduced = useReducedMotion();
  const [intro, setIntro] = useState(() => view.fresh && !reduced);
  const shownScore = useCountUp(result.score, SCORE_COUNT_MS, intro, intro ? 0 : result.score);
  const fadeAt = restAt(result.stars);

  useEffect(() => {
    if (!intro) return;
    const id = window.setTimeout(() => setIntro(false), fadeAt + FADE_MS);
    return () => window.clearTimeout(id);
  }, [intro, fadeAt]);

  // Everything but the score and stars waits for them during the intro.
  const late = intro ? 'anim-fade' : '';
  const lateStyle: CSSProperties | undefined = intro ? { animationDelay: `${fadeAt}ms` } : undefined;
  const skipIntro = () => {
    if (intro) setIntro(false);
  };

  // The teaser moves as other players clock out, so fetch it fresh on arrival.
  useEffect(() => {
    if (!local) void onRefresh();
  }, [local, onRefresh]);

  const workerName = (id: string | null): string | null =>
    id === null
      ? null
      : (puzzle.workers.find((w) => w.id === id)?.name ?? null);

  const refresh = async () => {
    setRefreshing(true);
    const ok = await onRefresh();
    setRefreshing(false);
    if (!ok) showToast('Could not refresh the community numbers.');
  };

  const shareResult = async () => {
    setShare('pending');
    const res = await postShare();
    if (res.ok) {
      showToast(res.data.message);
      setShare(res.data.ok ? 'done' : 'idle');
    } else {
      showToast(res.message);
      setShare('idle');
    }
  };

  const pct = percentOf(result.score, result.perfectScore);
  const [peek] = useState(() => savedPeek(puzzle.day));
  const wild = wildcardSummary(puzzle, result, peek);
  const hasCommunity = community !== null && community.players >= 1;
  const burnt = community ? workerName(community.tomorrow.burntOutId) : null;
  const fired = community ? workerName(community.tomorrow.firedUpId) : null;
  const timesSent = (id: string | null): number =>
    id === null ? 0 : (community?.workerUse[id] ?? 0);

  return (
    <div className="screen cork overflow-y-auto" onPointerDown={skipIntro} onKeyDown={skipIntro}>
      <main className="mx-auto flex w-full max-w-[560px] flex-col gap-3 px-3 py-4">
        <section className="paper rounded-[4px] px-4 pt-4 pb-3 text-center">
          <p className={`label m-0 text-ink-soft ${late}`} style={lateStyle}>
            {archive !== null
              ? `Archive shift #${puzzle.shiftNumber} · ${shortDay(puzzle.day)} · Timesheet`
              : `Odd Jobs Daily · Shift #${puzzle.shiftNumber} · Timesheet`}
          </p>
          <div className="mt-2">
            <Stars count={result.stars} size={44} startMs={intro ? SCORE_COUNT_MS : null} />
          </div>
          <h1 className="m-0 mt-1 font-sign text-[28px] leading-[34px] font-bold">
            <span className="sr-only">
              {money(result.score)} of {money(result.perfectScore)}
            </span>
            <span aria-hidden="true">
              <span className="tabular-nums">{money(shownScore)}</span>{' '}
              <span className="text-[17px] font-normal">
                of {money(result.perfectScore)}
              </span>
            </span>
          </h1>
          <p className={`m-0 text-[13px] leading-[18px] text-ink-soft ${late}`} style={lateStyle}>
            {pct}% of a perfect shift
          </p>
          {wild !== null && (
            <p className={`wild-summary m-0 mt-2 text-[13px] leading-[18px] ${late}`} style={lateStyle}>
              <span className="label block text-ink-soft">Today&apos;s wildcard: {wild.name}</span>
              {wild.line}
            </p>
          )}
          {(!local || archive !== null) && (
            <div className={`score-actions mt-3 pt-3 ${late}`} style={lateStyle}>
              {archive === null && player !== null && (
                <p className="m-0 shrink-0 text-left">
                  <span className="block font-sign text-[17px] leading-[21px] font-bold">
                    {player.streak}-day streak
                  </span>
                  <span className="label block text-ink-soft">Best: {player.bestStreak}</span>
                </p>
              )}
              {archive !== null && archive.todayPostUrl !== null && (
                <button
                  type="button"
                  className="btn-quiet flex-auto"
                  onClick={() => {
                    if (archive.todayPostUrl !== null) navigateTo(archive.todayPostUrl);
                  }}
                >
                  Today&apos;s shift
                </button>
              )}
              {!local && (
                <button
                  type="button"
                  className="btn-primary flex-auto"
                  disabled={share !== 'idle'}
                  onClick={() => void shareResult()}
                >
                  {share === 'pending'
                    ? 'Posting...'
                    : share === 'done'
                      ? 'Shared'
                      : 'Share to comments'}
                </button>
              )}
            </div>
          )}
          {archive !== null && archive.todayPostUrl === null && (
            <p className={`m-0 mt-2 text-[12px] leading-[17px] text-ink-soft ${late}`} style={lateStyle}>
              Today&apos;s shift is posted just after midnight UTC.
            </p>
          )}
          {local && (
            <p className={`memo m-0 mt-3 px-3 py-2 text-left text-[12px] leading-[17px] ${late}`} style={lateStyle}>
              Scored on this device only. Log in to save your shift, keep a
              streak and see how everyone else did.
            </p>
          )}
        </section>

        <section
          aria-labelledby="reveal-title"
          className={`paper rounded-[4px] px-3 pt-3 pb-1 ${late}`}
          style={lateStyle}
        >
          <h2 id="reveal-title" className="label m-0 text-ink-soft">
            Job by job: tap one to see what it really needed
          </h2>
          <ul className="m-0 mt-1 list-none p-0">
            {result.jobs.map((jr, i) => (
              <ResultRow
                key={jr.jobId}
                puzzle={puzzle}
                jr={jr}
                first={i === 0}
                picked={pickLine(community, jr)}
              />
            ))}
          </ul>
        </section>

        {!local && (
          <section className={`paper rounded-[4px] px-4 py-3 ${late}`} style={lateStyle} aria-live="polite">
            <h2 className="label m-0 text-ink-soft">Tomorrow at the office</h2>
            <div className="memo mt-2 px-3 py-2 text-[13px] leading-[19px]">
              {burnt === null && fired === null ? (
                <p className="m-0">Too close to call - more shifts needed.</p>
              ) : (
                <>
                  {burnt !== null && community && (
                    <p className="m-0">
                      <strong>{burnt}</strong> is heading for burnout (on{' '}
                      {jobsCount(timesSent(community.tomorrow.burntOutId))} today).
                    </p>
                  )}
                  {fired !== null && community && (
                    <p className="m-0">
                      <strong>{fired}</strong> will be fired up (on{' '}
                      {jobsCount(timesSent(community.tomorrow.firedUpId))} today).
                    </p>
                  )}
                </>
              )}
            </div>
            {hasCommunity && community && (
              <p className="m-0 mt-2 text-[12px] leading-[17px]">
                {community.players}{' '}
                {community.players === 1 ? 'player has' : 'players have'}{' '}
                clocked out · average {money(Math.round(community.avgScore))}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-quiet flex-1"
                disabled={refreshing}
                onClick={() => void refresh()}
              >
                {refreshing ? 'Refreshing...' : 'Refresh community'}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
