# Odd Jobs Daily

A daily puzzle game for Reddit, built on Devvit Web.

You run a small odd-jobs agency. Each day brings one shift, from 9am to 5pm. Strange jobs
arrive during the shift and overlap, so there is always more work than hands. A job only tells
you its story. You read it, work out what it really takes, and send whoever you think fits:
one worker or a whole crew. You only find out how it went when the team comes back. Everyone
gets the same shift, and there is no luck, so there is a perfect score to chase.

## How to play

- The shift is 8 one-hour turns. The first turn starts at 9am, the last starts at 4pm, and
  the shift ends at 5pm.
- Each day has 12 to 14 jobs and 5 workers: 4 regulars picked from a roster of 10, plus
  today's wildcard (see below).
- Workers have three skills: strength, intelligence and charm (`muscle`, `brains` and `charm`
  in code and data; STR, INT and CHA in the worker picker, where space is short). Each worker
  also has one quirk that adds or removes 2 skill points on jobs with a matching tag (for
  example animals, water or heights).
- A job needs one or two skills at a hidden level, which is a team total for bigger jobs. It
  also has a duration of 1 to 4 hours, a pay amount, and a patience window. A job that is not
  assigned inside its window is missed.
- **The needs are hidden.** During play a job shows only its title, client, blurb, duration,
  pay and time left. The story tells you what it takes: a ton of bricks needs strong arms, a
  jammed computer needs a clear head, two hundred restless children need someone good with
  people. It also tells you about water, heights, animals and so on, which is where the
  workers' quirks kick in.
- Tap a job to select it. Tap any free workers to add them to the team (or tap again to
  remove them). There is no limit: send one worker or all five. Press "Send" to send them
  all at once. Nothing about the outcome shows yet.
- Tap a sent job's ticket to undo it, until you advance the clock.
- When a team comes back, its ticket is stamped with the rating and an outcome line, and your
  earnings go up. Jobs still running at 5pm are stamped on the result screen.
- Every member of a team is away for the job's full duration and then comes back. A worker
  can be in only one job at a time.
- Press "Next hour" to advance. You see the jobs that have arrived and a dimmed preview of
  the jobs arriving next hour. On the last hour the button reads "End shift" and submits.

### Today's wildcard

Every day the agency gets one wildcard worker, the same for every player, chosen from the
date (there is no luck). The wildcard takes the fifth place on the shift, wears a WILDCARD
ribbon, and has skills and a quirk like anyone else, plus one move it can use once per shift.
The game shows today's wildcard with a short spin at the start of your shift.

| Wildcard     | Move                  | What it does                                                    |
| ------------ | --------------------- | --------------------------------------------------------------- |
| Mogger       | Mog                   | Send Mogger alone to any job and pick "Mog it": the job counts as great and pays in full, whatever it needs. |
| Larper       | Thrilled to announce  | Pick "Announce it" for a team with Larper on it: if the job goes great it pays double, otherwise it pays nothing. |
| Open To Work | Read the requirements | Show one open job's hidden needs and tags. Open To Work does not have to go. It never changes the score. |

The three take turns: the same wildcard never comes two days running, and all three come up
equally often.

### Ratings and pay

Each team member adds their skills (base skill, plus quirk on a matching job, plus today's
status). A member never lowers a team. The rating depends on how far the team's total falls
short of the job's needs, added up over the needed skills.

| Shortfall | Rating   | Pay earned |
| --------- | -------- | ---------- |
| 0         | Great    | 100%       |
| 1         | OK       | 60%        |
| 2         | Messy    | 30%        |
| 3 or more | Disaster | 0%         |
| Not sent  | Missed   | 0          |

Your score is the total pay earned. A mogged job is great; an announced job pays double when
great and nothing otherwise.

### Stars

Stars compare your score with the day's perfect score. The perfect score counts the
wildcard's move, so on a Larper day it can be more than the total pay on offer.

| Score              | Stars |
| ------------------ | ----- |
| 85% of perfect or more | 3 |
| 60% of perfect or more | 2 |
| 35% of perfect or more | 1 |
| Below 35%          | 0     |

### One attempt per day

Each player gets one counted attempt per day. The first submission is final. The server
scores the shift again itself, so the stored result does not depend on the client.

After the shift you get a result card: stars and score against perfect, then the reveal for
each job: the team you sent, its rating and outcome line, the job's true needs as paper bars
against what your team had, its tags, and a short line on why it needed what it needed. It
also says where today's wildcard used its move (or that it never did), how many players sent
the same team, your streak, a teaser for tomorrow, and a button that posts a summary as a
comment on the post: squares only, plus one line naming the job if a move was used (for
example "Mogger mogged The Haunted Piano.").

## How daily content works

- The day is the UTC date. The puzzle is generated from a seed based on that date, so the
  same date always gives the same puzzle and every player gets the same one.
- The generator picks 4 regulars, then adds the day's wildcard last, and 12 to 14 jobs, about
  half of them solo jobs and the rest crew jobs. The wildcard is dealt from its own deck,
  replayed day by day like the jobs, so it depends on the date alone. It then sets arrival hours (2 or 3 jobs at 9am, at most 3 per hour, none in the
  last hour) and a patience of 1 or 2 hours for each job.
- An exact solver works out the best possible score with full knowledge of the day, using the
  wildcard's move on whichever job and hour is best. That is the perfect score shown on the
  result card.
- A quality gate checks each generated day, measured without the wildcard's move (the
  wildcard counts as a plain worker). The perfect score must be at least 70% of the
  total pay on offer. A simple greedy player must score between 45% and 80% of perfect. Each
  hour, in arrival order, the greedy player (who can see the needs) sends the smallest free
  team that would do a job great, else the best team it can make. It never sends a team that would earn nothing. If a
  day fails, the generator tries again with a new seed, up to 60 tries, and keeps the closest
  one if none pass. A whole day, all tries included, takes about 5 ms on average (under 30 ms
  at most) on a laptop.
- The server generates each day's puzzle once and stores it in Redis. After that it is
  frozen for that day.

## The community modifier

Each day is shaped by how everyone played the day before.

- The server counts how often each of yesterday's 4 regulars was used across all submitted
  shifts. A worker counts once for each job their team was sent to. The wildcard is left out:
  it is never burnt out or fired up.
- The most used worker is **burnt out** today: minus 1 on every skill.
- The least used worker is **fired up** today: plus 1 on every skill.
- Both workers are always among today's 4 regulars.
- Ties go to the worker whose id comes first alphabetically.
- If nobody submitted a shift yesterday, or all workers were used equally, there are no
  modifiers today.

The result card shows who is heading for burnt out tomorrow, based on the counts so far.

## Tech

- [Devvit Web](https://developers.reddit.com/) for the Reddit app, posts, Redis and scheduling
- React 19 and Tailwind CSS 4 for the client
- Hono for the server routes
- Vite for the build
- Redis (through Devvit) for puzzles, results, streaks and community counts
- TypeScript throughout
- Node's built-in test runner for unit tests

The game rules live in one pure module, `src/shared/engine.ts`, with no Devvit imports. The
client uses it to check moves, stamp returning teams and build the reveal. The server uses the same code to generate
the puzzle and score submissions.

## Project layout

| Path           | Contents                                                           |
| -------------- | ------------------------------------------------------------------ |
| `src/client`   | React client. `splash.html` is the inline feed view, `game.html` is the full game. |
| `src/server`   | Hono server: API routes, menu item, install trigger, scheduled job. |
| `src/shared`   | Types, the engine, the seeded random generator, workers and jobs, unit tests. |
| `SPEC.md`      | The rules, types and API. This is the source of truth.             |
| `DECISIONS.md` | Choices made during the build, with reasons.                       |
| `docs/`        | Submission text, submission checklist and video script.            |

## How to run

Requirements: Node 24 or newer, and a Reddit account with a test subreddit.

```sh
npm install
npm run login     # devvit login
npm run dev       # devvit playtest, runs the app live on your test subreddit
```

Checks:

```sh
npm run test:types   # TypeScript type check
npm run lint         # ESLint
npm run test:unit    # unit tests with the Node test runner
npm run build        # Vite build
```

Release:

```sh
npm run deploy    # type check, lint, then devvit upload
npm run launch    # deploy, then devvit publish
```

The app name in `devvit.json` is `oddjobsdaily`. If Reddit assigns a different name on
upload, update `devvit.json` to match.

### Creating the daily post

A day's post is created in three ways:

- A moderator picks the subreddit menu item "Post today's shift".
- The app creates today's post when it is installed on a subreddit.
- A scheduled job runs daily at 00:05 UTC and creates the day's post if it is missing.

## License

BSD-3-Clause. See `LICENSE`.
