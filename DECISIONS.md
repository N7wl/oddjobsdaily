# Decisions

Choices made without asking, newest last.

## Setup

- **Repo source.** No Devvit template existed on this PC, so the repo was made by cloning
  `github.com/reddit/devvit-template-react` (the official React template) into
  `C:\Users\amrog\source\oddjobsdaily`. The template's git history was dropped and a fresh
  `git init` was done so `origin` can be the private `oddjobsdaily` repo.
- **App name.** `devvit.json` and `package.json` use `oddjobsdaily`. If that name is taken on
  developers.reddit.com, change `name` in `devvit.json` to the name Reddit gives you.
- **AGENTS.md mentions tRPC, the template does not use it.** The template ships plain Hono
  routes and no `trpc.ts`. We keep plain Hono routes as instructed.
- **AGENTS.md command names are out of date.** The real scripts are `npm run test:types`,
  `npm run lint`, `npm run test:unit`, `npm run build`.
- **Lint script quoting.** `eslint 'src/**/*.{ts,tsx}'` became `eslint "src/**/*.{ts,tsx}"`
  because single quotes are not stripped by the Windows shell npm uses.
- **Explicit `.ts` import extensions inside `src/shared`.** Unit tests run with Node's type
  stripping, which needs real file extensions. `tools/tsconfig.base.json` therefore sets
  `allowImportingTsExtensions` and `emitDeclarationOnly` (tsc is only used for type checks;
  Vite does the real build).
- **Tests get their own tsconfig.** `tools/tsconfig.test.json` covers `src/shared/**/*.test.ts`
  with Node types, so non-test shared code stays free of Node globals.
- **`src/shared/api.ts` (template counter types) removed** in Step 1; `src/shared/types.ts`
  replaces it.

## Game rules where the spec was silent

- **Job order.** `puzzle.jobs` is sorted by arrival hour. `ShiftResult.jobs` has one entry per
  job in the same order.
- **Outcome lines.** great/ok/messy/disaster lines must contain `{worker}`. The `missed` line
  must not (nobody was sent); the engine swaps any stray `{worker}` there for "Nobody".
- **Jobs running past 5pm.** A job only has to be assigned inside its window. A long job
  started late still pays in full.
- **No clamping.** Effective skill can go below 1 or above 5 after quirk and status.
- **Greedy player (quality gate).** Each hour, each waiting job in puzzle order takes the free
  worker with the lowest shortfall (first in the worker list on ties), even if the result is poor.
- **"Closest" puzzle.** When no try passes the gate, keep the try with the smallest total
  distance outside the allowed ranges.
- **Share text stars.** Shown as filled and empty stars out of three, e.g. `★★☆`.
- **Testable generator.** `generatePuzzleFrom(day, mods, roster, jobPool)` holds the logic so
  tests can use fixtures; `generatePuzzle` calls it with the real content.
- **Content size.** Target is 60 jobs (spec minimum is 48).

## Server

- **Logged-out players** cannot submit (401 "Log in to clock in"); the client still shows a
  locally scored result without community data.
- **Broken streaks** display as 0 without a write: the streak counts only if the last played
  day is today or yesterday (UTC).
- **Users are keyed by Reddit user id**, not username.
- **One share comment per player per day.**
- **No commits by agents.** Agents edit only their own paths; the orchestrator commits and pushes.
- **Fonts.** System font stacks only, so nothing is fetched from the network and no font
  packages are added.
