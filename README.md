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
| `docs/screens/board-360x640.png` | The city map with its live posts, the lobby of 5 seats and the "Next hour" button. |
| `docs/screens/post-360x640.png` | A job post open, with its tags, needs and the lobby to pick from. |
| `docs/screens/postteam-360x640.png` | The team post, which takes exactly three people. |
| `docs/screens/applicantrevealed-360x640.png` | An applicant's card after a rejection, with the trait revealed. |
| `docs/screens/reports-360x640.png` | A report card for a hire, with a walk-in taking the seat. |
| `docs/screens/reportrejected-360x640.png` | A report card for a rejection, with the trait revealed. |
| `docs/screens/result-360x640.png` | The result screen with stars, score, streak and the share button. |

Most scenes also have a 1024x768 version in the same folder.

## How to play

- The shift is 8 hours, from 9am to 5pm, and the hours are live: each one runs on a real
  clock of 90 seconds (`HOUR_SECONDS` in `src/client/lib/liveHour.ts`). The header clock
  ticks through the hour (11:00 towards 12:00) over a thin progress line, and when it runs
  out the next hour starts by itself. "Next hour" skips ahead; pressed before all of the
  hour's posts have shown, it shows them at once and asks you to confirm. The clock stops while a
  result email, the first-visit tutorial (until its first send), the "How to play" sheet or the result screen is open and while the browser tab is hidden;
  it keeps running while a post is open. A reload starts the current hour's clock again.
- Quiet sound effects (a stamp, a coin, paper, a bell) with a mute button beside "?" in the header and in the "How to play" sheet.
- Posts pop up over their buildings one at a time early in each hour: the first about a
  second in, the rest a few seconds apart, all within 20 seconds. Every player gets the
  same posts at the same moments. A post closes when its hours are up: its sheet shows the
  time left. Each open post
  shows a crowd of applicants that climbs while it is open (12, then 340, then 1,204).
  A post that closes with nobody sent went to the crowd ("Closed. 4,812 applicants. They
  hired the founder's cousin.").
- The lobby has 5 seats. At 9am it holds 3 regulars, who come every day (Larper, OpenToWork
  and Vibecoder), and 2 new applicants. Another 10 walk-ins wait in a queue. Walk-ins are
  other job-hunt characters of the same kind.
- Each day has 12 to 14 job posts. A post reads like a real job listing: its title, client,
  role, tags, pay, interview length, how long it stays open, and two short parts. "The job"
  is the joke. "What they want" is two or three lines of corporate slop. The game never
  says which skills a post needs or how much of them: you read the post and decode it. The
  exact numbers show only after the interview.
- Each applicant shows a character name, their stage in life (for example "Fresh CS grad"),
  a short description, a CV line and a score from 1 to 5 in each skill. A character is one
  consistent person: the same skills, the same face and the same hidden trait every day.
- Every applicant has one hidden trait. A trait is tied to one tag, for example "Lots of
  meetings" or "Fully remote". On a post with that tag the trait adds 2 or takes away 2 from
  every needed skill. The trait shows as "???" until it is revealed. The CV line, one of the
  character's own three, hints at it without naming it.
- Tap a post to open it. Tap people in its lobby list to pick them, then press "Send". A
  send can be called back until you advance the clock.
- Sent applicants are away for the interview, which takes 1 to 3 hours. They cannot be sent
  anywhere else during that time.
- When the hour ends (or you press "Next hour") report cards show what you heard back: the
  fit % and the roll that decided it. Posts that have not opened yet never show. On the
  last hour the button reads "End shift"; when that hour runs out the shift ends and is
  submitted.
- A hired applicant leaves for good. The next walk-in in the queue takes the seat at the hour
  the interview ends. A hire that ends at 5pm brings nobody.
- A rejected applicant comes back to the lobby with a feedback line that reveals the trait.
  You can send them again to a post that suits them better.
- A normal post has 1 or 2 openings. Each person you send is judged alone, with a roll of
  their own, and each hire pays the fee.
- One post per shift is a team post. It takes exactly 3 people. Their skills are added up
  and judged together with one roll, so all three are hired or all three are rejected. It
  pays its fee once.
- A post that closes before you send anyone is missed.
- The first visit is a guided first hire: a spotlight points at the one thing to tap (an open
  post, "What they want" with a key to the three skills, the hand, the CV's Send button), and
  the clock starts with that first send. "Skip" is always there, and no tap is ever blocked.
  Two one-time tips follow, on the first reply email and the first ghosting.
- A "?" button in the header opens "How to play": the three skills, the four stamps and
  "Replay the tutorial".

### Reading a post

The skill of the game is reading the job description and sending the most likely
candidates. Every line of "What they want" is a clue to one skill the post needs, and its
wording says how demanding the post is about it. No line ever hints at a skill the post
does not need. The vocabulary stays the same every day, so you learn it over a few shifts.

| Skill | The line talks about           | Light                              | Solid                                 | Heavy                                   |
| ----- | ------------------------------ | ---------------------------------- | ------------------------------------- | --------------------------------------- |
| Code  | building, shipping, fixing     | "Some hands-on coding is a plus"   | "Proven track record of shipping"     | "Rockstar who ships on day one"         |
| Logic | numbers, puzzles, debugging    | "Basic attention to detail"        | "Strong analytical skills"            | "Data-driven self-starter. Top 1% only" |
| Nepo  | who you know                   | "A referral is a plus"             | "Strong internal relationships"       | "Only if the CEO knows your dad"        |

- **Light** ("some", "basic", "a plus", "helps", "nice to have"): an average applicant
  covers it (a need of 2 or 3).
- **Solid** ("strong", "proven", "solid", "comfortable", "experienced"): send someone good
  at it (a need of 4).
- **Heavy** ("rockstar", "ninja", "10x", "world-class", "must", "only"): your best person,
  or a trait that helps (a need of 5 or more). Every Big Tech line is heavy.
- On the team post the lines are about the three people together.

The full word lists are in `src/shared/content/jargon.ts`, and a test holds every post to
them.

### Fit, the roll and pay

Hiring is a roll against the fit.

- **Fit %.** A person's skill on a post is their base skill, plus or minus 2 if their trait
  matches one of the post's tags, plus or minus 1 if they are fired up or burnt out today.
  For each skill the post needs, the person covers their skill or the need, whichever is
  lower. The fit is what they cover, added up, as a share of what the post needs, rounded to
  a whole percent. Skill above a need does not make up for another skill. Example: a post
  needs Code 4 and Logic 3, the applicant has Code 2 and Logic 4, so the fit is
  (2 + 3) / 7 = 71%. On the team post the three people's skills are added up first.
- **The roll.** The fit % is the chance of a hire. Each send rolls a whole number from 0 to
  99 and is hired when the number is below the fit. A 100% fit always hires. A 0% fit never
  does.
- **Same luck for everyone.** The roll is not random on your device. It comes from the day,
  the post and the people sent, so the same send gives every player the same result, every
  time.

| Result                   | Stamp    | Fee earned |
| ------------------------ | -------- | ---------- |
| Roll below the fit %     | Hired    | 100%       |
| Roll at or above the fit | Rejected | 0          |
| Nobody sent              | Missed   | 0          |

Your score is the total of the fees earned.

When an interview comes back, its report card shows the post's exact needs next to what the
applicant really had, and the fit % in large type. The card is an email from the client
about the application: From, a subject with the job title, and a body that types itself out
in the voice of a real hiring email ("Thank you for your interest in...", "After careful
consideration, we have decided to...") and stops on the cliffhanger. A rubber stamp then
hovers over the email, flipping between HIRED and REJECTED. It leans towards the likely
side, so a 90% fit feels safe and a 40% fit feels tense. It comes down on the real result,
and the rest of the email follows: the outcome line, the fee, and one line with the roll
("Rolled 94. Under 43 hires."). The stamp never decides anything: the roll was made before
the email opened. A tap skips to the stamped email. With reduced motion the finished email
is shown at once.

### The city map

The board is a dense downtown with the agency tower in the middle: more than 40 lots of
buildings with streets between them. Sixteen roofs can carry a post: eight landmarks, one
per tag (RTO Plaza, COBOL Crypt, Garage Unicorn, Couch HQ, Sync Tank, Prompt Factory, 3am
Station, Hold Music Hall), seven office blocks, and the golden Big Tech tower. An open
post is a card standing on a roof (its tag's landmark when that roof is free): the role
word, the pay and the applicants so far (on a red strip at LAST CALL). It pops in when
the post opens. Tap the card to open the post. A post keeps its roof all day. When it
finishes, its result stamp shows for a moment, then shrinks to a small coloured badge on
the building (a tick for a hire, a cross for a rejection, a dash for nobody sent); tap
the badge to read the result. Landmark signs are small and hide while a card or stamp
sits on them. A dashed route runs from the agency to every building someone is
interviewing at.

- Certain pairs of traits have chemistry when they are sent to the same post, which adds a bonus or a penalty to that post's fee and a line on the result screen (switch: `CHEMISTRY_ENABLED` in `src/shared/config.ts`).

### Stars

Stars compare your score with the day's perfect score.

| Score                  | Stars |
| ---------------------- | ----- |
| 90% of perfect or more | 3     |
| 70% of perfect or more | 2     |
| 50% of perfect or more | 1     |
| Below 50%              | 0     |

The perfect score is the best possible shift with the day's luck known. Nobody can see the
luck while playing, so the thresholds are set for a player who cannot: over 60 simulated
days, a player who always sends the best visible fit averages about 2 stars.

The shift also gets a daily grade: S at 95% of perfect or more, A at 80%, B at 65%, C at
45%, D below. It is stamped at the top of the result screen with a performance-review line
from your manager (five per grade; everyone with the same grade that day reads the same one). Once other players have finished, the screen also says
"You beat N% of today's recruiters" (the share of the other players with a lower score).

### Career rank

Fees add up across days. Each player keeps a lifetime record next to the streak: total fees,
people hired and shifts played. Today's shift is added once, when it is first submitted;
archive shifts and repeated plays never count. The rank comes from lifetime fees:

| Rank                | Lifetime fees |
| ------------------- | ------------- |
| Junior Recruiter    | $0            |
| Recruiter           | $250          |
| Senior Recruiter    | $1,500        |
| Lead Recruiter      | $4,000        |
| Talent Partner      | $7,500        |
| Head of People      | $11,000       |
| Chief Vibes Officer | $15,000       |

A normal first shift ($300-500) already makes Recruiter; a player who always sends the best
visible fit (about $540 a shift) reaches Chief Vibes Officer in about four weeks. The result
screen has a commission block (today's fees into the lifetime total, the rank, a bar to the
next rank, and a promotion stamp when a rank was gained), the splash shows the rank once the
server has answered, and the share comment carries the rank and grade. After a submit the
app also tries to set the player's user flair in the subreddit to the rank title; that needs
the app account to be a moderator with flair permission, and any failure is only logged.

### One attempt per day

Each player gets one counted attempt per day. The first submission is final. The server
scores the shift again itself, so the stored result does not depend on the client. Progress
during a shift is saved on the device, so closing the post does not lose it.

A logged-out player can still play. The result is scored on the device only and is not saved.

After the shift you get the result screen, built as a payoff:

- The review: the grade stamp and stars, today's commission counting up "of $X perfect",
  the manager's line, and your rank with the bar to the next one (and the promotion, when
  today earned one).
- Shift highlights: Hire of the day (the biggest fee, or the Big Tech post when it hit),
  Worst miss (the highest fit that was still rejected, or the best-paid post nobody was sent
  to) and Ghosted by (the company that never replied), each with the faces and the post.
- Today's recruiters: "You beat N%" and one crowd fact, such as how many sent the same
  person to the Big Tech post. Hidden until somebody else has finished.
- Come back tomorrow: your streak and a live countdown to the next shift.
- Share to comments, with a preview of exactly what will be posted (spoiler-free squares).
- See every interview: every post, collapsed until opened. Who you sent, the fit % and
  whether the roll hit, the stamp and line for each person, the post's needs against what
  each person really had, and each trait with a note on whether it counted. From 5 players
  on, each post also shows how many players sent the same people.
- Tomorrow at the agency: who is heading for burnout and who will be fired up.

On a wide window the screen splits into two columns. Animations follow the device's reduced
motion setting.

The splash (the post in the feed) is a daily hook: under the sign it shows today's headline
(the Big Tech company hiring and a teaser, no spoilers), how many recruiters have clocked in
today, and your rank and streak. Once you have played, the button reads "See your report"
and a countdown to the next shift shows.

## How daily content works

- The day is the UTC date. The shift is generated from a seed based on that date, so the same
  date always gives the same shift and every player gets the same one.
- A shift is built from parts in `src/shared/content/`: a cast of job-hunt characters, 16
  traits (one that adds 2 and one that takes away 2 for each of the 8 tags), 60
  normal posts (12 for each of the 5 roles), 8 team posts and the 3 regulars.
- The 12 new applicants of a day are characters from the cast. Each has their own three
  skills that add up to 9, their own trait, a short description and three CV lines of their
  own that hint at the trait (one shows a day). No character appears twice in a day, and the
  12 are dealt so that no two of them share a trait where possible, and at most one of them
  shares a regular's trait. With the 3 regulars the cast is 45 people and every trait is held
  by 2 or 3 of them.
- Every company in the game is an obvious parody near-copy of a real one, such as Oragle,
  Salesfarce, McKinda or DocuSigh, and the Big Tech five. The exact real names never appear
  (a content test bans them), nor any real logo, slogan, product or person, and the jokes
  stay general workplace satire, never claims about the real company.
- Exactly 1 post a day is a Big Tech post, from 10 posts at 5 parody tech giants (Gooble,
  Macrohard, Facebork, Netflicks, Amason). It has one opening, pays 2.5 to 3 times a normal
  post and asks for far more than anyone has, so even the best applicant is a long shot. On
  the map it is a tall golden tower. A Big Tech post is not used again on the next 3 days.
- The day gets 12 to 14 posts, and exactly 1 of them is the team post. Exactly 2 posts open at
  9am, then 1 or 2 each hour until the day's posts run out (never 3), and none in the last
  hour. Each post stays open for 1 or 2 hours (2 four times out of five).
- A normal post is not used again on the next 2 days. A team post is not used again on the
  next 3 days.
- Each post of the day gets a roll seed made from the date and the post. A send's roll comes
  from that seed and the people sent, so it is the same for every player.
- An exact solver works out the best possible score with full knowledge of the day, walk-ins
  and rolls included. That is the perfect score shown on the result screen.
- A quality gate checks each generated day. The perfect score must be at least 60% of the
  total fees on offer. A simple greedy player must score between 45% and 90% of perfect. The
  greedy player knows the traits and the rolls and, each hour, gives every open post the best people who
  are free. If a day fails, the generator tries again with a new seed, up to 16 tries, and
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

Right after creating the post, the app comments a spoiler-free prompt that changes with the
day ("Who did you send to Gooble? Who got ghosted? Share your shift below.") and tries to pin
it. The menu item also adds it to a day's post that lacks it. If the comment fails or the app
lacks permission, the error is logged and the post is unaffected.

## License

BSD-3-Clause. See `LICENSE`.
