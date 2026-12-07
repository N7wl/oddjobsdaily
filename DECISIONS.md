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
- **Greedy player (quality gate).** v1 only, replaced in v2 (see below).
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

## Decisions made by the agents during the build

- **Worker order** in a puzzle follows roster order, so the tray is stable from day to day.
- **Stars** are compared in whole numbers (`score*10 >= perfect*9` and so on) to avoid rounding
  errors at the 90/70/40% lines.
- **A stored play is a Redis hash field written with `hSetNX`.** Only the request that wins the
  write counts towards stats and streak, which makes the first submission final.
- **Post creation lock** (`lock:post:{day}`) stops the menu item, install trigger and daily job
  from making two posts for one day.
- **Share comment.** Posted with `runAs: 'USER'` and the `SUBMIT_COMMENT` user-action
  permission. Per the Devvit docs, until the app is approved this posts from the app account for
  everyone except the app owner; in that case the comment is prefixed with `u/<name>'s shift:`.
  The comment is top-level on the post, as the spec says.
- **Content text is plain ASCII** and the tag floor is 8 jobs per tag (spec minimum is 5).
- **Outcome line length** is measured with the `{worker}` placeholder in place, so a rendered
  line can run a few characters over 120 with a long name. Lines wrap in the result card.
- **Logged-out players** who finish a shift see a locally scored result; it is not saved, so a
  reload puts them back at the last hour.
- **"Next hour" asks for a second tap** only when a job about to expire could still be taken by
  a free worker.
- **Template leftovers removed:** counter routes and hook, example form, snoo image, footer links.

## v2: teams (2026-12-07)

v1 is tagged `v1-solo`. Work was done on branch `teams`, then merged into `main` with `--no-ff`,
so every commit on `main`'s first-parent line builds. The devvit CLI's edits to `devvit.json`
and `package.json` (dev subreddit, formatting) were checked for secrets (none) and committed
on their own first.

### Rules

- **Team needs are per skill.** A teamMax 2 job needs 6-9 in each needed skill, a teamMax 3
  job 9-13. Reading "6-9" as a total split over two skills would let one worker do most
  crew jobs alone.
- **A worker never lowers a team.** Each member's effective skill counts as at least 0 in
  the team sum, so adding a weak worker cannot shrink a need bar.
- **Leader** is `workerIds[0]`, the first worker tapped. `{worker}` is the leader's name;
  `{team}` lists every member in that order ("A", "A and B", "A, B and C"). `JobResult`
  keeps the submitted order. In a missed line both placeholders become "Nobody".
- **Greedy player.** Each hour, each waiting job in arrival order takes the free team (size
  1..teamMax) with the lowest shortfall; ties go to the smaller team, then roster order. So
  the smallest great team wins when one exists. It never sends a team that would earn 0:
  the job waits instead (the user's call: a real player would not send it).
- **Per-shift mix.** ceil(n/2) jobs are teamMax 1, the rest are crew jobs, topped up from
  the other kind if the pool runs short. Generation needs at least 12 jobs in the pool.
- **Generation constants.** 12, 13 or 14 jobs with equal chance; 2 or 3 arrive at 9am; later
  arrivals use three slots per hour for hours 1-6; patience is 1 (25%) or 2 (75%).
  `MAX_GENERATION_TRIES` is 60. Raw candidates pass the gate only about 15% of the time,
  because the greedy player is strong (median about 85% of perfect). Each try costs well
  under 1 ms.
- **`teamSkills` / `previewRating`** count a repeated id once and do not check teamMax or
  availability (that is `canAssign`'s job). `teamLabel([])` is `''`.
- **Solver.** Exact. For each job it keeps only minimal paying teams: no member can be
  dropped without lowering the pay. Workers whose pay tables are symmetric under swapping
  are merged. It uses a per-state bound (pay so far plus each reachable job's best pay), so
  the memo stores only exact values. It matched a brute-force solver on 470 random small
  cases.

### Content

- Crew jobs: 15 converted (they keep their ids and stay in their skill files) and 15 new ones
  in `jobs-crew.ts` (`CREW_JOBS`). The pool is 75 jobs: 45 solo, 18 teamMax 2, 12 teamMax 3.
- Three converted titles changed: "Tug of War, Three Short", "Quiz Night Ringers",
  "Charity Abseil Encouragers".
- Difficulty for pay bands is the sum of needs plus 2 x (duration - 1).
- No job lasts 4 hours yet. Crew jobs are mostly 1-2 hours.
- No single worker (normal status) rates great on a crew job. On teamMax 3 jobs at most 15% of
  pairs may rate great. Every crew job has at least 2 smallest great teams.
- The v1 spread tests (main skill, two-skill share, levels) now apply to solo jobs only.
  The "right pick / wrong pick somewhere" thresholds are scaled to 6 and 4.
- Lines using `{team}` are capped at 105 characters, measured with the placeholder in place.
  A rendered line can reach about 140 characters with three long names; lines wrap.

### Server

- **Every per-day Redis key is versioned** (`puzzle:v2:`, `stats:v2:`, `picks:v2:`, `use:v2:`,
  `played:v2:`, `shared:v2:`), not just the puzzle. Otherwise a v1 play stored today with
  `workerId` would fail the new guards and mix into v2 stats. Post mappings, the post lock
  and `user:` streaks stay unversioned. A player who played v1 today keeps a correct streak,
  because the streak never moves twice in a day.
- The first v2 day has no community modifiers (there is no v2 puzzle for the day before).
- Picks fields are `${jobId}|${teamKey}` or `${jobId}|missed`, split on the first "|".
  Picks for jobs outside the puzzle and zero counts are dropped.
- A submission that sends the same job twice gets 400 "A job can only take one team" before
  scoring. Only jobId, workerIds and hour are stored. Ids longer than 64 characters are
  rejected.

### Client

- `JobBoard.tsx` is a display-only component with every input passed as props, so a town map
  view can replace it later. `TeamPanel.tsx` is the crew sheet and replaces the preview
  strip while a job is selected.
- At teamMax a new worker tap does nothing; badges and the panel hint say "Crew full".
- With no job selected, tapping a badge shows that worker's details. Undo is by tapping the
  sent ticket only, and only in the hour it was sent.
- "Next hour" asks for a second tap only if an expiring job could still get a team from free
  workers that earns more than 0.
- The predicted stamp reads "no crew yet" for an empty team instead of DISASTER.
- Need bars scale to the need, capped at 100%; the number shows any overshoot ("11/9").
- localStorage keys (progress and coach marks) moved to the `ojd:v2:` prefix, so v1 progress
  is dropped and returning players see the new tips once.
- The burnout teaser says "on N jobs today", because use counts each member once per job.
