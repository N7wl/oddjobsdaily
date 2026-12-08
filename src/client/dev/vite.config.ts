// Dev-only preview server for the play and result screens with mock data.
// Not part of the app: the real build (vite.config.ts at the repo root)
// only bundles the entrypoints listed in devvit.json.
//
// Run from the repo root:
//   npx vite --config src/client/dev/vite.config.ts
// then open http://localhost:5199/dev/preview.html?scene=board
// Scenes: board, start, post, postcv (phones: the CV layer), postteam, bigtech, postbig (both with &live), applicant, applicantrevealed, mid,
// sent, done, emptyseat, lasthour, archive, reports, reportrejected, reportghosted,
// reportteam, reportmissed, result, resultpromo, resultopen, resultnostats, resultfew, resultlocal, resultarchive,
// tut1, tut2, tut3, tut4, tut5 (the guided first hire, one per step: the map, "What they want", the hand,
// the opened CV, the live clock; add &post=team or &post=big for the team post or the Big Tech post),
// tipreply, tipghost (the two one-time tips), howto (the "?" sheet),
// splash, splashrank, splashplayed, loading, loaderror.
// Add &still (no motion, for screenshots), &fonts=fallback (generic
// families only) or &fonts=wide (Verdana, Courier New, Georgia) to check
// the layout without the bundled fonts, &stress for the longest texts the
// spec allows, and &live for the day's real generated puzzle instead of
// the scripted fixture shift.
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // The client folder is the root so Tailwind scans every component.
  root: 'src/client',
  plugins: [react(), tailwind()],
  server: { port: 5199, strictPort: true },
});
