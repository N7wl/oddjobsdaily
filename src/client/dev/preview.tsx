// Dev-only: renders the play and result screens in fixed states with mock
// data, for checking the layout by eye and taking screenshots. Never
// bundled into the app (see vite.config.ts in this folder).
import '../index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { canAssign, generatePuzzle, scoreShift } from '../../shared/engine';
import type { Assignment, CommunityStats, Puzzle } from '../../shared/types';
import { PlayScreen } from '../components/PlayScreen';
import { ResultScreen } from '../components/ResultScreen';

const DAY = '2026-12-08';
const puzzle: Puzzle = generatePuzzle(DAY, { burntOutId: 'bruno', firedUpId: 'pip' });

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

const params = new URLSearchParams(window.location.search);
const scene = params.get('scene') ?? 'map';
// ?frame=360x640 shows the scene in an iframe of exactly that size, since a
// headless browser window cannot be made narrower than about 500px.
const frame = /^(\d+)x(\d+)$/.exec(params.get('frame') ?? '');

// ?still: no animations, so a screenshot never catches a sheet mid-slide.
if (params.has('still')) {
  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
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
      src={`preview.html?scene=${scene}&still`}
      width={Number(frame[1])}
      height={Number(frame[2])}
      style={{ border: 0, display: 'block' }}
    />
  );
} else if (root) {
  createRoot(root).render(<StrictMode>{view()}</StrictMode>);
}
