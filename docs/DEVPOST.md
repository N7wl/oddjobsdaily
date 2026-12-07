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
A job never shows its numbers. It only tells its story: a keeper who bought a grand piano
for the top of a ninety-one-step lighthouse, a marquee trying to fly away mid-wedding with
a crowd of guests inside. You read it, work out what it really takes, and send whoever you think
fits, from one worker to all five. Everyone on the team is away for the job's duration and
then comes back. Jobs that wait too long are missed.

Each worker has strength, intelligence and charm, plus one quirk tied to something a job might
involve, like water, heights or animals. A team adds up its members' skills. The closer the
team matches the job's hidden needs, the better the rating: great pays 100%, OK 60%, messy
30%, disaster 0%. You find out when the team comes back and the ticket gets stamped. A missed
job pays nothing. Stars are awarded at 85%, 60% and 35% of the perfect score.

After the shift the result card reveals every job: the team you sent, the true needs as paper
bars against what your team had, the job's tags, and one dry line on why. It also shows your
score against perfect, your streak, and how many players sent the same team to each job.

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
- One pure engine module is shared by client and server. The client uses it to check moves,
  stamp returning teams and build the reveal. The server uses it to generate the puzzle and to score every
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
- **Making the words carry the puzzle.** With the numbers hidden, every job's title and blurb
  has to make each needed skill, each tag and the size of the job clear in plain words, with
  no red herrings. Unit tests check every job for cue words per skill and per tag, and ban the
  skill names and digits from the text.
- **From numbers to words in one step.** Version 2 showed need bars and a predicted rating.
  Hiding them and dropping the crew-size cap changed the solver's search space, the content,
  the server data and both screens at once. Each version is tagged so we can roll back.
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

- Hide future jobs and the needs from the client. The full puzzle is sent to the client, and
  later jobs and every job's needs are hidden in the UI only.
- A town map view in place of the job board.
- More workers and more jobs.
- A weekly leaderboard.
