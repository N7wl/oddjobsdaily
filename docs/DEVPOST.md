# Recruiting Heaven - submission text

Recruiting Heaven is a new project. It was built during the hackathon submission period.

- App listing: https://developers.reddit.com/apps/oddjobsdaily
- Demo post: TODO: DEMO POST LINK
- Subreddit: https://www.reddit.com/r/RecruitingHeavenGame
- Repository: https://github.com/N7wl/oddjobsdaily (TODO: CONFIRM THE JUDGES CAN OPEN IT AND THAT `main` HAS THIS VERSION)
- Video (optional): TODO: VIDEO LINK OR DELETE THIS LINE

The Reddit app name is `oddjobsdaily`. The game's name on screen is Recruiting Heaven.

## Inspiration

We wanted a daily game that people could compare in the comments without arguing about
luck. Sending the right person to the right job fits that: the rules are small, the plan is
the hard part, and a good plan can be proven to be the best one. A recruitment agency gives
it a setting Reddit already jokes about every day: the tech job hunt. The CV lines, job posts
and rejection lines are written in the voice of job-hunt communities such as r/csMajors and
r/recruitinghell. The applicants come from there too: the Larper, OpenToWork, the
Vibecoder and others like them. The research notes are in `docs/humour-notes.md`.

TODO: CONFIRM OR DELETE THIS SENTENCE: The core idea came from the game Dispatch, where you send the right team member to each call.

## What it does

You are a recruiter at a tech recruitment agency in a glass office tower, for one shift,
9am to 5pm, played in 8 one-hour turns. Your lobby has 5 seats. Three regulars come every
day (Larper, OpenToWork and Vibecoder), 2 new applicants join them at 9am, and 10 walk-ins
wait in a queue. Every applicant is a job-hunt character with a short, funny description. 12 to 14 job
posts arrive during the shift and expire after 1 or 2 hours.

A post reads like a real job listing: "The job" (the joke) and "What they want" (two or three lines of corporate speak). The game never says which skills a post needs (Code, Logic, Nepo) or how much: you decode it. "Rockstar who ships on day one" is heavy Code, "strong internal relationships" is solid Nepo. The exact need shows in the report after the interview.
An applicant shows a description, a CV line and a score in each skill. Every applicant also has a hidden
trait tied to one tag. On a post with that tag it adds 2 or takes away 2. The CV line hints
at it. "Camera off since 2021. Mic off since 2022." is not someone to send to a post tagged
"Lots of meetings".

Hiring is a roll you can watch. How much of a post's needs an applicant covers is the fit %,
and the fit % is the chance of a hire. When the interview comes back, the report card shows
the real needs next to the applicant's real numbers and the fit % in large type. Under it is
an email from the client that types itself out and stops on the cliffhanger. After a pause
a rubber stamp comes down once with the real result. The luck is the same for
everyone: the roll comes from the day, the post and the people sent, so the same send gives
every player the same result.

You send applicants to interviews. They are away for 1 to 3 hours. A hired applicant leaves
for good, earns you the fee and frees the seat for the next walk-in. A rejected applicant
comes back with a feedback line that reveals the trait, and you can send them somewhere
better. Normal posts take 1 or 2 people and judge each one alone. One team post per shift
takes exactly 3 people and judges their combined skills.

Your score is the fees you earned against the exact perfect score for the day, which is the
best possible shift with that day's luck. Stars are awarded at 90%, 70% and 50% of perfect.
A player who always sends the best visible fit averages about 2 stars.

- Certain pairs of traits have chemistry when they are sent to the same post, which adds a bonus or a penalty and a line on the result screen. TODO: KEEP THIS BULLET ONLY IF CHEMISTRY IS IN THE SUBMITTED BUILD.

## How it meets the judging criteria

### Delightful UX

- The whole loop is three actions: tap a post, tap people, press "Send". Then press "Next
  hour".
- A post gives clues, not numbers: its "What they want" lines hint at each needed skill and
  how demanding it is, in a vocabulary a player learns over a few shifts. Tags,
  pay, interview length and time left are on every post, and every report shows the exact
  need against what the applicant had, the fit % and the roll, so each interview teaches the
  next one. The other
  secret is the trait, and the CV line is its clue.
- A wrong guess is not wasted. The rejected applicant comes back, the feedback line is a
  joke, and the trait is now known for the rest of the shift.
- After each hour, report cards show what you heard back, one at a time, with a stamp
  (Hired, Hired just, Rejected or Missed), the fee and a line. A hire card also shows which
  walk-in took the seat.
- The first visit is a guided first hire: a spotlight walks the player through one real
  send (tap a post, decode it, read a CV, send), with "Skip" always in reach. A "?" button
  opens a short "How to play" sheet with "Replay the tutorial".
- A send can be called back until the clock moves. "Next hour" asks for a second tap when
  open posts are about to close.
- The result screen shows, for every post, the needs against what each person really had and
  whether their trait counted, so a player can see why each interview went the way it did.

### Polish

- The look is a recruitment agency in a city office tower: a skyline behind the glass, navy
  and cobalt colours and clean sans-serif type.
- The play screen fits a 360 x 640 window with no page scroll. Only the job board list
  scrolls.
- `docs/screens/` holds screenshots of the screens at 360 x 640 and 1024 x 768, including
  versions with the longest allowed texts and with fallback fonts.
- Fonts are bundled with the app. Nothing is loaded from outside it.
- Players who ask for reduced motion get the final states without the count-ups and stamps.
  Report cards are also read out through a screen-reader live region.
- Progress is saved on the device during a shift. Opening the post again continues from the
  same hour.
- Loading and error states have their own screens, and the error screen has a "Try again"
  button.
- A logged-out player can still play. The result is scored on the device and the screen says
  it was not saved.
- The server scores every submitted shift again with the same engine the client uses, so a
  stored result does not depend on the client.
- The repository has more than 100 unit tests for the engine, the solver, the content and the
  client logic. Content tests check text length limits, a list of banned real company and
  product names, and that every normal post can be filled by some possible applicant.

### Reddity

- Everyone gets the same shift, so the comments can compare the same posts and the same
  applicants.
- One button posts your result as a comment on the day's post. It is a grid of coloured
  squares, one per opening, grouped by the hour the posts arrived. It names no posts and no
  people.
- From 5 players on, each post on the result screen shows what share of players sent the
  same people.
- The community decides tomorrow. The regular that all players sent most today is burnt out
  tomorrow (minus 1 on every skill). The regular sent least is fired up (plus 1). The result
  screen shows who is heading for burnout and how often they were sent, so the comments can
  try to change it.
- The post in the feed shows your stars and score once you have played.
- The humour is the tech job hunt as Reddit talks about it: ghost jobs, auto-apply bots,
  "we're a family" offices, seven interview rounds. No real companies, products or people
  are named.

### Daily Content

- A new shift is generated from the UTC date. A scheduled job creates the day's post at
  00:05 UTC with no manual step. A moderator menu item can also create it.
- Shifts are built from parts: a cast of 45 job-hunt characters (each with a fixed trait and
  CV lines of their own), 16 traits, 60 normal
  posts and 8 team posts. A day uses 12 new applicants and 12 to 14 posts.
- A normal post is not used again on the next 2 days, and a team post not on the next 3.
- The three regulars, Larper, OpenToWork and Vibecoder, return every day with a fixed trait,
  so players learn them.
- An exact solver computes the perfect score for every day. A quality gate regenerates a day,
  up to 24 tries, when it is too easy or too harsh for a simple greedy player.
- Each day depends on the day before through the burnt out and fired up regulars.
- Streaks count the days played in a row. An earlier day's post stays playable as an archive
  shift and links to today's post.

## How we built it

- Devvit Web, with a React 19 and Tailwind CSS 4 client, a Hono server, Vite, Redis and
  TypeScript.
- One pure engine module is shared by client and server. The client uses it to check moves,
  work out who is in the lobby and build the report cards. The server uses it to generate the
  shift and to score every submission again.
- The daily generator is deterministic. Each day's shift is generated once and frozen in
  Redis.
- Content lives in plain TypeScript files, one per kind of part, and is checked by unit tests
  that run on Node's built-in test runner.

## Challenges we ran into

- The perfect score has to be exact, not a guess. Hires bring walk-ins into the lobby, so the
  best plan can depend on who gets hired early. The solver is a search over the hours with
  memoized states and a branch-and-bound limit. It is checked against a brute-force solver on
  small random shifts. A unit test fails if generating a day, all tries included, takes 2
  seconds or more.
- The theme changed late in the build. Rules, content, server data and screens all changed
  together. The rules were written as a spec first (`docs/RECRUITER_SPEC.md`), with fixed
  type and function names, so the engine, the content and the client could be built at the
  same time. Stored data carries a version, so results from the earlier rules are never mixed
  in.
- Difficulty is tuned without hand-made levels. The quality gate retries generation with a
  new seed until the day is fair, and keeps the closest try if none pass.
- The CV lines carry the puzzle. Each line has to sound like its character and point at
  that character's trait without using the tag's own words, and stay under 80 characters.
- The screen is small. The board, the lobby and the main button have to fit a phone-size
  window together.

## Accomplishments

- The same rules code runs on the client and the server.
- The share text gives away nothing about the solution.
- A rejection is useful to the player and funny to read.

## What we learned

- Keeping the rules in one pure module, with no platform imports, made them easy to test and
  safe to run on both sides.
- Writing the rules as a spec first made it possible to build the engine, content, server and
  client in parallel.

## What's next

None of the following is built yet.

- Hide traits and later posts from the client. Today the full shift is sent to the client and
  these are hidden in the UI only.
- More posts, traits and CV lines.
