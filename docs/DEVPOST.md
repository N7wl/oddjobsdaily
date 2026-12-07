# Odd Jobs Daily - submission text

Odd Jobs Daily is a new project. It was built during the hackathon submission period.

- App listing: `<app listing link>`
- Demo post: `<demo post link>`
- Test subreddit: `<test subreddit name>`
- Video (optional): `<video link>`

## Inspiration

We wanted a daily game that people could compare in the comments without arguing about
luck. Scheduling puzzles fit that: the rules are small, the plan is the hard part, and a
good plan can be proven to be the best one. The odd-jobs agency theme gave us a reason to
write short, dry outcome lines for every job, so a bad plan is still fun to read.

## What it does

You run a small odd-jobs agency for one shift, 9am to 5pm, played in 8 one-hour turns.
12 to 14 jobs arrive during the shift and overlap, so there is always more work than hands.
Some jobs need one worker; others need a crew of 2 or 3, like carrying a grand piano up a
lighthouse. You build a team from your 5 workers and send it. Everyone on the team is away
for the job's duration and then comes back. Jobs that wait too long are missed.

Each worker has muscle, brains and charm, plus one quirk tied to a job tag. A team adds up
its members' skills. Paper bars on the job fill as you add workers and turn green when a
need is met. The closer the team matches the job, the better the rating: great pays 100%,
OK 60%, messy 30%, disaster 0%. A missed job pays nothing. Stars are awarded at 90%, 70% and 40% of the perfect score.

After the shift you get a result card with an outcome line per job, your score against
perfect, your streak, and how many players sent the same team to each job.

Why it suits a daily Reddit game:

- **Same puzzle for everyone.** The puzzle is generated from the UTC date, so every player
  compares the same shift.
- **No luck.** An exact solver finds the best possible score, so there is a perfect score to
  chase and a clear answer to "could I have done better?".
- **Spoiler-free sharing.** One button posts your result to the post's comments as a grid
  of coloured squares, one per job, with no job names.
- **Each day links to the next.** The worker that all players used most today is burnt out
  tomorrow (minus 1 on every skill). The least used worker is fired up (plus 1). The result
  card shows who is heading for burnt out, so the comments can try to change it.

## How we built it

- Devvit Web, with a React 19 and Tailwind CSS 4 client, a Hono server, Vite, Redis and
  TypeScript.
- One pure engine module is shared by client and server. The client uses it to preview
  team ratings and check moves. The server uses it to generate the puzzle and to score every
  submission again, so the stored result does not depend on the client.
- The daily generator is deterministic. A quality gate rejects days that are too easy or too
  harsh by comparing a simple greedy player with the perfect score.
- Each day's puzzle is generated once and frozen in Redis. A scheduled job creates the daily
  post, and a moderator menu item can create it by hand.
- The engine and the content are covered by unit tests that run on Node's built-in test
  runner.

## Challenges we ran into

- **An exact solver that is fast enough.** The perfect score has to be exact, not a guess,
  and teams make the search much bigger. The solver is a depth-first search over the hours
  with memoization and a branch-and-bound limit. It only tries teams where every member
  adds something. It is checked against a brute-force solver on hundreds of small cases, and
  a whole day generates in a few milliseconds.
- **From solo to teams in one step.** The first version sent one worker per job. Moving to
  overlapping jobs and crews changed the rules, the content, the server data and the screen
  at once. We tagged the solo version first so we could roll back.
- **Tuning difficulty without hand-made levels.** The quality gate retries generation with a
  new seed until the day is fair, and keeps the closest try if none pass.
- **A small screen.** The play view, including the team builder, has to fit a phone-size
  window with no page scroll, with touch targets large enough to tap.
- **Keeping one day stable.** The community modifier depends on yesterday's play, so the
  puzzle is frozen in Redis once generated.

## Accomplishments

- The same rules code runs on the client and the server.
- The share text gives away nothing about the solution.

## What we learned

- Keeping the rules in one pure module, with no platform imports, made them easy to test
  and safe to run on both sides.
- Writing the rules as a spec first made it possible to build the engine, content, server
  and client in parallel.

## What's next

None of the following is built yet.

- Hide future jobs from the client. Version 1 sends the full puzzle to the client and hides
  later jobs in the UI only.
- A town map view in place of the job board.
- More workers and more jobs.
- A weekly leaderboard.
