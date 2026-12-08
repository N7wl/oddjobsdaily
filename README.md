# Recruiting Heaven

A daily puzzle game for Reddit, built on Devvit Web.

You are a recruiter at a tech recruitment agency high up in a glass office tower. Each day
brings one shift, from 9am to 5pm. Applicants wait in your lobby. They are characters from
the tech job hunt, like the Larper, OpenToWork and the Vibecoder. Job posts arrive on the board and expire. You read the
posts and the CVs, then send applicants to interviews. Hired applicants earn you a fee and a
new walk-in takes their seat. Rejected applicants come back and tell you what went wrong.
Everyone gets the same shift, and there is no luck, so there is an exact perfect score to
chase.

The look is a city office: a skyline behind the glass, navy and cobalt colours and clean
sans-serif type.

The Reddit app name and the repository are still `oddjobsdaily`. The name on screen, in post
titles and in share text is Recruiting Heaven (`GAME_NAME` in `src/shared/config.ts`).

## Screens

These images are in `docs/screens/`. They come from the dev preview, which uses one fixed
practice shift, so the applicants in them are not the day's real ones.

| File | Shows |
| ---- | ----- |
| `docs/screens/splash-360x640.png` | The post in the feed, before the game opens. |
| `docs/screens/board-360x640.png` | The job board, the lobby of 5 seats and the "Next hour" button. |
| `docs/screens/post-360x640.png` | A job post open, with its tags, needs and the lobby to pick from. |
| `docs/screens/postteam-360x640.png` | The team post, which takes exactly three people. |
| `docs/screens/applicantrevealed-360x640.png` | An applicant's card after a rejection, with the trait revealed. |
| `docs/screens/reports-360x640.png` | A report card for a hire, with a walk-in taking the seat. |
| `docs/screens/reportrejected-360x640.png` | A report card for a rejection, with the trait revealed. |
| `docs/screens/result-360x640.png` | The result screen with stars, score, streak and the share button. |

Most scenes also have a 1024x768 version in the same folder.

## How to play

- The shift is 8 one-hour turns. The first turn starts at 9am, the last starts at 4pm, and
  the shift ends at 5pm.
- The lobby has 5 seats. At 9am it holds 3 regulars, who come every day (Larper, OpenToWork
  and Vibecoder), and 2 new applicants. Another 10 walk-ins wait in a queue. Walk-ins are
  other job-hunt characters of the same kind.
- Each day has 12 to 14 job posts. A post shows its title, client, role, tags, pay, interview
  length, how long it stays open, and a clue for each skill it needs (Code, Logic, Nepo):
  "some", "solid" or "heavy". The exact number is never shown before the interview.
- Each applicant shows a character name, their stage in life (for example "Fresh CS grad"),
  a short description, a CV line and a score from 1 to 5 in each skill. A character has the
  same skills and the same face every day.
- Every applicant has one hidden trait. A trait is tied to one tag, for example "Lots of
  meetings" or "Fully remote". On a post with that tag the trait adds 2 or takes away 2 from
  every needed skill. The trait shows as "???" until it is revealed. The CV line often hints
  at it.
- Tap a post to open it. Tap people in its lobby list to pick them, then press "Send". A
  send can be called back until you advance the clock.
- Sent applicants are away for the interview, which takes 1 to 3 hours. They cannot be sent
  anywhere else during that time.
- Press "Next hour" to advance. Report cards show what you heard back. The board also lists
  the titles of the posts that arrive next hour. On the last hour the button reads "End
  shift" and submits.
- A hired applicant leaves for good. The next walk-in in the queue takes the seat at the hour
  the interview ends. A hire that ends at 5pm brings nobody.
- A rejected applicant comes back to the lobby with a feedback line that reveals the trait.
  You can send them again to a post that suits them better.
- A normal post has 1 or 2 openings. Each person you send is judged alone, and each hire pays
  the fee.
- One post per shift is a team post. It takes exactly 3 people. Their skills are added up
  and judged together, so all three are hired or all three are rejected. It pays its fee
  once.
- A post that closes before you send anyone is missed.
- A "?" button in the header shows the four how-to-play tips again.

### Ratings and pay

A person's skill on a post is their base skill, plus or minus 2 if their trait matches one of
the post's tags, plus or minus 1 if they are fired up or burnt out today. The shortfall is how
far that falls below the post's needs, added up over the needed skills.

| Shortfall | Stamp       | Fee earned |
| --------- | ----------- | ---------- |
| 0         | Hired       | 100%       |
| 1         | Hired, just | 60%        |
| 2 or more | Rejected    | 0          |
| Not sent  | Missed      | 0          |

Your score is the total of the fees earned.

- Certain pairs of traits have chemistry when they are sent to the same post, which adds a bonus or a penalty to that post's fee and a line on the result screen (switch: `CHEMISTRY_ENABLED` in `src/shared/config.ts`). TODO: KEEP THIS BULLET ONLY IF CHEMISTRY IS IN THE SUBMITTED BUILD.

### Stars

Stars compare your score with the day's perfect score.

| Score                  | Stars |
| ---------------------- | ----- |
| 85% of perfect or more | 3     |
| 60% of perfect or more | 2     |
| 35% of perfect or more | 1     |
| Below 35%              | 0     |

### One attempt per day

Each player gets one counted attempt per day. The first submission is final. The server
scores the shift again itself, so the stored result does not depend on the client. Progress
during a shift is saved on the device, so closing the post does not lose it.

A logged-out player can still play. The result is scored on the device only and is not saved.

When an interview ends, its report card shows the post's exact needs against what the
applicant really had. That is how you learn what "solid" meant.

After the shift you get the result screen. It shows stars, your score against the perfect
score and your streak. Below that is every post: who you sent, the stamp and line for each
person, the post's needs against what each person really had, and each trait with a note on
whether it counted. From 5 players on, each post also shows how many players sent the same
people. The screen ends with a teaser for tomorrow and the number of players and their
average score. One button posts a spoiler-free summary as a comment on the post.

## How daily content works

- The day is the UTC date. The shift is generated from a seed based on that date, so the same
  date always gives the same shift and every player gets the same one.
- A shift is built from parts in `src/shared/content/`: a cast of job-hunt characters, 16
  traits (one that adds 2 and one that takes away 2 for each of the 8 tags), CV lines, 60
  normal posts (12 for each of the 5 roles), 8 team posts and the 3 regulars.
- The 12 new applicants of a day are characters from the cast. Each gets three skills that
  add up to 9, a trait, a short description and a CV line that can hint at the trait. No
  character appears twice in a day.
- Every company in the game is a fictional parody. None of them is a real company.
- Exactly 1 post a day is a Big Tech post, from 10 posts at 5 parody tech giants (Gooble,
  Macrohard, Facebork, Netflicks, Amason). It has one opening, pays 2.5 to 3 times a normal
  post and asks for far more than anyone has, so even the best applicant is a long shot. On
  the map it is a tall golden tower. A Big Tech post is not used again on the next 3 days.
- The day gets 12 to 14 posts, and exactly 1 of them is the team post. 2 or 3 posts arrive at
  9am, at most 3 arrive per hour, and none arrive in the last hour. Each post stays open for 1
  or 2 hours.
- A normal post is not used again on the next 2 days. A team post is not used again on the
  next 3 days.
- An exact solver works out the best possible score with full knowledge of the day, walk-ins
  included. That is the perfect score shown on the result screen.
- A quality gate checks each generated day. The perfect score must be at least 60% of the
  total fees on offer. A simple greedy player must score between 45% and 82% of perfect. The
  greedy player knows the traits and, each hour, gives every open post the best people who
  are free. If a day fails, the generator tries again with a new seed, up to 24 tries, and
  keeps the closest one if none pass.
- The server generates each day's shift once and stores it in Redis. After that it is frozen
  for that day.
- A post from an earlier day stays playable as an archive shift. It links to today's post and
  does not change the streak.

## The community modifier

Each day is shaped by how everyone played the day before. Only the 3 regulars are affected,
because they are the only applicants who come back.

- The server counts how often each regular was sent yesterday, across all submitted shifts.
- The most-sent regular is **burnt out** today: minus 1 on every skill.
- The least-sent regular is **fired up** today: plus 1 on every skill.
- Ties go to the regular whose id comes first alphabetically.
- If nobody submitted a shift yesterday, or all three were sent equally often, there are no
  modifiers today.

The result screen shows who is heading for burnout and who will be fired up tomorrow, based
on the counts so far.

## Tech

- [Devvit Web](https://developers.reddit.com/) for the Reddit app, posts, Redis and scheduling
- React 19 and Tailwind CSS 4 for the client
- Hono for the server routes
- Vite for the build
- Redis (through Devvit) for shifts, results, streaks and community counts
- TypeScript throughout
- Node's built-in test runner for unit tests

The game rules live in one pure module, `src/shared/engine.ts`, with no Devvit imports. The
client uses it to check moves, work out who is in the lobby and build the report cards. The
server uses the same code to generate the shift and score submissions.

The code keeps some names from the first version of the game: a `worker` is an applicant, a
`job` is a job post and a `quirk` is a hidden trait. The skill keys in code also differ from
the labels on screen. `src/shared/config.ts` maps them to Code, Logic and Nepo.

## Project layout

| Path                     | Contents                                                           |
| ------------------------ | ------------------------------------------------------------------ |
| `src/client`             | React client. `splash.html` is the inline feed view, `game.html` is the full game. |
| `src/client/dev`         | Dev-only preview of every screen with a fixed practice shift. Not part of the build. |
| `src/server`             | Hono server: API routes, menu item, install trigger, scheduled job. |
| `src/shared`             | Types, config, the engine, the seeded random generator and unit tests. |
| `src/shared/content`     | Characters, traits, CV lines, regulars, posts and team posts.      |
| `docs/RECRUITER_SPEC.md` | The current rules. This is the source of truth.                    |
| `DECISIONS.md`           | Choices made during the build, with reasons.                       |
| `docs/`                  | Submission text, submission checklist, video script and screenshots. |

## How to run

Requirements: Node 24 or newer, and a Reddit account with a test subreddit.

```sh
npm install
npm run login     # devvit login
npm run dev       # devvit playtest, runs the app live on your test subreddit
```

The playtest subreddit is set in `devvit.json` under `dev.subreddit`. It is
`RecruitingHeavenGame` (r/RecruitingHeavenGame).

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

The post title is "Recruiting Heaven #n - Mon D", for example "Recruiting Heaven #3 - Dec 9". Shift #1 was
7 Dec 2026. There is one post per UTC day per subreddit. If the day's post already exists, all
three ways return that post and do not make a second one.

## License

BSD-3-Clause. See `LICENSE`.
