// Dev-only: renders the play and result screens in fixed states with mock
// data, for checking the layout by eye and taking screenshots. Never
// bundled into the app (see vite.config.ts in this folder).
import '../index.css';
import { disableSound } from '../lib/sound';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startFitText } from '../lib/fitText';
import { type Career, careerFrom } from '../../shared/career';
import { dailyHeadline } from '../../shared/payoff';
import { canAssign, generatePuzzle, resultsUpTo, scoreShift, teamKey } from '../../shared/engine';
import { type ReportCard, cardsFor, hired, reportsOf } from '../lib/feedback';
import { arrivalsAt, boardItems, statesAt } from '../lib/shiftState';
import { SEEN_KEYS } from '../lib/storage';
import type { Assignment, CommunityStats, Puzzle, ShiftResult } from '../../shared/types';
import { PlayScreen } from '../components/PlayScreen';
import { LoadingScreen } from '../components/LoadingScreen';
import { ResultScreen } from '../components/ResultScreen';
import { Splash } from '../components/Splash';
import { FIXTURE_DAY, FIXTURE_MOVES, fixturePuzzle } from './fixtures';

const params = new URLSearchParams(window.location.search);
const stress = params.has('stress');
const live = params.has('live');

/**
 * The scripted fixture shift (see fixtures.ts), or with &live the real
 * generated puzzle of the fixture day. &stress swaps every text of the
 * fixture for the longest the spec's text limits allow.
 */
const puzzle: Puzzle = live
  ? generatePuzzle(FIXTURE_DAY, { burntOutId: null, firedUpId: null })
  : fixturePuzzle(stress);

/**
 * &live only: a plausible, legal set of moves. Each post, in arrival order
 * and at the hour it arrives, gets the first free applicants (one per
 * opening); every third post is left alone so some close with nobody sent.
 */
const autoMoves = (): Assignment[] => {
  const done: Assignment[] = [];
  let k = 0;
  for (let t = 0; t <= 7; t++) {
    for (const job of puzzle.jobs) {
      if (job.arrives !== t) continue;
      k++;
      if (k % 3 === 0) continue;
      const free = [...statesAt(puzzle, done, t).values()]
        .filter((s) => s.where === 'lobby')
        .map((s) => s.workerId);
      const next: Assignment = { jobId: job.id, workerIds: free.slice(0, job.slots), hour: t };
      if (next.workerIds.length > 0 && canAssign(puzzle, done, next)) done.push(next);
    }
  }
  return done;
};

/** The scripted moves, keeping only the ones the engine calls legal. */
const scriptedMoves = (): Assignment[] => {
  const done: Assignment[] = [];
  for (const move of FIXTURE_MOVES) {
    if (canAssign(puzzle, done, move)) done.push(move);
    else console.warn('preview: skipped an illegal fixture move', move);
  }
  return done;
};

const MOVES = live ? autoMoves() : scriptedMoves();

/** The moves made up to and including `hour`. */
const playUpTo = (hour: number): Assignment[] => MOVES.filter((m) => m.hour <= hour);

const scene = params.get('scene') ?? 'board';
// ?frame=360x640 shows the scene in an iframe of exactly that size, since a
// headless browser window cannot be made narrower than about 500px.
const frame = /^(\d+)x(\d+)$/.exec(params.get('frame') ?? '');

// ?still: no animations, so a screenshot never catches a sheet mid-slide.
if (params.has('still')) {
  disableSound();
  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
  document.head.append(style);
  // Also report reduced motion, so JS-driven motion (the count-ups, the
  // flying "+$30") shows its final state too: headless Chrome runs only one
  // animation frame under a virtual time budget.
  const realMatch = window.matchMedia.bind(window);
  window.matchMedia = (query: string): MediaQueryList => {
    if (!query.includes('prefers-reduced-motion')) return realMatch(query);
    return realMatch(/:\s*reduce\b/.test(query) ? 'all' : 'not all');
  };
}

// ?fonts=fallback drops the bundled families and leaves only the generic
// families, as on a device where the font files never arrived.
// ?fonts=wide uses wide system fonts close to Linux's DejaVu metrics
// (Verdana, Courier New, Georgia), the worst case seen in the wild.
// "monospace, monospace" keeps Chrome from shrinking a lone generic
// monospace to 13px.
const fonts = params.get('fonts');
const FONT_STACKS: Record<string, string> = {
  fallback: '--font-display:sans-serif;--font-body:sans-serif;--font-label:sans-serif',
  wide: '--font-display:Verdana,sans-serif;--font-body:Verdana,sans-serif;--font-label:Verdana,sans-serif',
};
const fontStack = fonts === null ? undefined : FONT_STACKS[fonts];
if (fontStack !== undefined) {
  const style = document.createElement('style');
  style.textContent = `:root,:host{${fontStack.replaceAll(';', '!important;')}!important}`;
  document.head.append(style);
}

// The tutorial scenes (tut1 to tut5) start as a first visit; tipreply and
// tipghost have the tutorial behind them and that one tip still to come;
// every other scene has seen it all.
try {
  for (const [what, key] of Object.entries(SEEN_KEYS)) {
    const unseen = /^tut\d$/.test(scene) || (scene === 'tipreply' && what === 'reply') || (scene === 'tipghost' && what === 'ghost');
    if (unseen) localStorage.removeItem(key);
    else localStorage.setItem(key, '1');
  }
} catch {
  // ignore
}

const click = (selector: string, delay: number) =>
  window.setTimeout(() => {
    const el = document.querySelector(selector);
    if (el instanceof HTMLElement) el.click();
  }, delay);

/** Presses "Next hour", and again if the first press only armed it. */
const pressNext = (delay: number) => {
  click('footer .btn-primary', delay);
  window.setTimeout(() => {
    const btn = document.querySelector('footer .btn-primary');
    if (btn instanceof HTMLElement && btn.dataset.armed === 'true') btn.click();
  }, delay + 80);
};

/** A card in a post's hand that can be picked. */
/** A free card in the phone's hand row. */
const HAND_FREE = '.hand-row .hcard[data-away="false"]';

const PICK = '.desk-hand .tcard[data-away="false"]';

const HOURS = [0, 1, 2, 3, 4, 5, 6, 7];

/** The report cards that come up when "Next hour" is pressed at `hour`. */
const cardsAfter = (hour: number): ReportCard[] => {
  const moves = playUpTo(hour);
  return cardsFor(
    reportsOf(puzzle.jobs, resultsUpTo(puzzle, moves, hour + 1)),
    hour + 1,
    arrivalsAt(puzzle, moves, hour + 1).map((w) => w.id)
  );
};

/** The first hour whose "Next hour" brings a card of this kind, and that card's place. */
const findCard = (want: (card: ReportCard, index: number) => boolean): { hour: number; index: number } => {
  for (const hour of HOURS.slice(0, 7)) {
    const index = cardsAfter(hour).findIndex(want);
    if (index !== -1) return { hour, index };
  }
  return { hour: 1, index: 0 };
};

const CARD_SCENES: Record<string, (card: ReportCard, index: number) => boolean> = {
  // A hire that brings a walk-in.
  reports: (c) => c.kind === 'applicant' && hired(c.rating) && c.walkInIds.length > 0,
  reportrejected: (c) => c.kind === 'applicant' && c.rating === 'rejected' && !c.ghosted,
  // A rejection that got no email at all.
  reportghosted: (c) => c.ghosted,
  reportteam: (c) => c.kind === 'team',
  reportmissed: (c) => c.kind === 'missed',
  // The two one-time tips: on the first reply email, and on the first ghosting.
  tipreply: (c, i) => i === 0 && c.kind !== 'missed' && !c.ghosted,
  tipghost: (c) => c.ghosted,
};

/**
 * The report scenes keep the card's countdown line, which ?still would
 * hide (it fakes reduced motion), and freeze it part-way down.
 */
const timedCards = scene in CARD_SCENES && params.has('still');
if (timedCards) {
  const style = document.createElement('style');
  style.textContent = '.report-countdown{transform:scaleX(0.6)!important}';
  document.head.append(style);
}

/** The play screen at `hour`, with moves made up to hour `upTo`. */
const play = (hour: number, upTo = hour - 1, archive = false) => (
  <PlayScreen
    puzzle={puzzle}
    saved={{ hour, assignments: playUpTo(upTo) }}
    submitting={false}
    archive={archive}
    onFinish={() => undefined}
    {...(timedCards ? { timedCards: true } : {})}
    frozenClock={params.has('still')}
  />
);

/** The first hour (moves made up to the hour before) where this holds. */
const firstHour = (want: (hour: number) => boolean, fallback: number): number =>
  HOURS.find(want) ?? fallback;

const itemsAt = (hour: number, upTo = hour - 1) => boardItems(puzzle, hour, playUpTo(upTo));

/** The hour the team post is open with nobody sent yet. */
const teamHour = (): number =>
  firstHour((h) => itemsAt(h).some((i) => i.state === 'open' && i.job.team), 2);

/** The hour the Big Tech post is open with nobody sent yet (&live: the fixture shift has none). */
const bigHour = (): number =>
  firstHour((h) => itemsAt(h).some((i) => i.state === 'open' && i.job.tier === 'big'), 2);

/** An hour with an ordinary open post and someone free to send. */
const postHour = (): number =>
  firstHour(
    (h) =>
      h > 0 &&
      itemsAt(h).some((i) => i.state === 'open' && !i.job.team) &&
      [...statesAt(puzzle, playUpTo(h - 1), h).values()].some((s) => s.where === 'lobby'),
    1
  );

/** The first hour someone is back in the lobby with their trait known. */
const revealedHour = (): number =>
  firstHour(
    (h) =>
      [...statesAt(puzzle, playUpTo(h - 1), h).values()].some((s) => s.where === 'lobby' && s.traitKnown),
    2
  );

/** The hour with the most going on: open posts, interviews running and closed posts. */
const busiest = (): number =>
  [2, 3, 4, 5, 6]
    .map((h) => {
      const items = itemsAt(h);
      const count = (state: string) => Math.min(2, items.filter((i) => i.state === state).length);
      return { h, score: count('open') * 2 + count('out') * 3 + count('done') };
    })
    .sort((a, b) => b.score - a.score)[0]?.h ?? 4;

/** An hour with a send that can still be called back. */
const sentHour = (): number => firstHour((h) => h > 0 && MOVES.some((m) => m.hour === h), 2);

/** The first hour with an empty seat in the lobby (the walk-in queue ran dry). */
const emptySeatHour = (): number =>
  firstHour((h) => {
    const states = [...statesAt(puzzle, playUpTo(h - 1), h).values()];
    return states.filter((s) => s.where === 'lobby' || s.where === 'interview').length < 5;
  }, 6);

const community = (players = 132): CommunityStats => {
  const picks: CommunityStats['picks'] = {};
  for (const job of puzzle.jobs) picks[job.id] = { missed: 12 };
  MOVES.forEach((move, i) => {
    picks[move.jobId] = { ...picks[move.jobId], [teamKey(move.workerIds)]: 9 + ((i * 17) % 60) };
  });
  return {
    day: FIXTURE_DAY,
    players,
    avgScore: 212,
    scoreCounts: { '320': 31, '410': 44, '480': 26, '560': 18, '640': 9, '700': 4 },
    picks,
    workerUse: Object.fromEntries(puzzle.workers.map((w, i) => [w.id, 40 + i * 23])),
    tomorrow: {
      burntOutId: puzzle.workers[2]?.id ?? null,
      firedUpId: puzzle.workers[0]?.id ?? null,
    },
  };
};

/**
 * The scripted shift's result. Until the engine applies chemistry, one
 * made-up hit is added to the first post two people were sent to, so the
 * chemistry line can be looked at. Dev preview only.
 */
/**
 * The career after today's shift. Promotion: Recruiter ($1,300) to Senior
 * Recruiter; without: Senior Recruiter all along ($3,600 before today).
 */
const previewCareer = (score: number, promo: boolean): Career => {
  const before = promo ? 1300 : 3600;
  return careerFrom({ fees: before + score, hires: 21, shifts: 6, lastDay: FIXTURE_DAY, lastFees: score });
};

const previewResult = (): ShiftResult => {
  const result = scoreShift(puzzle, MOVES);
  if (live || result.jobs.some((j) => j.chemistry.length > 0)) return result;
  const target = result.jobs.find((j) => j.workerIds.length >= 2);
  const [a, b] = target?.workerIds ?? [];
  if (target === undefined || a === undefined || b === undefined) return result;
  const bonus = 10;
  const line = stress
    ? '{a} and {b} both hate meetings. The interview took six minutes. The client called it aura and paid extra.'
    : '{a} and {b} both hate meetings. The interview took 6 minutes. The client called it aura.';
  return {
    ...result,
    score: result.score + bonus,
    perfectScore: Math.max(result.perfectScore, result.score + bonus),
    jobs: result.jobs.map((j) =>
      j === target
        ? { ...j, earned: j.earned + bonus, chemistry: [{ ruleId: 'preview', workerIds: [a, b], bonus, line }] }
        : j
    ),
  };
};

/** &post=team or &post=big: the post the tutorial scenes open. */
const tutPost = params.get('post');

const view = () => {
  const cardScene = CARD_SCENES[scene];
  if (cardScene !== undefined) {
    // The report moment: "Next hour" brings results back.
    const { hour, index } = findCard(cardScene);
    pressNext(150);
    // In motion a card first types its email and stamps it: one tap shows its result, the next moves on.
    const taps = params.has('still') ? index : index * 2;
    for (let i = 0; i < taps; i++) click('.report-layer', 400 + i * 150);
    return play(hour, hour);
  }
  switch (scene) {
    case 'post':
      // An ordinary post, one person picked.
      click('.map-slip[data-state="open"][data-team="false"]', 150);
      click(PICK, 450);
      return play(postHour());
    case 'postteam':
      // The team post, two of three picked: Send says what is missing.
      click('.map-slip[data-state="open"][data-team="true"]', 150);
      click(`${PICK}[aria-pressed="false"]`, 450);
      click(`${PICK}[aria-pressed="false"]`, 600);
      // On a phone the picks go through the CV layer: open, Pick, back, twice.
      click(HAND_FREE, 450);
      click('.cv-primary', 550);
      click('.cv-layer-back', 650);
      click(`${HAND_FREE}[data-picked="false"]`, 750);
      click('.cv-primary', 850);
      click('.cv-layer-back', 950);
      return play(teamHour());
    case 'postcv':
      // Phones: an applicant's CV opened as its own layer over the desk.
      click('.map-slip[data-state="open"][data-team="false"]', 150);
      click(HAND_FREE, 450);
      return play(postHour());
    case 'bigtech':
      // The map with the golden tower on it.
      return play(bigHour());
    case 'postbig':
      // The Big Tech post's sheet.
      click('.map-slip[data-state="open"][data-tier="big"]', 150);
      return play(bigHour());
    case 'applicant':
      click('.lobby .tcard', 150);
      return play(0);
    case 'applicantrevealed':
      click('.lobby .tcard:has(.tcard-band[data-kind="known"])', 150);
      return play(revealedHour());
    case 'tut1':
    case 'tut2':
    case 'tut3':
    case 'tut4':
    case 'tut5': {
      // The guided first hire, one scene per step: the map, "What they
      // want", the hand, the opened CV (phones) or the lifted card, and the
      // live clock after the send. &post=team or &post=big runs it on the
      // team post or the Big Tech post instead of the day's first post.
      const step = Number(scene.slice(3));
      const slip =
        tutPost === 'team'
          ? '.map-slip[data-state="open"][data-team="true"]'
          : tutPost === 'big'
            ? '.map-slip[data-state="open"][data-tier="big"]'
            : '.map-slip[data-state="open"]';
      if (step >= 2) click(slip, 150);
      if (step >= 3) click('.tut-next', 450);
      if (step >= 4) {
        click(HAND_FREE, 600);
        click(PICK, 600);
      }
      if (step >= 5) {
        click('.cv-layer .cv-primary', 750);
        click('.send-btn', 900);
      }
      return play(tutPost === 'team' ? teamHour() : tutPost === 'big' ? bigHour() : 0);
    }
    case 'howto':
      // The "?" button's sheet.
      click('.topbar button[aria-label="How to play"]', 150);
      return play(0);
    case 'mid':
      return play(busiest());
    case 'sent':
      click('.map-slip[data-state="sent"]', 150);
      return play(sentHour(), sentHour());
    case 'done':
      click('.city-done', 150);
      return play(busiest());
    case 'emptyseat':
      return play(emptySeatHour());
    case 'lasthour':
      return play(7);
    case 'archive':
      return play(2, 1, true);
    case 'result':
    case 'resultpromo':
    case 'resultopen':
    case 'resultnostats':
    case 'resultfew':
    case 'resultlocal':
    case 'resultarchive': {
      // resultopen: every interview listed; resultnostats: nobody else has finished yet.
      if (scene === 'resultopen') click('.all-toggle', 150);
      const result = previewResult();
      const local = scene === 'resultlocal';
      return (
        <ResultScreen
          puzzle={puzzle}
          view={{
            result,
            player: local
              ? null
              : {
                  username: 'preview',
                  streak: 3,
                  bestStreak: 5,
                  career: previewCareer(result.score, scene === 'resultpromo'),
                  result,
                  assignments: null,
                },
            community: local || scene === 'resultnostats' ? null : community(scene === 'resultfew' ? 3 : 132),
            local,
            fresh: true,
          }}
          archive={
            scene === 'resultarchive'
              ? { todayPostUrl: 'https://reddit.com/r/nowhiring/comments/abc' }
              : null
          }
          onRefresh={() => Promise.resolve(true)}
        />
      );
    }
    case 'splash':
      // The feed view, before (or without) the server's answer.
      return <Splash />;
    case 'splashrank':
    case 'splashplayed':
      // The feed view once the server has answered: today's headline, the
      // crowd and the rank; splashplayed: already played today (report button, countdown).
      return (
        <Splash
          preview={{
            shiftNumber: puzzle.shiftNumber,
            result: scene === 'splashplayed' ? previewResult() : null,
            archive: null,
            career: careerFrom({ fees: 4120, hires: 37, shifts: 9, lastDay: '', lastFees: 0 }),
            // The fixture shift has no Big Tech post: the headline comes from the real day.
            headline: dailyHeadline(generatePuzzle(FIXTURE_DAY, { burntOutId: null, firedUpId: null })),
            clockedIn: 1284,
            streak: 4,
          }}
        />
      );
    case 'loading':
      return <LoadingScreen error={null} onRetry={() => undefined} />;
    case 'loaderror':
      return (
        <LoadingScreen
          error="Could not reach the agency. Check your connection."
          onRetry={() => undefined}
        />
      );
    case 'start':
      return play(0);
    case 'board':
    default:
      // The board with the team post on it.
      return play(teamHour());
  }
};

const root = document.getElementById('root');
if (root && frame) {
  document.body.style.margin = '0';
  createRoot(root).render(
    <iframe
      title="preview"
      src={`preview.html?scene=${scene}&still${fonts === null ? '' : `&fonts=${fonts}`}${stress ? '&stress' : ''}${live ? '&live' : ''}${tutPost === null ? '' : `&post=${tutPost}`}`}
      width={Number(frame[1])}
      height={Number(frame[2])}
      style={{ border: 0, display: 'block' }}
    />
  );
} else if (root) {
  startFitText();
  createRoot(root).render(<StrictMode>{view()}</StrictMode>);
}
