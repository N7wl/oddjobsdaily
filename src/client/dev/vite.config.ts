// Dev-only preview server for the play and result screens with mock data.
// Not part of the app: the real build (vite.config.ts at the repo root)
// only bundles the entrypoints listed in devvit.json.
//
// Run from the repo root:
//   npx vite --config src/client/dev/vite.config.ts
// then open http://localhost:5199/dev/preview.html?scene=map
// Scenes: map, tips, tips2, tips3, sheet, sheetlow, mid, sent, reports,
// report, reportbad, pace, worker, archive, result, resultfew,
// resultarchive, splash, loading, loaderror, and for the wildcard: spin,
// wildcard, wcworker, wcticket, requirements, mogged, announced,
// announcedflop. Add &wildcard=mogger|opentowork|larper to pick the day's
// wildcard, and &move to a result scene to use its move.
// Add &fonts=fallback (generic families only) or &fonts=wide (Verdana,
// Courier New, Georgia) to check the layout without the bundled fonts, and
// &stress for the widest content (longest names, quirks, titles, pay).
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // The client folder is the root so Tailwind scans every component.
  root: 'src/client',
  plugins: [react(), tailwind()],
  server: { port: 5199, strictPort: true },
});
