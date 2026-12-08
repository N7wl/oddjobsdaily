import { navigateTo, showToast } from '@devvit/web/client';
import { type CSSProperties, useEffect, useState } from 'react';
import { beatPercent, gradeFor } from '../../shared/career';
import { ROLE_LABELS, TAG_LABELS } from '../../shared/config';
import {
  allApplicants,
  buildShareText,
  effectiveSkills,
  teamKey,
  teamLabel,
} from '../../shared/engine';
import { countdownLabel, msToNextShift } from '../../shared/countdown';
import {
  type Highlight,
  funStat,
  highlightsOf,
  reviewLine,
} from '../../shared/payoff';
import type {
  CommunityStats,
  JobResult,
  Outcome,
  Puzzle,
  ShiftJob,
  ShiftWorker,
  Skill,
} from '../../shared/types';
import { useCountUp, useReducedMotion } from '../hooks/useMotion';
import type { Archive, ResultView } from '../hooks/useShift';
import { postShare } from '../lib/api';
import { BIG_TECH_TAG, isBigTech } from '../lib/bigTech';
import { cardMoney, cardMoneyText } from '../lib/feedback';
import { crowdLine } from '../lib/liveHour';
import {
  MIN_PLAYERS_FOR_PICKS,
  chemistryText,
  hourLabel,
  lengthLabel,
  money,
  payLabel,
  percentOf,
  shortDay,
  slotsLabel,
  traitEffect,
} from '../lib/format';
import { Commission } from './Commission';
import { NeedBars } from './NeedBars';
import { RatingStamp } from './RatingStamp';
import { RollResult } from './ReportEmail';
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

// The closing intro: the score counts up from $0, the stars stamp in one
// by one, then everything else fades in. A tap anywhere skips to the end.
const SCORE_COUNT_MS = 900;
const STAMP_MS = 240;
const FADE_MS = 300;

/** When the rest of the screen starts fading in, for `stars` filled stars. */
const restAt = (stars: number): number =>
  SCORE_COUNT_MS +
  Math.max(0, stars - 1) * STAR_GAP_MS +
  (stars > 0 ? STAMP_MS : 0);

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
  return missed ? `${pct}% also sent nobody` : `${pct}% sent the same people`;
};

const timesCount = (n: number): string => (n === 1 ? 'once' : `${n} times`);

/**
 * What these applicants really had on this post, trait and status included
 * (engine effectiveSkills). null when the result names a post or applicant
 * this puzzle lacks.
 */
const reallyHad = (
  puzzle: Puzzle,
  workerIds: string[],
  jobId: string
): Record<Skill, number> | null => {
  try {
    return effectiveSkills(puzzle, workerIds, jobId);
  } catch {
    return null;
  }
};

type TraitLineProps = { worker: ShiftWorker; job: ShiftJob; named: boolean };

/** An applicant's trait, and whether it counted on this post. */
const TraitLine = ({ worker, job, named }: TraitLineProps) => {
  const counted = job.tags.includes(worker.quirk.tag);
  return (
    <p className="trait-line m-0 mt-[6px]" data-counted={counted}>
      {named ? `${worker.name}: ` : 'Trait: '}
      <strong>{worker.quirk.text}</strong> (
      {traitEffect(worker.quirk.tag, worker.quirk.mod)}).{' '}
      {counted ? 'Counted here.' : 'Did not count here.'}
    </p>
  );
};

type OutcomeBlockProps = {
  puzzle: Puzzle;
  job: ShiftJob;
  outcome: Outcome;
  worker: ShiftWorker | undefined;
};

/** One applicant on a normal post: stamp, fee, line, needs against what they really had, trait. */
const OutcomeBlock = ({ puzzle, job, outcome, worker }: OutcomeBlockProps) => {
  const had = reallyHad(puzzle, [outcome.workerId], job.id);
  const name = worker?.name ?? 'Applicant';
  return (
    <div className="post-outcome">
      <div className="flex items-center gap-2">
        <span className="mini-portrait shrink-0" aria-hidden="true">
          <WorkerPortrait
            name={name}
            age={worker?.age}
            look={worker?.look}
            size={26}
          />
        </span>
        <strong className="min-w-0 flex-1 text-[14px] leading-[18px]">
          {name}
        </strong>
        <RatingStamp
          rating={outcome.rating}
          variant="chip"
          ghosted={outcome.ghosted}
        />
        <span className="shrink-0 text-[14px] leading-[18px] font-bold">
          {cardMoneyText(cardMoney(outcome.earned, job.pay, outcome.rating))}
        </span>
      </div>
      <p className="m-0 mt-1 text-[14px] leading-[19px]">{outcome.line}</p>
      <RollResult fit={outcome.fit} roll={outcome.roll} />
      {had !== null && (
        <div className="mt-[6px]">
          <NeedBars needs={job.needs} have={had} who={name} />
        </div>
      )}
      {worker !== undefined && (
        <TraitLine worker={worker} job={job} named={false} />
      )}
    </div>
  );
};

type ResultRowProps = {
  puzzle: Puzzle;
  applicants: ShiftWorker[];
  jr: JobResult;
  first: boolean;
  picked: string | null;
};

/**
 * One post on the report: stamps, title, fee and who was sent, in a row
 * that opens to show each outcome, the needs against what the applicants
 * really had (trait included), their traits and any chemistry. The first
 * row starts open.
 */
const ResultRow = ({
  puzzle,
  applicants,
  jr,
  first,
  picked,
}: ResultRowProps) => {
  const [open, setOpen] = useState(first);
  const job = puzzle.jobs.find((j) => j.id === jr.jobId);
  const sent = jr.workerIds.flatMap((id) =>
    applicants.filter((w) => w.id === id)
  );
  const who = sent.length > 0 ? teamLabel(sent.map((w) => w.name)) : null;
  const panelId = `reveal-${jr.jobId}`;
  const team = job?.team === true;
  const teamOutcome = team ? jr.outcomes[0] : undefined;
  const teamRating = teamOutcome?.rating ?? 'rejected';
  const stamps = team ? jr.outcomes.slice(0, 1) : jr.outcomes;
  const teamHad =
    team && job !== undefined && sent.length > 0
      ? reallyHad(puzzle, jr.workerIds, job.id)
      : null;
  const chemistry = jr.chemistry;
  return (
    <li className={first ? '' : 'sheet-row'}>
      <button
        type="button"
        className="result-row"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="result-stamps">
          {stamps.length === 0 ? (
            <RatingStamp rating="missed" variant="stamp" />
          ) : (
            stamps.map((o) => (
              <RatingStamp
                key={o.workerId}
                rating={o.rating}
                variant="stamp"
                ghosted={o.ghosted}
              />
            ))
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          {job !== undefined && isBigTech(job) && (
            <span className="big-head">
              <span className="big-tag">{BIG_TECH_TAG}</span>
              <span className="big-company">{job.client}</span>
            </span>
          )}
          <span className="font-display text-[14px] leading-[18px] font-bold">
            {job?.title ?? 'Job post'}
          </span>
          {sent.length > 0 ? (
            <span className="flex -space-x-[5px]" aria-hidden="true">
              {sent.map((w) => (
                <span key={w.id} className="mini-portrait">
                  <WorkerPortrait
                    name={w.name}
                    age={w.age}
                    look={w.look}
                    size={20}
                  />
                </span>
              ))}
            </span>
          ) : (
            <span className="label text-steel">Nobody sent</span>
          )}
          {stamps.length > 0 && (
            <span className="result-rolls label">
              {stamps.map((o) => (
                <span
                  key={o.workerId}
                  className="result-roll"
                  data-hit={o.roll < o.fit}
                >
                  {o.fit}% fit, roll {o.roll < o.fit ? 'hit' : 'missed'}
                </span>
              ))}
            </span>
          )}
          <span className="sr-only">{who !== null ? `Sent ${who}.` : ''}</span>
        </span>
        <span className="shrink-0 text-[15px] leading-[18px] font-bold">
          +{money(jr.earned)}
        </span>
        <span className="result-caret" aria-hidden="true" data-open={open} />
      </button>
      {open && (
        <div id={panelId} className="pb-3 pl-[2px]">
          {job !== undefined && (
            <>
              <p className="label m-0 text-steel">
                {job.client} · {ROLE_LABELS[job.role]} · {slotsLabel(job)} ·{' '}
                {lengthLabel(job)} · {payLabel(job)}
              </p>
              <div className="mt-[5px] flex flex-wrap items-center gap-1">
                {job.tags.map((tag) => (
                  <span key={tag} className="tag-chip flat-chip">
                    {TAG_LABELS[tag]}
                  </span>
                ))}
              </div>
            </>
          )}
          {who !== null && (
            <p className="label m-0 mt-[6px] text-steel">
              Sent {who}
              {jr.hour !== null ? ` at ${hourLabel(jr.hour)}` : ''}
            </p>
          )}
          {jr.outcomes.length === 0 && (
            <p className="m-0 mt-2 text-[14px] leading-[20px]">
              {job !== undefined ? crowdLine(job) : jr.line}
            </p>
          )}

          {job !== undefined &&
            !team &&
            jr.outcomes.map((o) => (
              <OutcomeBlock
                key={o.workerId}
                puzzle={puzzle}
                job={job}
                outcome={o}
                worker={applicants.find((w) => w.id === o.workerId)}
              />
            ))}

          {job !== undefined && team && jr.outcomes.length > 0 && (
            <div className="post-outcome">
              <div className="flex items-center gap-2">
                <strong className="min-w-0 flex-1 text-[14px] leading-[18px]">
                  Judged together
                </strong>
                <span className="shrink-0 text-[14px] leading-[18px] font-bold">
                  {cardMoneyText(cardMoney(jr.earned, job.pay, teamRating))}
                </span>
              </div>
              <p className="m-0 mt-1 text-[14px] leading-[19px]">{jr.line}</p>
              {teamOutcome !== undefined && (
                <RollResult fit={teamOutcome.fit} roll={teamOutcome.roll} />
              )}
              {teamHad !== null && (
                <div className="mt-[6px]">
                  <p className="label m-0 mb-[3px] text-steel">
                    Needed against the team&apos;s total
                  </p>
                  <NeedBars needs={job.needs} have={teamHad} who="the team" />
                </div>
              )}
              {sent.map((w) => (
                <TraitLine key={w.id} worker={w} job={job} named />
              ))}
            </div>
          )}

          {jr.outcomes.length > 0 && jr.missedSlots > 0 && (
            <p className="m-0 mt-2 text-[13px] leading-[18px] text-steel">
              {jr.missedSlots === 1
                ? '1 opening was'
                : `${jr.missedSlots} openings were`}{' '}
              left empty.
            </p>
          )}
          {chemistry.length > 0 && (
            <div className="mt-2">
              <p className="label m-0 text-steel">Chemistry</p>
              {chemistry.map((hit) => (
                <p
                  key={hit.ruleId + hit.workerIds.join('+')}
                  className="chem-line m-0 mt-1"
                  data-good={hit.bonus >= 0}
                >
                  {chemistryText(
                    hit,
                    (id) => applicants.find((w) => w.id === id)?.name
                  )}
                </p>
              ))}
            </div>
          )}
          {picked !== null && (
            <p className="m-0 mt-2 font-label text-[12px] leading-[16px] font-bold text-steel">
              {picked}
            </p>
          )}
        </div>
      )}
    </li>
  );
};

/** Ticks every second: the live countdown to the next shift. */
const useNow = (live: boolean): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [live]);
  return now;
};

type HighlightCardProps = { item: Highlight };

/** One highlight: faces, the heading, name and post in one line, a figure. */
const HighlightCard = ({ item }: HighlightCardProps) => (
  <li className="hl-card" data-kind={item.kind}>
    <span className="hl-faces" aria-hidden="true">
      {item.workers.length === 0 ? (
        <span className="hl-empty" />
      ) : (
        item.workers.slice(0, 3).map((w) => (
          <span key={w.id} className="mini-portrait">
            <WorkerPortrait
              name={w.name}
              age={w.age}
              look={w.look}
              size={item.workers.length > 1 ? 30 : 40}
            />
          </span>
        ))
      )}
    </span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="hl-heading label">
        {item.bigTech && <span className="big-tag">{BIG_TECH_TAG}</span>}
        {item.heading}
      </span>
      <span className="hl-line">
        <strong>{item.name}</strong>
        <span className="text-steel"> · {item.post}</span>
      </span>
    </span>
    <span className="hl-figure">{item.figure}</span>
  </li>
);

export const ResultScreen = ({
  puzzle,
  view,
  archive,
  onRefresh,
}: ResultScreenProps) => {
  const { result, player, community, local } = view;
  const [share, setShare] = useState<ShareState>('idle');
  const [refreshing, setRefreshing] = useState(false);
  const [allOpen, setAllOpen] = useState(false);
  const reduced = useReducedMotion();
  const [intro, setIntro] = useState(() => view.fresh && !reduced);
  const shownScore = useCountUp(
    result.score,
    SCORE_COUNT_MS,
    intro,
    intro ? 0 : result.score
  );
  const fadeAt = restAt(result.stars);
  const now = useNow(!reduced && archive === null);

  useEffect(() => {
    if (!intro) return;
    const id = window.setTimeout(() => setIntro(false), fadeAt + FADE_MS);
    return () => window.clearTimeout(id);
  }, [intro, fadeAt]);

  // Everything but the score, grade and stars waits for them during the intro.
  const late = intro ? 'anim-fade' : '';
  const lateStyle: CSSProperties | undefined = intro
    ? { animationDelay: `${fadeAt}ms` }
    : undefined;
  const skipIntro = () => {
    if (intro) setIntro(false);
  };

  // The teaser moves as other players finish, so fetch it fresh on arrival.
  useEffect(() => {
    if (!local) void onRefresh();
  }, [local, onRefresh]);

  const applicants = allApplicants(puzzle);
  const workerName = (id: string | null): string | null =>
    id === null ? null : (applicants.find((w) => w.id === id)?.name ?? null);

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

  const grade = gradeFor(result.score, result.perfectScore);
  const review = reviewLine(grade.grade, puzzle.day);
  const highlights = highlightsOf(puzzle, result);
  const beat =
    community !== null
      ? beatPercent(community.scoreCounts ?? {}, result.score)
      : null;
  const fun = funStat(puzzle, community, MIN_PLAYERS_FOR_PICKS);
  const hasCommunity =
    community !== null &&
    community.players >= 1 &&
    (beat !== null || fun !== null);
  const burnt = community ? workerName(community.tomorrow.burntOutId) : null;
  const fired = community ? workerName(community.tomorrow.firedUpId) : null;
  const timesSent = (id: string | null): number =>
    id === null ? 0 : (community?.workerUse[id] ?? 0);
  const shareText = buildShareText(puzzle, result, player?.career.title);
  const gradeDelay = intro
    ? { animationDelay: `${SCORE_COUNT_MS}ms` }
    : undefined;

  return (
    <div
      className="screen office overflow-y-auto"
      onPointerDown={skipIntro}
      onKeyDown={skipIntro}
    >
      <main className="result-col mx-auto w-full px-3 py-4">
        <div className="result-side">
          <section className="panel hero r-hero" aria-labelledby="hero-title">
            <p className={`label m-0 text-steel ${late}`} style={lateStyle}>
              {archive !== null
                ? `Archive shift #${puzzle.shiftNumber} · ${shortDay(puzzle.day)} · Review`
                : `Shift #${puzzle.shiftNumber} · Performance review`}
            </p>
            <div className="hero-top">
              <div className="grade-stamp-wrap">
                <span
                  className={`grade-stamp ${intro ? 'anim-slam' : ''}`}
                  style={gradeDelay}
                  data-grade={grade.grade}
                >
                  <span className="sr-only">Grade </span>
                  {grade.grade}
                </span>
                <Stars
                  count={result.stars}
                  size={22}
                  startMs={intro ? SCORE_COUNT_MS : null}
                />
              </div>
              <div className="hero-money">
                <p className="label m-0 text-steel">
                  {archive === null ? "Today's commission" : 'Commission'}
                </p>
                <h1 id="hero-title" className="hero-score m-0">
                  <span className="sr-only">
                    {money(result.score)} of {money(result.perfectScore)}{' '}
                    perfect
                  </span>
                  <span aria-hidden="true" className="tabular-nums">
                    {money(shownScore)}
                  </span>
                </h1>
                <p className="hero-of m-0" aria-hidden="true">
                  of {money(result.perfectScore)} perfect
                </p>
              </div>
            </div>
            <blockquote className={`review-line ${late}`} style={lateStyle}>
              {review}
            </blockquote>
            {!local && player !== null && (
              <Commission
                career={player.career}
                day={puzzle.day}
                archive={archive !== null}
                animate={view.fresh && !reduced}
                delayMs={view.fresh && !reduced ? fadeAt + FADE_MS : 0}
                className={late}
                style={lateStyle}
                bare
              />
            )}
            {local && (
              <p
                className={`memo m-0 mt-3 px-3 py-2 text-left text-[13px] leading-[18px] ${late}`}
                style={lateStyle}
              >
                Scored on this device only. Log in to save your shift, climb the
                ranks, keep a streak and see how everyone else did.
              </p>
            )}
          </section>

          {(!local || archive !== null) && (
            <section
              className={`panel section-pad r-back ${late}`}
              style={lateStyle}
              aria-labelledby="back-title"
            >
              <h2 id="back-title" className="section-title">
                {archive === null
                  ? 'Come back tomorrow'
                  : 'This was an archive shift'}
              </h2>
              <div className="comeback">
                {archive === null && player !== null && (
                  <p className="streak-box m-0">
                    <span className="streak-num">{player.streak}</span>
                    <span className="flex flex-col">
                      <strong>
                        {player.streak === 1 ? 'day streak' : 'day streak'}
                      </strong>
                      <span className="label text-steel">
                        Best {player.bestStreak}
                      </span>
                    </span>
                  </p>
                )}
                {archive === null && (
                  <p className="next-shift m-0">
                    <span className="label text-steel">Next shift in</span>
                    <span className="next-clock tabular-nums">
                      {countdownLabel(msToNextShift(now))}
                    </span>
                  </p>
                )}
                {archive !== null && archive.todayPostUrl !== null && (
                  <button
                    type="button"
                    className="btn-quiet flex-auto"
                    onClick={() => {
                      if (archive.todayPostUrl !== null)
                        navigateTo(archive.todayPostUrl);
                    }}
                  >
                    Today&apos;s shift
                  </button>
                )}
                {archive !== null && archive.todayPostUrl === null && (
                  <p className="m-0 text-[13px] leading-[18px] text-steel">
                    Today&apos;s shift is posted just after midnight UTC.
                  </p>
                )}
              </div>
            </section>
          )}

          {!local && (
            <section
              className={`panel section-pad share-panel r-share ${late}`}
              style={lateStyle}
              aria-labelledby="share-title"
            >
              <h2 id="share-title" className="section-title">
                Tell the thread
              </h2>
              <button
                type="button"
                className="btn-primary share-inline w-full"
                disabled={share !== 'idle'}
                onClick={() => void shareResult()}
              >
                {share === 'pending'
                  ? 'Posting...'
                  : share === 'done'
                    ? 'Shared to comments'
                    : 'Share to comments'}
              </button>
              <p className="label m-0 mt-3 text-steel">
                What gets posted (no spoilers)
              </p>
              <pre className="share-preview">{shareText}</pre>
            </section>
          )}
        </div>
        <div className="result-side">
          {highlights.length > 0 && (
            <section
              className={`panel section-pad r-hl ${late}`}
              style={lateStyle}
              aria-labelledby="hl-title"
            >
              <h2 id="hl-title" className="section-title">
                Shift highlights
              </h2>
              <ul className="hl-list">
                {highlights.map((h) => (
                  <HighlightCard key={h.kind} item={h} />
                ))}
              </ul>
            </section>
          )}
          {!local && hasCommunity && community !== null && (
            <section
              className={`panel section-pad r-crowd ${late}`}
              style={lateStyle}
              aria-live="polite"
            >
              <h2 className="section-title">
                {archive === null
                  ? "Today's recruiters"
                  : "That day's recruiters"}
              </h2>
              {beat !== null && (
                <p className="beat-line m-0">
                  You beat <strong>{beat}%</strong> of{' '}
                  {archive === null ? "today's" : "that day's"} recruiters
                </p>
              )}
              {fun !== null && <p className="fun-line m-0">{fun}</p>}
              <p className="m-0 mt-2 text-[13px] leading-[18px] text-steel">
                {community.players}{' '}
                {community.players === 1 ? 'recruiter has' : 'recruiters have'}{' '}
                clocked out · average {money(Math.round(community.avgScore))}
              </p>
            </section>
          )}
          <section
            className={`panel section-pad r-all ${late}`}
            style={lateStyle}
            aria-labelledby="reveal-title"
          >
            <button
              type="button"
              className="all-toggle"
              aria-expanded={allOpen}
              aria-controls="reveal-list"
              onClick={() => setAllOpen((v) => !v)}
            >
              <span id="reveal-title" className="section-title m-0">
                See every interview
              </span>
              <span className="label text-steel">
                {result.jobs.length} posts
              </span>
              <span
                className="result-caret"
                aria-hidden="true"
                data-open={allOpen}
              />
            </button>
            {allOpen && (
              <ul id="reveal-list" className="m-0 mt-1 list-none p-0">
                {result.jobs.map((jr, i) => (
                  <ResultRow
                    key={jr.jobId}
                    puzzle={puzzle}
                    applicants={applicants}
                    jr={jr}
                    first={i === 0}
                    picked={pickLine(community, jr)}
                  />
                ))}
              </ul>
            )}
          </section>
          {!local && (
            <section
              className={`panel section-pad r-tomorrow ${late}`}
              style={lateStyle}
              aria-live="polite"
            >
              <h2 className="section-title">Tomorrow at the agency</h2>
              <div className="memo mt-2 px-3 py-2 text-[13px] leading-[19px]">
                {burnt === null && fired === null ? (
                  <p className="m-0">Too close to call. More shifts needed.</p>
                ) : (
                  <>
                    {burnt !== null && community && (
                      <p className="m-0">
                        <strong>{burnt}</strong> is heading for burnout (sent{' '}
                        {timesCount(timesSent(community.tomorrow.burntOutId))}{' '}
                        today).
                      </p>
                    )}
                    {fired !== null && community && (
                      <p className="m-0">
                        <strong>{fired}</strong> will be fired up (sent{' '}
                        {timesCount(timesSent(community.tomorrow.firedUpId))}{' '}
                        today).
                      </p>
                    )}
                  </>
                )}
              </div>
              <button
                type="button"
                className="btn-quiet mt-3 w-full"
                disabled={refreshing}
                onClick={() => void refresh()}
              >
                {refreshing ? 'Refreshing...' : 'Refresh community'}
              </button>
            </section>
          )}
        </div>
      </main>
      {/* Phones: Share stays in view at the foot of the screen, whatever the scroll. */}
      {!local && (
        <div className={`share-bar ${late}`} style={lateStyle}>
          <button
            type="button"
            className="btn-primary w-full"
            disabled={share !== 'idle'}
            onClick={() => void shareResult()}
          >
            {share === 'pending'
              ? 'Posting...'
              : share === 'done'
                ? 'Shared to comments'
                : 'Share to comments'}
          </button>
        </div>
      )}
    </div>
  );
};
