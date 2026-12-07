import { showToast } from '@devvit/web/client';
import { useEffect, useState } from 'react';
import { teamKey, teamLabel, teamSkills } from '../../shared/engine';
import type {
  CommunityStats,
  JobResult,
  Puzzle,
  Skill,
} from '../../shared/types';
import type { ResultView } from '../hooks/useShift';
import { postShare } from '../lib/api';
import { hourLabel, money, percentOf } from '../lib/format';
import { NeedBars } from './NeedBars';
import { RatingStamp } from './RatingStamp';
import { Stars } from './Stars';
import { WorkerPortrait } from './WorkerPortrait';

type ResultScreenProps = {
  puzzle: Puzzle;
  view: ResultView;
  /** Refetches community stats; resolves false when it failed. */
  onRefresh: () => Promise<boolean>;
};

type ShareState = 'idle' | 'pending' | 'done';

const pickLine = (
  community: CommunityStats | null,
  job: JobResult
): string | null => {
  if (!community || community.players < 1) return null;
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
          <RatingStamp rating={jr.rating} variant="stamp" />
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
  onRefresh,
}: ResultScreenProps) => {
  const { result, player, community, local } = view;
  const [share, setShare] = useState<ShareState>('idle');
  const [refreshing, setRefreshing] = useState(false);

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
  const hasCommunity = community !== null && community.players >= 1;
  const burnt = community ? workerName(community.tomorrow.burntOutId) : null;
  const fired = community ? workerName(community.tomorrow.firedUpId) : null;
  const timesSent = (id: string | null): number =>
    id === null ? 0 : (community?.workerUse[id] ?? 0);

  return (
    <div className="screen cork overflow-y-auto">
      <main className="mx-auto flex w-full max-w-[560px] flex-col gap-3 px-3 py-4">
        <section className="paper rounded-[4px] px-4 pt-4 pb-3 text-center">
          <p className="label m-0 text-ink-soft">
            Odd Jobs Daily · Shift #{puzzle.shiftNumber} · Timesheet
          </p>
          <div className="mt-2">
            <Stars count={result.stars} size={44} />
          </div>
          <h1 className="m-0 mt-1 font-sign text-[28px] leading-[34px] font-bold">
            {money(result.score)}{' '}
            <span className="text-[17px] font-normal">
              of {money(result.perfectScore)}
            </span>
          </h1>
          <p className="m-0 text-[13px] leading-[18px] text-ink-soft">
            {pct}% of a perfect shift
          </p>
          {local && (
            <p className="memo m-0 mt-3 px-3 py-2 text-left text-[12px] leading-[17px]">
              Scored on this device only. Log in to save your shift, keep a
              streak and see how everyone else did.
            </p>
          )}
        </section>

        <section
          aria-labelledby="reveal-title"
          className="paper rounded-[4px] px-3 pt-3 pb-1"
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

        {player !== null && (
          <section className="paper flex items-baseline justify-between gap-3 rounded-[4px] px-4 py-3">
            <p className="m-0 font-sign text-[18px] leading-[22px] font-bold">
              {player.streak}-day streak
            </p>
            <p className="label m-0 text-ink-soft">
              Best streak: {player.bestStreak}
            </p>
          </section>
        )}

        {!local && (
          <section className="paper rounded-[4px] px-4 py-3" aria-live="polite">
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
                className="btn-primary flex-1"
                disabled={share !== 'idle'}
                onClick={() => void shareResult()}
              >
                {share === 'pending'
                  ? 'Posting...'
                  : share === 'done'
                    ? 'Shared'
                    : 'Share to comments'}
              </button>
              <button
                type="button"
                className="btn-quiet"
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
