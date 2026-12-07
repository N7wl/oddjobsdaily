# Odd Jobs Daily

A daily puzzle game for Reddit, built on Devvit Web.

You run a small odd-jobs agency. Each day brings one shift, from 9am to 5pm. Strange jobs
arrive during the shift and overlap, so there is always more work than hands. Some jobs need
one worker, some need a crew of 2 or 3. You build a team for each job and send it. Everyone
gets the same shift, and there is no luck, so there is a perfect score to chase.

## How to play

- The shift is 8 one-hour turns. The first turn starts at 9am, the last starts at 4pm, and
  the shift ends at 5pm.
- Each day has 12 to 14 jobs and 5 workers. The workers are picked from a roster of 10.
- Workers have three skills: muscle, brains and charm. Each worker also has one quirk that
  adds or removes 2 skill points on jobs with a matching tag (for example animals, water or
  heights).
- A job takes a team of up to 1, 2 or 3 workers (its crew size). It needs one or two skills
  at a given level. For crew jobs the need is a team total, for example muscle 10. It also
  has a duration of 1 to 4 hours, a pay amount, and a patience window. A job that is not
  assigned inside its window is missed.
- Tap a job to select it. Paper bars show each needed skill. Tap free workers to add them to
  the team (or tap again to remove them), up to the crew size. The bars fill with the team's
  total and turn green when a need is met, and the predicted rating and pay update as you
  go. Press "Send team" to send them all at once.
- Tap a sent job's ticket to undo it, until you advance the clock.
- Every member of a team is away for the job's full duration and then comes back. A worker
  can be in only one job at a time.
- Press "Next hour" to advance. You see the jobs that have arrived and a dimmed preview of
  the jobs arriving next hour. On the last hour the button reads "End shift" and submits.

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

Your score is the total pay earned.

### Stars

Stars compare your score with the day's perfect score.

| Score              | Stars |
| ------------------ | ----- |
| 90% of perfect or more | 3 |
| 70% of perfect or more | 2 |
| 40% of perfect or more | 1 |
| Below 40%          | 0     |

### One attempt per day

Each player gets one counted attempt per day. The first submission is final. The server
scores the shift again itself, so the stored result does not depend on the client.

After the shift you get a result card: stars, score against perfect, an outcome line for
each job with the team you sent, how many players sent the same team, your streak, a teaser for tomorrow, and a
button that posts a spoiler-free summary as a comment on the post.

## How daily content works

- The day is the UTC date. The puzzle is generated from a seed based on that date, so the
  same date always gives the same puzzle and every player gets the same one.
- The generator picks 5 workers and 12 to 14 jobs, about half of them solo jobs and the rest
  crew jobs. It then sets arrival hours (2 or 3 jobs at 9am, at most 3 per hour, none in the
  last hour) and a patience of 1 or 2 hours for each job.
- An exact solver works out the best possible score with full knowledge of the day. That is the
  perfect score shown on the result card.
- A quality gate checks each generated day. The perfect score must be at least 70% of the
  total pay on offer. A simple greedy player must score between 45% and 80% of perfect. Each
  hour, in arrival order, the greedy player sends the smallest free team that would do a job
  great, else the best team it can make. It never sends a team that would earn nothing. If a
  day fails, the generator tries again with a new seed, up to 60 tries, and keeps the closest
  one if none pass. A whole day, all tries included, takes a few milliseconds.
- The server generates each day's puzzle once and stores it in Redis. After that it is
  frozen for that day.

## The community modifier

Each day is shaped by how everyone played the day before.

- The server counts how often each of yesterday's 5 workers was used across all submitted
  shifts. A worker counts once for each job their team was sent to.
- The most used worker is **burnt out** today: minus 1 on every skill.
- The least used worker is **fired up** today: plus 1 on every skill.
- Both workers are always part of today's team of 5.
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
client uses it to preview team ratings and check moves. The server uses the same code to generate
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
