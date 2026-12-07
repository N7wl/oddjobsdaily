// Dev-only: renders the play and result screens in fixed states with mock
// data, for checking the layout by eye and taking screenshots. Never
// bundled into the app (see vite.config.ts in this folder).
import '../index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startFitText } from '../lib/fitText';
import { JOBS, WORKERS } from '../../shared/content';
import { canAssign, generatePuzzle, generatePuzzleFrom, scoreShift } from '../../shared/engine';
import { cardsFor } from '../lib/feedback';
import { reportJobs } from '../lib/shiftState';
import type { Assignment, CommunityStats, Puzzle } from '../../shared/types';
import { PlayScreen } from '../components/PlayScreen';
import { LoadingScreen } from '../components/LoadingScreen';
import { ResultScreen } from '../components/ResultScreen';
import { Splash } from '../components/Splash';

const DAY = '2026-12-08';
const params = new URLSearchParams(window.location.search);

/**
 * ?stress: the widest content the game can show at once, to check that
 * nothing clips. The five workers with the longest names and quirk tags,
 * both day ribbons on long names, every job paying the most any job pays
 * and carrying one of the three longest titles.
 */
const stressPuzzle = (): Puzzle => {
  const ids = ['doris', 'dave', 'finch', 'bruno', 'gus'];
  const roster = WORKERS.filter((w) => ids.includes(w.id));
  const base = generatePuzzleFrom(DAY, { burntOutId: 'doris', firedUpId: 'dave' }, roster, JOBS);
  const maxPay = Math.max(...JOBS.map((j) => j.pay));
  const titles = JOBS.map((j) => j.title)
    .sort((a, b) => b.length - a.length)
    .slice(0, 3);
  const jobs = base.jobs.map((j, i) => ({ ...j, pay: maxPay, title: titles[i % 3] ?? j.title }));
  return { ...base, jobs, perfectScore: maxPay * jobs.length };
};

const puzzle: Puzzle = params.has('stress')
  ? stressPuzzle()
  : generatePuzzle(DAY, { burntOutId: 'bruno', firedUpId: 'pip' });

/**
 * A plausible, legal set of moves up to `hour`: most jobs get the first
 * free workers in roster order (one per intended crew slot), every third
 * job is left alone so some slips stay open or leave with no team.
 */
const playUpTo = (hour: number): Assignment[] => {
  const done: Assignment[] = [];
  let k = 0;
  for (let t = 0; t <= hour; t++) {
    for (const job of puzzle.jobs) {
      if (job.arrives !== t) continue;
      k++;
      if (k % 3 === 0) continue;
      for (let start = 0; start < puzzle.workers.length; start++) {
        const ids = puzzle.workers
          .slice(start)
          .map((w) => w.id)
          .filter((id) => canAssign(puzzle, done, { jobId: job.id, workerIds: [id], hour: t }))
          .slice(0, job.teamMax);
        const next: Assignment = { jobId: job.id, workerIds: ids, hour: t };
        if (ids.length > 0 && canAssign(puzzle, done, next)) {
          done.push(next);
          break;
        }
      }
    }
  }
  return done;
};

const scene = params.get('scene') ?? 'map';
// ?frame=360x640 shows the scene in an iframe of exactly that size, since a
// headless browser window cannot be made narrower than about 500px.
const frame = /^(\d+)x(\d+)$/.exec(params.get('frame') ?? '');

// ?still: no animations, so a screenshot never catches a sheet mid-slide.
if (params.has('still')) {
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
  fallback: '--font-sign:serif;--font-type:monospace,monospace;--font-label:sans-serif',
  wide: "--font-sign:Georgia,serif;--font-type:'Courier New',monospace;--font-label:Verdana,sans-serif",
};
const fontStack = fonts === null ? undefined : FONT_STACKS[fonts];
if (fontStack !== undefined) {
  const style = document.createElement('style');
  style.textContent = `:root,:host{${fontStack.replaceAll(';', '!important;')}!important}`;
  document.head.append(style);
}

try {
  if (scene.startsWith('tips')) localStorage.removeItem('ojd:v3:coach');
  else localStorage.setItem('ojd:v3:coach', '1');
} catch {
  // ignore
}

const click = (selector: string, delay: number, lowest = false) =>
  window.setTimeout(() => {
    const all = [...document.querySelectorAll(selector)];
    const el = lowest
      ? all.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0]
      : all[0];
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

/**
 * The hour whose "Next hour" brings back the most reports, preferring one
 * with a bad result among them, so the report card scenes have variety.
 */
const reportHour = (): number =>
  [1, 2, 3, 4, 5, 6]
    .map((h) => {
      const cards = cardsFor(reportJobs(puzzle, h + 1, playUpTo(h)), h + 1);
      const bad = cards.some((c) => c.result.rating === 'disaster' || c.result.rating === 'missed');
      const teams = cards.filter((c) => c.result.workerIds.length > 0).length;
      return { h, score: cards.length * 2 + (bad ? 3 : 0) + (teams > 0 ? 2 : 0) };
    })
    .sort((a, b) => b.score - a.score)[0]?.h ?? 3;

/** How many cards come before the first bad one in the report scene. */
const firstBadCard = (): number => {
  const h = reportHour();
  const cards = cardsFor(reportJobs(puzzle, h + 1, playUpTo(h)), h + 1);
  return Math.max(
    0,
    cards.findIndex((c) => c.result.rating === 'disaster' || c.result.rating === 'missed')
  );
};

/**
 * The report scenes keep the card's countdown line, which ?still would
 * hide (it fakes reduced motion), and freeze it part-way down.
 */
const timedCards = (scene === 'report' || scene === 'reportbad') && params.has('still');
if (timedCards) {
  const style = document.createElement('style');
  style.textContent = '.report-countdown{transform:scaleX(0.6)!important}';
  document.head.append(style);
}

/** The play screen at `hour`, with moves made up to hour `upTo`. */
const play = (hour: number, upTo = hour - 1, archive = false) => {
  const assignments = playUpTo(upTo);
  return (
    <PlayScreen
      puzzle={puzzle}
      saved={{ hour, assignments }}
      submitting={false}
      archive={archive}
      onFinish={() => undefined}
      {...(timedCards ? { timedCards: true } : {})}
    />
  );
};

const community = (players = 132): CommunityStats => {
  const picks: CommunityStats['picks'] = {};
  for (const job of puzzle.jobs) picks[job.id] = { missed: 12 };
  return {
    day: DAY,
    players,
    avgScore: 512,
    picks,
    workerUse: Object.fromEntries(puzzle.workers.map((w, i) => [w.id, 40 + i * 23])),
    tomorrow: {
      burntOutId: puzzle.workers[4]?.id ?? null,
      firedUpId: puzzle.workers[0]?.id ?? null,
    },
  };
};

/** The first hour after 9am with a new job and someone free (for the open ticket). */
const firstBusyHour = (): number =>
  [1, 2, 3, 4].find((h) => puzzle.jobs.some((j) => j.arrives === h)) ?? 1;

/** The hour with the most strings and stamps on the map. */
const busiest = (): number =>
  [2, 3, 4, 5, 6]
    .map((h) => {
      const as = playUpTo(h);
      const strings = as.filter((a) => {
        const job = puzzle.jobs.find((j) => j.id === a.jobId);
        return job !== undefined && a.hour + job.duration > h;
      }).length;
      const stamps = as.filter((a) => {
        const job = puzzle.jobs.find((j) => j.id === a.jobId);
        return job !== undefined && a.hour + job.duration === h;
      }).length;
      return { h, score: strings * 2 + stamps };
    })
    .sort((a, b) => b.score - a.score)[0]?.h ?? 4;

const view = () => {
  switch (scene) {
    case 'sheet':
      click('.slip[data-state="open"]', 150);
      click('.pick[data-away="false"]', 450);
      click('.pick[data-away="false"][aria-pressed="false"]', 600);
      return play(firstBusyHour());
    case 'sheetlow':
      // A slip low on the map: the map slides up to keep it in view.
      click('.slip[data-state="open"]', 150, true);
      return play(3);
    case 'tips2':
      click('.slip[data-state="open"]', 150);
      return play(0);
    case 'tips3':
      click('.slip[data-state="open"]', 150);
      click('.pick[data-away="false"]', 450);
      return play(0);
    case 'mid':
      return play(busiest(), busiest());
    case 'sent':
      click('.slip[data-state="sent"]', 150);
      return play(busiest(), busiest());
    case 'reports':
      click('.reports-tab', 150);
      return play(5);
    case 'report':
      // The report moment: "Next hour" brings teams back.
      pressNext(150);
      return play(reportHour(), reportHour());
    case 'reportbad': {
      // The same hour, moved on to its first disaster or missed job.
      pressNext(150);
      const skips = firstBadCard();
      for (let i = 0; i < skips; i++) click('.report-layer', 400 + i * 150);
      return play(reportHour(), reportHour());
    }
    case 'pace':
      return play(5, 4);
    case 'worker':
      click('.badge', 150);
      return play(3);
    case 'archive':
      return play(2, 1, true);
    case 'result':
    case 'resultfew':
    case 'resultarchive': {
      const result = scoreShift(puzzle, playUpTo(7));
      return (
        <ResultScreen
          puzzle={puzzle}
          view={{
            result,
            player: {
              username: 'preview',
              streak: 3,
              bestStreak: 5,
              result,
              assignments: null,
            },
            community: community(scene === 'resultfew' ? 3 : 132),
            local: false,
            fresh: true,
          }}
          archive={
            scene === 'resultarchive'
              ? { todayPostUrl: 'https://reddit.com/r/oddjobsdaily/comments/abc' }
              : null
          }
          onRefresh={() => Promise.resolve(true)}
        />
      );
    }
    case 'splash':
      // The feed view, before (or without) the server's answer.
      return <Splash />;
    case 'loading':
      return <LoadingScreen error={null} onRetry={() => undefined} />;
    case 'loaderror':
      return (
        <LoadingScreen
          error="Could not reach the office. Check your connection."
          onRetry={() => undefined}
        />
      );
    case 'tips':
    case 'map':
    default:
      return play(scene === 'map' ? 1 : 0);
  }
};

const root = document.getElementById('root');
if (root && frame) {
  document.body.style.margin = '0';
  createRoot(root).render(
    <iframe
      title="preview"
      src={`preview.html?scene=${scene}&still${fonts === null ? '' : `&fonts=${fonts}`}${params.has('stress') ? '&stress' : ''}`}
      width={Number(frame[1])}
      height={Number(frame[2])}
      style={{ border: 0, display: 'block' }}
    />
  );
} else if (root) {
  startFitText();
  createRoot(root).render(<StrictMode>{view()}</StrictMode>);
}
