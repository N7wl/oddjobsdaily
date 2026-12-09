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

## v3: hidden needs, free team size (2026-12-07)

v2 is tagged `v2-teams`. Work was done on branch `hidden-needs`, then merged into `main` with
`--no-ff`.

### Rules

- **teamMax stays in content as the intended crew size.** It drives needs and pay ranges, the
  solo/crew mix per shift and the content tests. It is never a limit and never shown.
- **Team size is 1 to 5** (`MAX_TEAM_SIZE` in the engine, `MAX_TEAM` in the server guard). A
  real shift has exactly 5 workers, so the cap only matters for test puzzles.
- **Stars** at 85/60/35%, compared in whole numbers (`score*20 >= perfect*17`, `score*5 >=
  perfect*3`, `score*20 >= perfect*7`). Tested at every line for perfect scores 1 to 2000.
- **Greedy player** tries free teams of every size; ties go to the smaller team, then roster
  order. It may send all 5 to one job if that has the lowest shortfall. It still knows the
  needs: it only measures how hard a day is.
- **Solver** is unchanged in method, now over teams of up to 5. Keeping only minimal paying
  teams stays exact, because adding a worker never lowers pay. A brute-force solver that
  keeps every paying team matched it on 1290 random cases.
- **Quality gate thresholds and `MAX_GENERATION_TRIES` (60) are unchanged.** The balance test
  now fails if fewer than 90% of 60 real-content days pass the gate.
- **Needs are hidden in the UI only.** The full puzzle, needs included, still reaches the
  client, which needs it to stamp returning teams and to score offline players.

### Server

- **Every per-day Redis key moved to v3** (`puzzle:v3:` and the rest). Today's v2 puzzle has
  no why lines and a perfect score computed with capped teams, so it cannot be reused. The
  first v3 day has no community modifiers. Streak keys are unversioned, and a player who
  played v2 today does not get the streak moved twice.

### Content

- 66 of 75 blurbs and one title rewritten ("Arcade Cabinet, Down the Steps": "pier" hinted at
  water). Every job has a `why` line of at most 90 characters.
- **One tag added:** tea-room-coach-party is now `food` + `crowds`; its outcome lines are about
  fifty coach passengers. No needs, crew sizes, durations, pay or lines changed.
- **Cue-word tests.** Per skill, per tag and for crew size there is a list of plain cue words.
  Every needed skill and tag must have a cue in the title or blurb; no job may cue a skill or
  tag it does not have (no red herrings); crew jobs must say one person is not enough ("bring a
  friend", "between you"), solo jobs must not; every cue word must be used somewhere.
- Titles, blurbs and why lines may not contain muscle, brains or charm (or variants); titles
  and blurbs may not contain digits.
- A group of children is `kids`, not `crowds`. Scene words do not make a tag: steps alone are
  not heights, a swan pedalo is not animals, a bakery nearby is not food.
- Where a blurb lost a detail its outcome lines still mention (the pedalo's sandwiches, the
  arcade's pier), the line reads as a surprise on the result screen.

### Client

- Play screen tickets show title, client, blurb, duration, pay and time left only. No bars,
  tag chips, crew marks or predicted rating; badges no longer show a "+N" or quirk-hit colour
  for the selected job, since both leaked needs and tags.
- The board shows, top to bottom: expired notice, "Back at X" reports stamped this hour, open
  tickets, "Out on jobs" (team and back time, no outcome), "Done earlier" (past reports). Earned
  total counts returned jobs only. Teams back at 5pm or later are stamped on the result screen.
- "Next hour" asks for a second tap when an expiring job has no team and someone is free, so
  the prompt never hints at fit.
- `canAssign` is the only legality check; a refused team shows a toast.
- The result screen reveals per job: team, stamp, line, tag chips, need bars against engine
  `teamSkills` (overshoot as "11/9", zeros when missed) and the why line.
- localStorage moved to `ojd:v3:`, so v2 progress is dropped and the new tips show once.

## v4 UI: the town map (2026-12-07)

The v3 job board is tagged `v3-board`. Work was done on branch `town-map`, then merged into
`main` with `--no-ff`. Only `src/client/**` changed (plus this file and `docs/screens/`);
rules, server, content and SPEC.md are untouched.

### Map

- **The town is Pennywick**, an invented name, drawn as inline SVG in ink on the paper sheet
  with a small seeded wobble so lines look hand-drawn and render the same everywhere. No
  external assets.
- **Layout is a 6 x 8 grid** (`src/client/lib/mapLayout.ts`). Landmarks sit in the outer two
  columns, each with its drawing in one cell and its 3 pin spots in the three cells next to
  it. The middle two columns hold the agency, the streets, the town name and the compass.
  Sea top left (lighthouse, harbour), hills top right (old mill), fields bottom right (farm).
- **Positions are fractions of the sheet**, so the drawing stretches to any phone; slips and
  drawings keep a fixed pixel size. The grid is sized for the smallest sheet a 360 x 640
  phone gives (348 x 432); a unit test checks that no slip footprint (pin and tilt included),
  drawing or the agency overlap at that size. On a smaller sheet everything shrinks by
  `mapScale`, so it still never overlaps (text can then drop below 12px, only on screens under
  360 x 640).
- **Pin spots are handed out by replaying the shift from 9am.** A job keeps the spot it got
  when it first showed up (as a pencil circle or a slip) until it leaves the map, so slips
  never jump. A job takes the first free spot on the landmark of its first tag; if all three
  are taken (more than three jobs of one tag on the map at once) it borrows the nearest free
  spot on another landmark, so slips never overlap.
- **A slip stays on the map** while open, while its team is out (red string from the agency,
  team portraits hanging along the slip's foot; 5 portraits show as 3 plus "+2"), and for the
  hour its team comes back (rating stamp and pay earned). After that it is only in Reports.
  Expired slips leave; a short "N jobs left with no team" note shows on the map.
- **Time ring.** Patience is 1 or 2 hours, so the ring is full with 2 hours left and half in
  the last hour. It has a stopwatch button on top so it never reads as a letter O. Last call
  adds a red outline and a "LAST CALL" strip.
- **Pencil circles** show next hour's arrivals with the hour written inside. They replace the
  preview strip, so next hour's titles are no longer shown (SPEC rule 10 still says "title
  only"; the map shows where, not what). Screen readers get "Coming at 11am: 2 jobs, at the
  harbour and the farm".
- **Colours.** Teal stays the one accent (buttons, selection, the agency's awning and door,
  the sea wash). The red string is a physical thing on the board, like the brass pins, so it
  has its own colour (`--color-string`). Rating colours stay functional and always come
  with a word.

### Play screen

- Header (48px): punch clock with time and "Hour N of 8", money earned, the Reports tab with
  its count (teal when a team came back this hour), and the tips button.
- The worker row shows portrait, name (up to two lines, never split mid-word) and "free" or
  "back at 2pm". Below about 68px of badge width it reads "back 2pm" so it stays on one line
  at 360px.
- **One sheet at a time** (`Sheet` in PlayScreen): a ticket, a worker card or Reports. Tap
  the dimmed area above it, swipe its header down, press × or Escape to close. Focus moves
  into the sheet and back to the opener.
- **The map slides up** under an open ticket so the chosen slip stays visible above the sheet.
- The ticket sheet shows title, client, blurb, duration, pay and time left, the five workers
  as larger badges (skills as they count today, quirk tag and modifier, burnt-out or fired-up
  ribbon, "back 12pm" when away) and Send. A slip whose team is out opens the same ticket with
  who went and when they are due; this hour's team can be called back from there.
- Tapping a stamped slip opens Reports with that report marked. Reports lists teams that are
  back and jobs that left with no team (MISSED and the missed line), newest first.
- **Tips**: tap a slip, pick who you think fits, press Send, press Next hour. Tips 2 and 3 sit
  inside the ticket sheet in the flow, so they never hide the job's story; the sheet may grow
  to 80% of the screen while one shows. Tips over the map and the footer let taps through.
- "Next hour" still asks for a second tap when an expiring job has no team and someone is
  free; the label now says the jobs "will leave".
- No text below 12px anywhere in the client (`.label`, chips and stamps went from 10px to 12px).

### Result screen

- Each job is one row (stamp, title, team portraits, pay earned) that opens on tap to show the
  outcome line, who was sent and when, the tags, the need bars and the why line. The first row
  starts open. Rows are buttons with `aria-expanded`.

### Removed

- `JobBoard`, `BoardSlips`, `JobTicket`, `TeamPanel`, `PreviewStrip` and their styles;
  `boardJobs`, `awayJobs`, `previewJobs` and the reducer's `inspectedWorkerId` (the worker
  card is a sheet now). The reducer gained `closeJob`.

### Dev preview (not shipped)

- `src/client/dev/` holds a preview page with mock states built from the real generator
  (day 2026-12-08, Big Bruno burnt out, Pip fired up) and a simple legal planner. Run
  `npx vite --config src/client/dev/vite.config.ts` and open
  `http://localhost:5199/dev/preview.html?scene=map`. The real build only bundles the
  entrypoints in `devvit.json`, so none of it ships.
- Headless Chrome cannot make a window narrower than about 500px, so `&frame=360x640` shows a
  scene in an iframe of that size; `&still` turns off animations so a capture never catches
  a sheet mid-slide. Final captures are in `docs/screens/`.
- `src/client/lib/mapLayout.test.ts` runs with `npm run test:unit`. It references Node types
  with a triple-slash directive, because the client tsconfig (in `tools/`, which this change
  did not touch) has no Node types.

## v5: seven fixes (2026-12-07)

Branch `seven-fixes`, merged into `main` with `--no-ff`.

### 1. No job repeats within 3 days

- Jobs are dealt from two shuffled decks, one for solo jobs and one for crew jobs
  (`dealHand` in `src/shared/engine.ts`). Dealing is deterministic in the day and the pool.
  It replays day by day from `DEAL_EPOCH` (2026-12-01); a day before the epoch starts fresh.
- Each day deals a hand big enough for the largest shift (7 solo + 7 crew with the real
  content). A card dealt in the last `REPEAT_GAP_DAYS` (3) days is skipped and keeps its
  place, so it comes up as soon as it may. An empty deck, or one with nothing dealable
  left, is topped up with a fresh shuffle of the cards not already in it.
- The guarantee: a job dealt on day D is not dealt on D+1, D+2 or D+3. This needs more than
  3 days' worth of hands in each pool: 45 solo jobs against 21, and 30 crew jobs against 21
  (9 to spare for a 7-card hand). A pool too small for the gap still deals a full shift,
  repeating the oldest-dealt jobs.
- The quality gate is unchanged. Each salt now picks its 12-14 jobs from the day's hand,
  instead of from the whole pool, plus arrivals, patience and workers as before.
  `generateReport` deals once per day and hands the deal to every try.
- `src/shared/deal.test.ts` checks 60 days of generated puzzles from 2026-12-07 and 60 days
  of hands for both the real content and the fixture pool. It also checks that dealing is
  deterministic, ignores pool order, cycles through every job, and copes with a tiny pool.
- Puzzles already frozen in Redis (any day already played) keep the jobs they were dealt.
  From the next new day on, puzzles come from the decks.
- 60-day balance report, before and after:

  | pool | perfect / total pay (median) | greedy / perfect (median) | gate pass | tries (median, max) |
  | --- | --- | --- | --- | --- |
  | real content, before | 80.7% | 75.0% | 60/60 | 2, 16 |
  | real content, after | 78.2% | 74.2% | 60/60 | 3, 22 |
  | fixture pool, before | 83.3% | 73.9% | 60/60 | 2, 9 |
  | fixture pool, after | 85.5% | 73.7% | 60/60 | 2, 11 |

  The slowest day takes 11.8 ms over all its tries (budget 2 s).

### 2. Archive shift

- `GET /api/shift` now also returns `today` (UTC) and `todayPostUrl`. The URL is only looked
  up on a post whose day is not today. It comes from `day:post:{today}`, and is null until
  the 00:05 UTC cron (or the menu) has made today's post. The GET never creates a post.
- A post for any other day is an archive shift:
  - The splash reads "Archive shift #N · Dec 7" with "Play this shift" (or "View results")
    and "Go to today's shift".
  - The play screen's punch clock reads "Archive shift" where "Hour N of 8" goes. The time
    card still shows the hour.
  - On the result card the streak is hidden and "Today's shift" sits next to Share. With no
    today's post yet, a note says it is posted just after midnight UTC.
- Today's post opens with `navigateTo(url)` (AGENTS.md rule; no `window.location`).
- An archive play still counts in that day's stats; the streak only moves for today's
  day, as before.

### 3. Crew jobs never state a team size

- Removed from every blurb and title: "two of you", "bring a friend", "between you",
  "it takes two", "a crew", "takes a crew", "one of you on each", "a double act",
  "all of you", "together", "split up", "bring a team", "a judging panel".
- Crew jobs now show their size by scale: an enormous wardrobe, a whole crowd, every last
  crate, forty sheep. Three titles changed for the same reason: "Tug of War, Three Short",
  "Quiz Night Ringers" and "Two Ghosts Wanted...".
- Cue tests: the old crew-cue test is now two tests. One says no title or blurb uses a
  team-size phrase. The other says every crew job carries a scale word (enormous, giant,
  huge, whole, every, the lot, a mile, hundred, forty...).
- Skill and tag cues that no job uses any more were dropped from the lists ("works out",
  "double act", "climbs"), following the existing no-padding test.
- Why lines are only shown after the shift, so one may still mention a double act.

### 4. Where the job is

- The ticket's client line reads "for Wopping Chain Ferry · at the harbour". It uses the
  spoken name of the landmark of the job's first tag. On the rare day a landmark's three
  spots are full and a slip borrows a spot elsewhere, the line still names the landmark
  that is the hint.
- Tip 1 was extended rather than adding a fifth tip, so the tour stays four steps: "Tap a
  slip to read the job. Where it is pinned hints at what it needs".

### 5. Team order

- The ticket no longer says "The first one leads." Picked workers get a plain teal tick in
  the corner instead of "lead" / "#2". The screen-reader label says "In the team".
- The engine is untouched. `workerIds[0]` still fills `{worker}` in outcome lines
  (SPEC rule 13). Order only changes the story line, never the score.

### 6 and 7. Result screen

- The streak ("3-day streak", "Best: 5") and "Share to comments" sit in the score card,
  under a dashed rule right below "% of a perfect shift". They show above the fold at
  360 x 640. Buttons there use 16px text so "Share to comments" stays on one line next to
  the streak; on an archive shift the two buttons wrap to two rows.
- "Tomorrow at the office", the player count and "Refresh community" stay below the jobs.
- "x% sent the same team" / "x% also missed it" show only once at least 5 players have
  clocked out (`MIN_PLAYERS_FOR_PICKS`). With fewer, a percentage says more about chance
  than about the crowd.

### Ticket worker cards

- "burnt out", "fired up" and "back 12pm" now sit in the card's flow, under the portrait,
  never over the face. Every card keeps an empty ribbon row when it has none, so the five
  cards stay aligned. The sheet is about 14px taller.

### Screens

- New in `docs/screens/`: `archive-*`, `result-archive-*`, `result-few-players-360x640`,
  `tips-360x640`. All the others were re-shot (the new deal gives the preview's mock day
  different jobs). Preview scenes added: `archive`, `resultarchive`, `resultfew`.

## v6: feedback pass (2026-12-07)

Branch `feedback`, merged into `main` with `--no-ff`. Client only: the engine, server, content
and rules are untouched. Pure helpers live in `src/client/lib/feedback.ts`
(tested in `feedback.test.ts`); motion hooks in `src/client/hooks/useMotion.ts`.

### 1. Report cards

- Cards are built when "Next hour" is pressed, from `reportJobs` at the new hour, keeping only
  jobs whose `backAt` is that hour (teams back and jobs that just left with no team). So only
  the newest hour shows. A reload mid-hour shows no cards; the Reports sheet still has them all.
- Order: teams first, then missed jobs, each in arrival order.
- A card sits in a layer over the map only. The worker tray and "Next hour" stay live, so the
  cards never block more than the map. A tap anywhere on the map, or "Next report", moves on;
  each card also moves on by itself after 2.5 s (`REPORT_CARD_MS`). "Skip" drops the rest.
  On the last card the button reads "Done" and Skip is hidden, since both would do the same.
- Opening the Reports tab, a worker or the tips, or pressing "Next hour" again, drops the cards.
  A new "Next hour" replaces them with that hour's cards.
- The card holds the big rating stamp (slams down in 380 ms), money ("+$30" / "+$0"), title,
  outcome line and the team. Its top edge takes the rating colour.
- The card's slip is lifted above the layer's scrim (and lets taps fall through to it), and the
  card sits in whichever half of the map the slip is not in, so the stamped slip stays in sight.
- The "N jobs left with no team" map note is hidden while cards are up: the missed jobs have
  cards of their own.
- Screen readers hear each card through one polite live region.

### 2. Money counter

- The counter and the pace meter move with the cards: a card's money joins the total when its
  card comes up (`withheld` holds back the cards not shown yet). The total counts up over
  600 ms (`useCountUp`, requestAnimationFrame, ease-out). A screen reader hears the target,
  never the counting frames.
- A "+$30" chip rises from the stamped slip to the counter (520 ms). A missed job has no slip
  any more, so its chip rises from the card's money and the card shakes instead of the slip.
- When the chip lands the counter flashes: great green, ok amber, messy orange, disaster or
  missed red (with "+$0"). A disaster also shakes its slip.

### 3. Pace meter

- A thin strip under the header: a brass bar and "$74 of $210 so far". It counts only jobs
  that are over (team back, or left with no team): earned against their full pay. Open jobs
  and teams still out add nothing, so it hints at nothing. Before any job is over the bar is
  empty and the label reads "No jobs over yet".
- It is a strip of its own (18 px) rather than inside the 48 px header, which had no room for
  the label at 360 px wide. The map gives up those 18 px.
- `role="meter"` with the label as its value text.

### 4. Send and call back

- Send already drew the red string from the agency (420 ms). The team's portraits now pop onto
  the slip as it arrives (220 ms each, 60 ms apart).
- Call back keeps a short-lived ghost (`Recall` in `TownMap`): the string winds back to the
  agency (420 ms) and the portraits pop off the slip's foot. The job is open again at once;
  the ghost is only drawn.

### 5. End of shift

- After a fresh clock-out (`ResultView.fresh`, set by a submit, not by reopening a finished
  post), the score counts up from $0 over 900 ms. Then the filled stars stamp into their empty
  slots 160 ms apart, then everything else fades in (300 ms). A tap or key press anywhere
  skips to the end, so it never holds up input. Reopening a post shows the final screen, with
  the old star thunk.

### 6. Motion rules

- Every CSS animation sits inside `prefers-reduced-motion: no-preference` and is under 600 ms
  (longest: rise 520 ms + 80 ms delay). The count-ups (600 and 900 ms) are the stated exception.
- With reduced motion: no chip, no flash, no ghost, no intro; the counters show their final
  value at once. The cards still appear and move on (they are content, not motion), without
  the drop or the slam. No sound anywhere.

### Preview and screens

- New preview scenes: `report` (the report moment after "Next hour"), `reportbad` (moved on to
  the first missed or disaster card) and `pace`.
- `&still` now also makes `matchMedia` report reduced motion. Headless Chrome runs only one
  animation frame under `--virtual-time-budget`, so the JS count-ups would otherwise be caught
  at their first frame. The real-time motion was checked in a normal Chrome tab instead.
- New in `docs/screens/`: `report-card-*`, `report-card-missed-360x640`, `pace-meter-*`.
  All play screens and the result screens were re-shot for the pace strip.
- Untracked sound files in `docs/sound-takes/` and `src/client/assets/` were left out of this
  commit: they are not part of this pass.

## v7: report timing, card money, pace percent (2026-12-07)

Branch `report-timing`, merged into `main` with `--no-ff`. Client only. This replaces the
2.5 s card timer (v6 §1) and the "$74 of $210 so far" label (v6 §3).

### 1. Report card timing

- Each card stays up for 1.5 s plus 250 ms per word of its title and outcome line, from 3.5 s
  to 8 s (`reportCardMs` in `feedback.ts`). Words are runs of non-space characters. The
  shortest text (8 words or fewer) gets 3.5 s; 26 words or more get 8 s.
- A 3 px ink line (45% opacity) runs along the card's top edge, just under the rating-coloured
  border, and shrinks from right to left over the card's time (a linear CSS animation, duration
  set inline). It is a timer, not decoration, so it is the one CSS animation over 600 ms.
- The timer lives with the card now (`useCountdown`, `hooks/useCountdown.ts`), not in
  PlayScreen. Each card gets a fresh layer (keyed by hour and job), so its countdown starts
  over. The JS timer and the line pause together and resume from where they stopped.
- "Held" means pressed: a finger down, or the left mouse button down, on the card (not on the
  scrim around it). Hovering does not pause. The press is captured on the card, so a finger
  that drifts off still lets go cleanly; a press that starts on a button is not captured, so
  the button's own click still lands. `touch-action: none` on the card keeps the browser from
  cancelling a held finger, and text selection and the long-press menu are off on the card.
- A press held 350 ms or longer is for reading: letting go resumes the countdown and does not
  move on. A shorter press is a tap and moves on at once, as before. "Next report", "Done" and
  "Skip" always act, however long they were held.
- With reduced motion the cards never move on by themselves and show no line; tap, "Next
  report" and "Skip" still work.
- Checked with real mouse and touch input over the Chrome DevTools protocol against the dev
  preview: a 7.5 s card moved on at 7.53 s; a card held past its time stayed, did not move on
  when let go, and moved on after the rest of its time; a quick tap moved on at once; with
  reduced motion there was no line and no move-on after 9 s.

### 2. Report card money

- The card shows what was earned and the job's full pay: "+$27 of $90". A great result shows
  just "+$90". Missed and disaster show "+$0 of $90". The rule is by rating (great earns the
  full pay, see `earnedFor`), in `cardMoney`.
- "of $90" is smaller (16 px) and in soft ink beside the 24 px coloured amount, so what was
  earned still reads first. The screen-reader announcement says the same text.
- The rising chip to the counter still reads just "+$27": it is money joining the total.

### 3. Pace label

- The label reads "37% of the pay so far". The percent is rounded down with integer maths, so
  100% only shows when every dollar was earned and 29 of 100 is 29%, not 28%.
- The meter's `aria-valuetext` keeps the exact amounts: "$149 of $400 so far, 37%".
  "No jobs over yet" is unchanged for both.

### Preview and screens

- `PlayScreen` takes an optional `timedCards`, which defaults to "not reduced motion". The
  preview sets it for the `report` and `reportbad` stills only (which fake reduced motion) and
  freezes the line at 60%, so the screenshots show it.
- Re-shot: `report-card-360x640`, `report-card-390x844`, `report-card-missed-360x640`,
  `pace-meter-360x640`, `pace-meter-390x844`.

## v8: bundled fonts (2026-12-07)

Branch `fonts`, merged into `main` with `--no-ff`. Client only.

### 1. The fonts

- `@fontsource/roboto-slab`, `@fontsource/courier-prime` and `@fontsource/roboto-condensed`
  (5.3.1, pinned exactly like the other dependencies). The stacks are now
  `'Roboto Slab', Georgia, serif` (sign), `'Courier Prime', 'Courier New', monospace` (type)
  and `'Roboto Condensed', 'Arial Narrow', sans-serif` (label). Each keeps one close system
  face and its generic family after the bundled one.
- `src/client/fonts.css` writes its own `@font-face` rules instead of importing the
  packages' CSS: those list a `.woff` fallback next to each `.woff2`, and Vite would copy both
  into the build. Every browser the game runs in reads woff2, so only woff2 ships. The rules
  point at the package files (`@fontsource/.../files/...-latin-...woff2`), Vite copies them
  into `dist/client` next to `game.js` and serves them from the same root. No request leaves
  the app; the audit below logged no request to any other host.
- Latin subset only, and only what the game uses. That list came from the computed font of
  every text node in every preview scene (splash and loading included), not from reading the
  CSS: Roboto Slab 400, 700, 900; Courier Prime 400, 400 italic, 700; Roboto Condensed 400,
  700. All eight load and are used.
- Roboto Slab has no italic in any weight. The italic map labels get the browser's slanted
  400, which reads fine at that size.
- `font-display: swap`: if the files are slow the text shows at once in the fallback face,
  which is now checked not to clip (§3), and the fitter re-runs when the fonts arrive.
- The met tick on result need bars (`✓`, U+2713) is outside the Latin subset, so it came from
  whatever font the device had and pushed "10/6 ✓" past its 46px box. It is now a small
  inline SVG sized in em, and the count box is 52px.
- Size: the eight woff2 files add **143,984 bytes (140.6 KiB)** to the build. With the
  `@font-face` CSS (+1.3 KB) and the fitter (+2 KB of JS) the build without source maps goes
  from 386,988 to 534,422 bytes. A browser only fetches a face it renders: the splash uses four
  (about 70 KB).

### 2. Nothing clips: the fitter

- Checking at 360 x 640 with the new metrics found little that clips with the bundled fonts
  on today's content. But the content can be wider (a $120 slip, "Grandma Doris", "animals
  -2", "Archive shift"), and the fallback faces, shown while the fonts load, are wider still.
  Hand-tuning each box per font would not hold, so `src/client/lib/fitText.ts` makes every
  one-line or line-clamped text in a fixed box shrink to fit.
- `FIT_SELECTOR` names those boxes: map slip pay and the LAST CALL strip, every rating stamp,
  worker names, ribbons and quirk tags in the tray and the ticket, the header clock, hour
  label and EARNED, the pace label, report card money, need counts and the splash sign. A text
  that fits keeps its CSS size. One that does not shrinks just enough (`fitScale`, rounded
  down), to no less than 72% (`MIN_FIT`, 8.6px for a 12px label). Below that it gets
  `data-fit="wrap"`: it may wrap and its box grows. Nothing has an ellipsis or a clip any more:
  `text-overflow: ellipsis` and `overflow: hidden` came off stamps, ribbons and quirk tags.
- It runs once per frame, before paint, after any change to text or classes (a
  MutationObserver that ignores its own style writes), on resize and when web fonts finish
  loading. Reads and writes are batched, so a pass costs a few layouts. Started from
  `game.tsx`, `splash.tsx` and the preview.
- For the fitter to see an overflow, a box must be bounded by its parent. So the slip's pay
  row, the slip pay, the stamp, report money and the badge state got `min-width: 0` /
  `max-width: 100%`, and the splash sign `max-width: 100%`. "of $90" on a report card is now
  `0.667em` (still 16px beside 24px), so the pair shrinks together.
- Height only counts for text that may wrap (the line-clamped names), with half a line of
  slack. A one-line box with `line-height: 1` has glyphs poking out of it by design (the
  splash sign), which is not overflow.
- Checked with the font files held back over CDP: LAST CALL shrank for the fallback face,
  then went back to full size when the files arrived.
- One real wrap fix outside the fitter: on an archive result at 390px "Today's shift" and
  "Share to comments" were equal halves (`flex-1`) and "Share to comments" ran 4px past its
  button. They are now `flex-auto`: each starts at its text width and the row wraps when the
  two do not fit side by side.

### 3. Fallback check

- Preview flags: `&fonts=fallback` sets the three stacks to the bare generic families
  (`serif`, `monospace, monospace`, `sans-serif`; the doubled monospace stops Chrome from
  shrinking it to 13px), as on a device where the font files never arrived.
  `&fonts=wide` uses Georgia, Courier New and Verdana, which are close to Linux's DejaVu
  metrics, the case that cut LAST CALL to "LAST CA". `&stress` fills a shift with the widest
  content: the five workers with the longest names and quirk tags, both day ribbons, every
  job at the top pay and carrying one of the three longest titles. The flags pass through
  `&frame=`.
- The audit (a CDP script against the preview, not in the repo) visits every scene at 360 x
  640 and 390 x 844. It flags text wider than its box, text cut by an `overflow: hidden`
  ancestor, any ellipsis or line clamp in use, and lists what the fitter shrank or wrapped.
  Results:
  - Bundled fonts, normal content: nothing clips and nothing is resized. The look is the
    design size everywhere.
  - Bundled fonts, `&stress`: only a $120 slip's pay shrinks (15px to 12.9px).
  - `&fonts=fallback`, with and without `&stress`: nothing clips. LAST CALL, "back at 11am",
    quirk tags, ticket ribbons and "Archive shift" shrink to 10-12px.
  - `&fonts=wide` with `&stress`: nothing clips. "Archive shift" wraps to two lines in the
    header (the only wrap anywhere), the rest shrink.

### Screens

- All 22 files in `docs/screens/` were re-shot at 2x with the bundled fonts. New:
  `fonts-fallback-{map,sheet,report,result}-360x640.png`, the same scenes with
  `&fonts=fallback`. Preview scenes added: `splash`, `loading`, `loaderror`.
- The untracked sound files in `docs/sound-takes/` and `src/client/assets/` are still left
  out.

- **Brains reads as Intelligence (2026-12-08).** On screen only: the key, types and data stay `brains`. The full word did not fit the 60px need-bar slot (it broke mid-word with `&fonts=fallback`) or the 70px worker-card slot (with `&fonts=wide`), even after fitting, so those slots and the worker picker say INT; screen-reader labels say INTELLIGENCE.

## v4 engine (phase B1, 2026-12-08)

- **Simulation is the single source of truth.** `scoreShift`, `canAssign`, `applicantStates` and `resultsUpTo` all run one hour-by-hour simulation: at each hour first the interviews ending then (hires leave and pull walk-ins in `puzzle.jobs` order, then `workerIds` order; rejected applicants return with their trait known), then that hour's sends. Sends are taken in hour order, so the order of `assignments` never matters. `canAssign(current, next)` re-checks the whole list and is false when `current` is already illegal. `scoreShift` throws; `applicantStates` and `resultsUpTo` skip illegal sends instead of throwing, so a UI glitch cannot crash a screen.
- **Hires at hour 8 or later pull nobody** (W2), and an empty queue pulls nobody. Same-hour pulls all arrive at that hour, so their order only matters when the queue runs short.
- **Team post results:** one rating for all three; the post's pay sits on the first outcome (`workerIds[0]`), the other two show 0, so outcomes always add up to the post's earned before chemistry. Hired: everyone gets the team hire line ({worker} = first sent). Rejected: each gets their own trait feedback. `JobResult.line` is the first outcome's line (or the missed line).
- **Exact solver without chemistry.** A rejected applicant earns 0 and pulls no walk-in, so leaving them in the lobby is never worse: the solver only makes sends where everyone is hired, which means sent applicants leave for good and the lobby only holds free applicants. State = hour, posts still reachable, walk-ins arrived, hires ending in the next two hours, lobby set. Bound = best slot values of reachable posts, one per applicant who could still be hired. Applicants who cannot earn on any reachable post, and posts nobody left can earn on, are dropped from the state. Checked against an independent brute force (public API only, rejected sends included) on 300 small random puzzles, and its plan always replays to exactly perfect through `scoreShift`.
- **Phase B2 hook:** `chemistryFor` in engine.ts returns [] and the solver ignores its `chemistry` argument. B2 must lift the "everyone sent is hired" shortcut (a rejected applicant may then be worth sending for a positive bonus, so the state needs busy applicants returning).
- **Dealing:** normal and team posts come from separate decks; 13 normal posts and 1 team post are dealt a day and every gate candidate picks from that hand. Normal posts do not repeat within 2 days (any 3 days in a row are distinct), not v3's 3: four days without a repeat would need 52 posts, more than the spec's minimum of 45. Team posts keep a 3-day gap.
- **Generation:** regulars first, then `a01`-`a02` in the lobby, `a03`-`a12` queued, ids stable per day. Applicants are regenerated on each gate retry (salt), regulars are not (their CV line rotates by shift number, their feedback line is picked from the day). Traits avoid the regulars' traits and each other while the pool lasts.
- **Quality gate:** perfect >= 60% of total pay (normal post pay x slots, team pay once) and greedy (full knowledge, best available send per post in arrival order, never sends a rejection) at 45-82% of perfect. `MAX_GENERATION_TRIES` 24. On the placeholder content, 60 days: every day passes (avg 2.4 tries, max 9), perfect 61-97% of total pay (median 73%), greedy 68-82% of perfect (always 2 stars), worst day 450 ms; all 24 tries of the worst day 0.9 s.
- **Server:** every per-day key is v4. Community modifiers use only the 3 regulars; `workerUse` in CommunityStats covers all 15 applicants. Picks stay per post + teamKey. Post title is `${GAME_NAME} #n - Mon D`.
- **Content validator** (`src/shared/content/content.test.ts`) imports only the content files, types and config, so the content agent can run it alone. Beyond the spec it also requires: every trait has at least one hinting CV line, regulars' skills sum to 9 and lead different skills, 3+ CV lines per regular, each tag on 4+ normal posts, 1-2 tags per post, and a denylist of real companies, products and job sites (word boundary, any case, so the plain word "indeed" also fails).

## v4 chemistry (phase B2, 2026-12-08)

- **Rule C1 in scoring.** For each rule in `puzzle.chemistry` and each pair of applicants in one send that carries its two traits, the post's `earned` changes by `bonus`, whatever the ratings; a post never earns less than 0 (the floor is per post). Every pair is checked (one pair on a 2-slot post, three on the team post) and a pair counts once per rule. `JobResult.chemistry` lists the hits in pair order then rule order, each with `workerIds = [applicant with trait a, applicant with trait b]` and the line with `{a}` and `{b}` filled in. Outcomes carry no bonus, so `earned` can differ from the sum of the outcomes.
- **The flag only acts at generation.** `generatePuzzleFrom(day, mods, content, { chemistry })` (default `CHEMISTRY_ENABLED`) freezes into `puzzle.chemistry` copies of the content rules whose two traits both occur among the day's 15 applicants, or nothing when off. Scoring, the solver and the greedy player read `puzzle.chemistry` only, so a stored puzzle always scores consistently with its own `perfectScore`. Tests cover on and off through the option, never by editing config.ts.
- **Redis versions.** Per-day game data (puzzle, stats, picks, use, played, shared) is `v4c` with the flag on and `v4` with it off, so switching the flag gives every day a fresh puzzle and stats that agree with each other; switching back finds the old data untouched. The day's post keys are `day:post:v4:{day}` and `lock:post:v4:{day}`: a fixed theme version that does not follow the flag, so an old odd-jobs post for a day no longer blocks the Now Hiring post and a flag switch never creates a second post. `post:day:{postId}` stays unversioned. A stored v4 puzzle without a rule list reads back with an empty one.
- **Exact solver with rules.** Sends worth making: any hired applicant alone; two hired applicants (always, even when a penalty eats the pay: both still pull walk-ins); a hired applicant with a rejected one only when a positive rule makes that pay more; two rejected applicants, or a rejected team, only when rules make it pay at all. Everything else is dominated. So the state now also holds rejected applicants coming back in one and two hours.
- **Search (replaces the B1 depth-first search).** Best first over reached states on pay so far plus an upper bound, following each state taken to the end of the shift so a good plan is known early; it stops when nothing waiting can beat the best plan, which keeps the score exact. Bound on hired pay = the smaller of a head-count bound (best slot values of the reachable posts, one per applicant still around, counting for each post only applicants who can still be there in time) and a seat bound (the rest of the shift with identities forgotten: seats, windows, interview lengths and the queue kept, about 1 000 small states a day). Chemistry on top: each positive pair once in a send that hires one of them, plus each post's best send that hires nobody. Sets of sends inside an hour are trimmed to what still matters and merged as they are built.
- **How exactness is checked.** Equal to the public-API brute force on 250 small random puzzles with random rules (bonuses +40 to -60: positive pairs, negative pairs, the 0 floor, rejected applicants sent for a bonus) and on the 300 rule-free ones; equal to a second, exhaustive reference solver (every legal send, no bound, own replay of walk-ins and returns) on 40 mid-size puzzles (4 in the lobby, 3-5 walk-ins, 6-8 posts) in the suite, and in a one-off sweep on 5 400 small and 640 mid-size ones. The solver's plan always replays through `scoreShift` to exactly the perfect score, and random legal plays never beat it.
- **Speed and gate.** Typical day about 50 ms (median 34, worst natural day 370 ms over 60 days) with chemistry on. `MAX_GENERATION_TRIES` 24 -> 12: all 12 tries forced take at most about 0.9 s alone (1.1 s inside the parallel test run) on the heaviest hand found in 120 days (2026-12-24, seven 2-slot posts), against over 2 s for 24. Gate thresholds unchanged (perfect >= 60% of total pay, greedy 45-82% of perfect). 60 days: every day passes with chemistry on and off (max 8 tries); over 240 days, on: all pass (max 11 tries), off: one day falls back to its closest try (greedy 83%).
- **Balance on the real content, 60 days.** On: perfect 72-96% of total pay (median 81%), greedy 67-82% of perfect (median 79%), always 2 stars. Off: perfect 72-96% (median 80.5%), greedy 67-82% (median 79%), always 2 stars. With 15 of the 16 traits dealt every day, every day carries rules (5.2 on average); the perfect score needs a bonus on 29 of 60 days and the solver's perfect plan shows a hit on 32 (a penalty on 1).
- **Dealing.** With 60 normal posts the repeat gap is 3 days (`repeatGapFor`: 3 from 52 posts up, else 2); team posts keep 3.
- **Content validator.** Chemistry: at most 6 rules, a != b, both traits exist, bonus is 20, 10 or -10, line has `{a}` and `{b}` and at most 110 chars.

## Big Tech posts (2026-12-09)

- **What it is.** A third kind of post, `tier: 'big'` on `JobDef` (every other content post says `tier: 'normal'`; the field is optional in the type, so a hand-built or older stored post counts as normal). One opening, judged alone by the same rule as any normal post. Exactly one a shift, dealt from its own deck (`dealHand` takes the pool as a fourth argument; the normal and team decks deal exactly what they dealt before). It takes the place of one normal post, so a day still has 12 to 14 posts. No repeat within 3 days.
- **The companies.** Five parodies of tech giants with made-up names: Gooble, Macrohard, Facebork, Netflicks, Amason (`BIG_TECH` in `src/shared/content/bigTech.ts`), each with a codename team and a one-line personality. The owner asked for obvious parody names instead of the first idea (five invented "MANGO" companies). The exact real names stay on the banned list and that test is unchanged; no near-copy ban was added, on the owner's instruction. No real logo, slogan, product name or person is used.
- **Numbers, under the fit % rule.** Needs: one skill at 9-10, or two skills at 6-9 adding up to 15-16. A card shows at most 5 in one skill and 8 over two, so the best visible fit is 50-56%; with traits the day's best true fit has a median of 67% over 60 days (range 44-80%). Pay is $110 or $120: 2.5 to 3 times the normal average of $42. Interviews take 2 hours.
- **Balance, 60 days.** The gate passes 60 of 60 with chemistry on and off. The perfect plan, which knows the rolls, lands the Big Tech post on 58 to 60 days. That lifts the perfect score, so the sensible player of `sensible.ts` fell from about 2 stars to 1.55 (chemistry on), under the 1.75 the balance test asks for. Two things brought it back to 1.77 on / 1.93 off without touching the star shares: Big Tech interviews are 2 hours, not 3, and the sensible player now makes the Big Tech send before any other (anyone who can read the fee would). The margin with chemistry on is thin: if more high-fee content is added, the star shares may need another look.
- **Look.** On the map the post is a golden tower that holds both pin spots of one district (`MapItem.tall`), or a tower one slip high when no district has both free. The sheet and the result rows carry a lanyard-yellow "Big Tech" tag with the company's name large, the sheet adds the team codename and the personality line, and the result screen has a Big Tech line under the score.
- **Redis.** Per-day data moves to v9c / v9: a v8 puzzle has no Big Tech post and a perfect score worked out without one.

## Read the post, denser city, email and stamp (2026-12-09)

- **The skill is reading.** A post no longer shows what it needs before the result: no needs box, meters, level words, highlighting in the pick list or spoken clues. It shows "The job" (`blurb`) and "What they want" (`wants`, 2 or 3 lines, at most 64 chars each). Every line hints at exactly one needed skill at the strength the post needs it, every needed skill has a line, and no line hints at a skill the post does not need. The vocabulary is `src/shared/content/jargon.ts` (Code = building, shipping, fixing; Logic = numbers, puzzles, debugging, analysis; Nepo = who you know; light up to 3, solid 4, heavy 5 and up; a team of three 9, 10-11, 12 and up) and `content.test.ts` holds all 78 posts to it. Six blurbs lost a word that pointed at a skill their post does not need.
- **`wants` is optional in the type**, like `tier`: a hand-built or stored post without it still loads and shows only "The job".
- **The map.** A grid of lots (columns 60px apart, rows 30px, at scale 1) with a street between every two, the agency tower in the middle, 30 or more buildings in view on a 360 x 640 phone. 16 roofs carry posts (8 landmarks, 7 office blocks, the golden Big Tech tower). A card is 56 x 44 and stands just above its roof; columns are wider than a card and the roofs are chosen so two cards can never overlap, which `cityLayout.test.ts` checks at four box sizes. A post keeps its roof all day (marker, card, stamp); 14 posts at most, 16 roofs. Landmark signs hang at the roofline, under any card, because the card of the building in front covers a building's base.
- **The reveal.** The bouncing ball is gone (too close to another game). The rule is unchanged. The report card is an email that types itself out and stops on a cliffhanger, then a stamp hovers between HIRED and REJECTED with its time on HIRED close to the fit %, and comes down on the engine's result. The hover is built from the fit only; the roll is never an input, and the roll is still printed ("Rolled 94. Under 43 hires.").
- **Redis.** Per-day data moves to v10c / v10: a v9 puzzle's posts have no `wants`.

## Sound effects (2026-12-09)

- 9 Dec: sound effects wired in (six ElevenLabs takes from 7 Dec, quiet, mute button); chosen by measurement, not yet checked by ear.
