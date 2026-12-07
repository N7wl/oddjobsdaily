// Dev-only: renders the play and result screens in fixed states with mock
// data, for checking the layout by eye and taking screenshots. Never
// bundled into the app (see vite.config.ts in this folder).
import '../index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startFitText } from '../lib/fitText';
import { JOBS, WILDCARDS, WORKERS } from '../../shared/content';
import {
  canAssign,
  dealWildcard,
  generatePuzzle,
  generatePuzzleFrom,
  previewRating,
  scoreShift,
  wildcardOf,
} from '../../shared/engine';
import { cardsFor } from '../lib/feedback';
import { reportJobs } from '../lib/shiftState';
import { loadProgress } from '../lib/storage';
import type { Assignment, CommunityStats, Puzzle, ScoringMove } from '../../shared/types';
import { PlayScreen } from '../components/PlayScreen';
import { LoadingScreen } from '../components/LoadingScreen';
import { ResultScreen } from '../components/ResultScreen';
import { Splash } from '../components/Splash';

const params = new URLSearchParams(window.location.search);
const scene = params.get('scene') ?? 'map';

/**
 * ?wildcard=mogger|opentowork|larper picks the first day from Dec 8 whose
 * wildcard it is. The move scenes pick the wildcard they need by default.
 */
const SCENE_WILDCARD: Record<string, string> = {
  mogged: 'mogger',
  announced: 'larper',
  announcedflop: 'larper',
  requirements: 'opentowork',
};
const wildId = params.get('wildcard') ?? SCENE_WILDCARD[scene] ?? null;
const dayWith = (id: string | null): string => {
  for (let i = 0; i < 30; i++) {
    const day = new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
    if (id === null || dealWildcard(day, WILDCARDS)?.id === id) return day;
  }
  return '2026-12-08';
};
const DAY = dayWith(wildId);

/**
 * ?stress: the widest content the game can show at once, to check that
 * nothing clips. The five workers with the longest names and quirk tags,
 * both day ribbons on long names, every job paying the most any job pays
 * and carrying one of the three longest titles.
 */
const stressPuzzle = (): Puzzle => {
  // Four regulars and the wildcard with the longest name (Open To Work),
  // unless another one was asked for.
  const ids = ['doris', 'dave', 'finch', 'bruno'];
  const roster = WORKERS.filter((w) => ids.includes(w.id));
  const wild = WILDCARDS.filter((w) => w.id === (wildId ?? 'opentowork'));
  const base = generatePuzzleFrom(DAY, { burntOutId: 'doris', firedUpId: 'dave' }, roster, JOBS, wild);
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

const INTRO_SCENES = ['spin', 'wildcard'];
try {
  if (scene.startsWith('tips')) localStorage.removeItem('ojd:v3:coach');
  else localStorage.setItem('ojd:v3:coach', '1');
  // The start-of-shift wildcard card only on its own scenes.
  if (INTRO_SCENES.includes(scene)) localStorage.removeItem(`ojd:v3:wildcard:${puzzle.day}`);
  else localStorage.setItem(`ojd:v3:wildcard:${puzzle.day}`, '1');
  // Saved progress starts empty, unless &resume asks to load it like the
  // app does after a reload.
  if (!params.has('resume')) localStorage.removeItem(`ojd:v3:${puzzle.day}`);
} catch {
  // ignore
}

const wild = wildcardOf(puzzle.workers);

/** Every team of the shift's workers that includes `id`, smallest first. */
const teamsWith = (id: string): string[][] => {
  const others = puzzle.workers.map((w) => w.id).filter((w) => w !== id);
  const out: string[][] = [];
  for (let mask = 0; mask < 1 << others.length; mask++) {
    out.push([id, ...others.filter((_, i) => (mask & (1 << i)) !== 0)]);
  }
  return out.sort((a, b) => a.length - b.length);
};

/**
 * One assignment that uses the wildcard's move: Mogger alone on a job
 * arriving after 9am, or Larper on a team that goes great (or, for the
 * flop, Larper alone on a job that does not), sent the hour it arrives.
 */
const moveAssignment = (flop = false): Assignment | null => {
  const move = wild?.move;
  if (wild === undefined || (move !== 'mog' && move !== 'announce')) return null;
  for (const job of puzzle.jobs) {
    if (job.arrives < 1) continue;
    const teams = move === 'mog' ? [[wild.id]] : flop ? [[wild.id]] : teamsWith(wild.id);
    for (const workerIds of teams) {
      const rating = previewRating(puzzle, workerIds, job.id);
      if (move === 'announce' && (rating === 'great') === flop) continue;
      const a: Assignment = { jobId: job.id, workerIds, hour: job.arrives, move };
      if (canAssign(puzzle, [], a)) return a;
    }
  }
  return null;
};

/** The result's assignments with the move used on one of them. */
const withMove = (list: Assignment[]): Assignment[] => {
  const move: ScoringMove | null = wild?.move === 'mog' || wild?.move === 'announce' ? wild.move : null;
  if (wild === undefined || move === null) return list;
  const at = list.findIndex((a) => a.workerIds.includes(wild.id));
  const old = list[at];
  if (old === undefined) return list;
  const used: Assignment =
    move === 'mog' ? { ...old, workerIds: [wild.id], move } : { ...old, move };
  return list.map((a, i) => (i === at ? used : a));
};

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
const timedCards =
  ['report', 'reportbad', 'mogged', 'announced', 'announcedflop'].includes(scene) && params.has('still');
if (timedCards) {
  const style = document.createElement('style');
  style.textContent = '.report-countdown{transform:scaleX(0.6)!important}';
  document.head.append(style);
}

/** The play screen at `hour`, with moves made up to hour `upTo`. */
const resumed = params.has('resume') ? loadProgress(puzzle) : null;
const play = (hour: number, upTo = hour - 1, archive = false, list = playUpTo(upTo), peek?: string) => (
  <PlayScreen
    puzzle={puzzle}
    saved={resumed ?? (peek === undefined ? { hour, assignments: list } : { hour, assignments: list, peek })}
    submitting={false}
    archive={archive}
    onFinish={() => undefined}
    {...(timedCards ? { timedCards: true } : {})}
    {...(scene === 'spin' ? { introSpin: true } : {})}
  />
);

/** The report moment for the job the move was used on. */
const moveReport = (flop = false) => {
  const a = moveAssignment(flop);
  if (a === null) return play(1);
  const job = puzzle.jobs.find((j) => j.id === a.jobId);
  const back = a.hour + (job?.duration ?? 1);
  if (back > 7) return play(a.hour, a.hour, false, [a]);
  pressNext(150);
  return play(back - 1, back - 1, false, [a]);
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
    case 'tipswild':
      // The wildcard tip, after a slip, a pick and Send.
      click('.slip[data-state="open"]', 150);
      click('.pick[data-away="false"]', 450);
      click('.sheet-body .btn-primary', 750);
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
    case 'spin':
    case 'wildcard':
      // The start of the shift: the spin held part-way, or the card it lands on.
      return play(0, -1);
    case 'wcworker':
      click('.badge[data-wildcard]', 150);
      return play(1);
    case 'wcticket': {
      // A ticket with the wildcard picked: "Mog it" / "Announce it" beside
      // Send, or "Read the requirements" on an Open To Work day.
      const hour = firstBusyHour();
      click('.slip[data-state="open"]', 150);
      if (wild?.move === 'mog' || wild?.move === 'announce') click('.pick[data-away="false"]:last-child', 450);
      return play(hour, hour - 1, false, []);
    }
    case 'requirements': {
      // Open To Work read the first open ticket's requirements.
      const job = puzzle.jobs.find((j) => j.arrives === 0);
      click(`.slip[data-job-id="${job?.id ?? ''}"]`, 150);
      return play(0, -1, false, [], job?.id);
    }
    case 'mogged':
    case 'announced':
      return moveReport();
    case 'announcedflop':
      return moveReport(true);
    case 'worker':
      click('.badge', 150);
      return play(3);
    case 'archive':
      return play(2, 1, true);
    case 'result':
    case 'resultfew':
    case 'resultarchive': {
      const list = params.has('move') ? withMove(playUpTo(7)) : playUpTo(7);
      const result = scoreShift(puzzle, list);
      if (params.has('move') && wild?.move === 'requirements') {
        localStorage.setItem(`ojd:v3:${puzzle.day}`, JSON.stringify({ hour: 7, assignments: list, peek: puzzle.jobs[1]?.id }));
      }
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
      src={`preview.html?scene=${scene}&still${fonts === null ? '' : `&fonts=${fonts}`}${params.has('stress') ? '&stress' : ''}${params.has('wildcard') ? `&wildcard=${params.get('wildcard') ?? ''}` : ''}${params.has('move') ? '&move' : ''}`}
      width={Number(frame[1])}
      height={Number(frame[2])}
      style={{ border: 0, display: 'block' }}
    />
  );
} else if (root) {
  startFitText();
  createRoot(root).render(<StrictMode>{view()}</StrictMode>);
}
