# Recruiting Heaven: recruiter theme spec (v4)

Replaces the odd-jobs theme of SPEC.md v3. Where this file and SPEC.md disagree, this file wins.
Rollback: tag `pre-recruiter` (main before the switch). Branch: `recruiter-theme`.
Contract files (orchestrator only): `src/shared/types.ts`, `src/shared/config.ts`, this file.

## Pitch
You are a recruiter at a small tech recruitment agency. Every player gets the same daily shift,
9am-5pm in 8 one-hour turns. Applicants sit in your lobby; job posts arrive and expire. Send
applicants to interviews. They are away for the interview, then you hear back: hired applicants
leave for good and a new walk-in takes their seat; rejected applicants come back with a funny
feedback line that reveals their hidden trait, unless they were ghosted (R3c): no email, no
trait. Score = placement fees (match quality) against the
perfect score. Same applicants and posts for everyone each day. The existing community stats
(players, average score, "x% sent the same people") stay.

## What is visible
- Post: title, client (a parody near-copy of a real company, e.g. Oragle), role, tags (chips), slots, interview length, pay,
  time left, and the listing in two short parts: "The job" (`blurb`, the joke) and "What
  they want" (`wants`, 2 or 3 lines of corporate speak).
- Nothing tells the player what a post needs before the result: no needs box, no meters, no
  level words, no highlighting of the needed skills on the applicants, and nothing in the
  screen reader labels. The player reads the post and decodes it (v10).
- "What they want" (content/jargon.ts, held by content.test.ts): every line hints at exactly
  one skill the post needs, and every needed skill has a line. Which skill: Code = building,
  shipping, fixing; Logic = numbers, puzzles, debugging, analysis; Nepo = who you know. How
  demanding, by the line's wording: light ("some", "basic", "a plus": need up to 3), solid
  ("strong", "proven", "comfortable": need 4), heavy ("rockstar", "10x", "must", "only": need
  5 or more). On the team post the bands are for three people together: up to 9, 10-11, 12 or
  more. A line never hints at a skill the post does not need and never names a skill.
- After the interview: the report card and the result screen show the exact need next to what
  the applicant really had (trait and status included).
- Applicant: name, stage in life, role text, CV line, three skills as numbers (Code, Logic,
  Nepo), status (regulars only).
- Hidden: the trait (`quirk`). Revealed only after the applicant comes back rejected with an
  email (not after a ghosting, R3c), or on the result screen. The CV line often hints at it.

## Rules
R1. Hours 0-7 (0 = 9am). Shift ends after hour 7. A post can be sent to at hour h only when
    arrives <= h < arrives + patience. One send per post.
R2. Skills 1-5. Generated applicants' skills sum to 9. Effective skill = base + trait mod (if the
    post has the trait's tag) + status mod (burntOut -1, firedUp +1). Never below 0.
R3. Fit and the roll. fit % = round(100 * sum over needed skills of min(effective, need) /
    sum of needs). The fit is the chance of a hire: a send rolls a whole number 0-99 and is
    hired when roll < fit, so 100 always hires and 0 never does. Ratings: great = hired at
    100% fit, ok = hired on a roll below 100%, rejected = roll >= fit. Hired pays the full
    fee, rejected pays 0. Before sending the player sees only the post's own words ("What
    they want"); the numbers, the fit % and the roll show on the report card.
R3a. Normal post (team false, slots 1 or 2): send 1..slots applicants; EACH is judged alone,
    with a fit and a roll of their own. Earned per applicant = pay if hired, else 0.
R3b. Same luck for everyone. Every post of a day has `roll`, a seed hashed from the day and
    the post id (it does not consume the day's generation stream). A send's roll =
    floor(100 * first number of mulberry32(hash(seed + ":" + sorted applicant ids joined by
    "+"))). On a normal post the ids are the one applicant judged; on the team post all
    three. The same send gives every player the same result, every time. `Outcome` carries
    `fit` and `roll`.
R3c. Ghosting. A rejection whose roll missed by a wide margin gets no email: ghosted when
    4 x (roll - fit) >= 3 x (100 - fit), the top quarter of the rejected rolls (fit..99), so
    about one rejection in four at any fit (held at 20-30% over 60 days by ghosting.test.ts).
    It is decided by the roll alone, so the same send ghosts for every player. A ghosting is
    still rated 'rejected' and pays 0: scoring, the solver and the perfect score do not
    change. `Outcome.ghosted` is true and `line` is a "no reply" line
    (content/noReply.ts, fixed per post and applicant; {worker} = first name sent) instead of
    the trait feedback. The applicant comes back to the lobby as with any rejection, but the
    trait stays hidden (traitKnown stays false). The report card shows an empty inbox, the
    no-reply line, a GHOSTED stamp and +$0; the fit %, had/needed and the roll still show.
    The share text gives it ⬜ and the result screen labels it GHOSTED. On the team post
    the one roll ghosts all three.
R4. Team post (team true, slots 3, exactly one per shift): send exactly 3. Team skill = sum of
    the three effective skills. One fit, one roll and one rating for all three: all hired or
    all rejected. Earned = pay once if hired.
R5. Interview: every applicant sent at hour h is busy hours h..h+duration-1 and the result is
    known at hour h+duration (report card then). Results still running at 5pm show on the result screen.
R6. Hired applicants leave for good. Rejected applicants are back in the lobby at h+duration,
    free to send again, trait now known (`traitKnown`).
W1. Lobby at 9am = `puzzle.workers` (3 regulars + 2 generated). `puzzle.walkIns` is a queue of 10.
W2. Each hire, at the hour its interview ends (h+duration <= 7), brings the next queued walk-in
    into the lobby, free from that hour. Several hires ending at the same hour pull walk-ins in
    the order of `puzzle.jobs`, then `workerIds` order. Hires ending at 8 (5pm) bring nobody.
W3. An empty queue brings nobody. Walk-ins never arrive any other way.
C1. Chemistry (CHEMISTRY_ENABLED): for each ChemistryRule whose traits a and b are both in one
    send, add `bonus` to that post's earned. A post's earned never goes below 0. Each applicant
    pair counts at most once per rule. Applies on 2-slot posts and the team post only.
B1. Big Tech post (tier 'big', team false, slots 1, exactly one per shift): judged exactly like a
    normal post (R3), one applicant alone. Only its numbers differ: it pays 2.5 to 3 times a
    normal post and needs far more (see Content shapes). Nothing else about the rules changes.
S1. score = sum of post earned. perfectScore = exact best with full knowledge, walk-ins,
    rolls and chemistry (when enabled) included: the best possible shift with the day's luck.
    Scoring and the solver read one outcome function (`outcomeFor`), so score can never
    exceed perfectScore. Stars at 90/70/50% of perfect, set so that a sensible player who
    cannot see the luck (`src/shared/sensible.ts`: always sends the best visible fit of at
    least 50%, the Big Tech post first) averages about 2 stars over 60 days (2.02 with
    chemistry on and 2.12 off before Big Tech posts; 1.77 and 1.93 with them; with live
    hours, 2 posts at 9am and 1-2 an hour, at 90/75/50 it fell to 1.65 and 1.73, so the
    2-star share went to 70: 1.85 and 1.93).
S1a. The reveal (client). A report card about a send shows the exact needs next to what the
    applicant really had and the fit % in large type, as an email from the client: From,
    a subject with the job title, a body that types itself out (an opener and a cliffhanger,
    stepped through their lists so none repeats within a shift, never giving the result
    away). Then a rubber stamp hovers, flipping between HIRED and REJECTED with its time on
    HIRED close to the fit %, and comes down on the engine's result (hired exactly when
    roll < fit; the animation decides nothing). Then the fee, the outcome line and the roll
    in words ("Rolled 94. Under 43 hires.") appear. A tap shows the stamped email at once;
    reduced motion starts there. The result screen lists each post's fit %, the roll and
    whether it hired.
S1b. The map (client, v10). A dense downtown of lots with a street between every two, the
    agency tower in the middle. 16 roofs carry posts: 8 landmarks (one per tag), 7 office
    blocks, the golden Big Tech tower. A post is a card on a roof (role word, pay, applicants so far,
    red at LAST CALL; 56 x 44 px or more): its first tag's landmark if free, else the nearest
    office block; the Big Tech post always on the golden tower. A post keeps its roof all
    day, so cards never overlap. Calmer map (v13): posts that have not opened never show (no
    coming-soon marker); only open posts and posts with people at an interview have a card;
    a finished post's stamp shows for 2.6 s once the map is in view, then shrinks to a small
    coloured badge (tick, cross, dash) that opens the result; landmark signs are 7 px and
    hide while a card or stamp sits on them, and the agency plate hides under a card.
S1c. Live hours (client only: PlayScreen, the map, the shift state; v13). Each hour runs on
    a real clock of HOUR_SECONDS = 90 (src/client/lib/liveHour.ts). The header clock ticks
    through the hour over a thin progress line; when it runs out the hour advances exactly
    as "Next hour" does, with no second tap (after hour 7 the shift ends). "Next hour" still
    skips ahead, but never past a post not yet shown: pressed before every post of the hour
    has popped, it shows the rest at once and asks "2 new openings came in. Move on?"; a
    second press moves on (it also stands for the "posts will close" check). The posts the
    engine opens in an hour pop up one at a time early in it, all within 20 s (POP_BY_S):
    the first about 1 s in, then one about every 3.5 s in puzzle order (less in a crowded
    hour), each at a point of its own gap hashed from its roll seed and id, so every player
    gets the same timing. At 9am both opening posts are up by about 5 s. The pop changes
    nothing in the rules: the post is open from its arrival hour for
    `patience` hours (R1). Each open card shows an applicant count that climbs (t^1.7 from a
    handful at its pop to a final crowd of 380-4,980, 3 times that for Big Tech, hashed per
    post) and a post closed with nobody sent gets a crowd line with that final count (8
    lines, hashed per post). The clock pauses while report emails, the first-visit tutorial (until its first send),
    the "How to play" sheet or the closing overlay are up and while the tab is hidden; it runs while a post sheet is open, which
    shows the time left. At the hour's end an open sheet stays (with its picks) while its
    post is still open, else it closes with a short note. A reload restarts the hour's clock
    and keeps the posts that had popped (saved progress `popped`). Reduced motion: no pop-in,
    the clock still runs. The &still preview freezes the clock at half the hour with all of
    the hour's posts showing.
S2. One counted attempt per player per day; first submission is final.
S3. Career (progression only: scoring, the fit %, the roll, the solver and the perfect score
    do not change). src/shared/career.ts holds the ranks and the rules, held by
    career.test.ts. Each player keeps a lifetime record in user:{userId} next to the streak
    (careerFees, careerHires, careerShifts, careerDay, careerDayFees). Today's shift is added
    exactly once per player per day, on the submit that stores it: never an archive day,
    never a day already counted (careerDay, plus the claim key career:claim:{day}:{userId},
    so another data version the same day cannot count twice). Hires count each person hired
    (a hired team is 3). Ranks by lifetime fees: Junior Recruiter 0, Recruiter 250, Senior
    Recruiter 1,500, Lead Recruiter 4,000, Talent Partner 7,500, Head of People 11,000, Chief
    Vibes Officer 15,000 (a first shift of $300-500 makes Recruiter; the sensible player,
    about $540 a shift, reaches the top in about 28 days). PlayerState.career (wherever the
    streak is returned) carries fees, hires, shifts, rank, title, the next title and its
    threshold, progress 0-1, and the last day counted with its fees; no record = Junior
    Recruiter with zero. After a counted submit the server sets the player's user flair in the
    subreddit to the rank title, without waiting for it; a missing subreddit, missing
    permission (the app account must be a moderator with flair permission; devvit.json has no
    flair scope to add) or a throw is logged and ignored.
S4. Grade and percentile (client and share text). Grade from the share of perfect: S 95%+,
    A 80%+, B 65%+, C 45%+, else D, each with a one-line verdict (career.ts GRADES). "You beat
    N% of today's recruiters" = the other players with a lower score, from scores:{V}:{day}
    (score -> players, written by recordPlay; CommunityStats.scoreCounts), hidden while
    nobody else is counted. The result screen shows the grade beside the stars, the verdict
    and percentile under the score, and a commission block above the post list (today's fees
    into the lifetime total counting up, the title, a bar to the next rank, and when today
    crossed a threshold a PROMOTED stamp, old title to new; reduced motion shows the final
    state). The splash shows "Title, $4,120 lifetime" once the server answers (logged in
    only). The share text's first line adds "· Grade X · Title".
    (S5 replaced the layout: the grade is now a stamp in the hero, the career's verdict
    line gave way to the review lines, the commission block sits inside the hero.)
S5. The result screen is the payoff (reads results only; scoring, the roll, the solver and
    every rule are unchanged). Top to bottom on a phone:
    1. Hero: the grade (S-D) as a large rubber stamp with the stars under it; today's
       commission (the score) counting up from $0 with "of $X perfect" beside it; one
       performance-review line in the game's voice for the grade (content/voice.ts
       REVIEW_LINES, five a grade, the day picks one: shared/payoff.ts reviewLine, so
       everyone with the same grade that day reads the same line); then the rank, lifetime
       fees and the bar to the next rank, with the PROMOTED stamp when today crossed a
       threshold (Commission, bare).
    2. Shift highlights (payoff.ts highlightsOf), up to three compact cards, each with the
       faces, the name and the post in one run of text, and a figure: Hire of the day (the
       biggest fee landed; the Big Tech post whenever it hit; a team counts once, its fee
       once), Worst miss (the highest fit that was still rejected with an email; with none,
       the best-paid post nobody was sent to), Ghosted by <company> (the highest-fit ghosted
       rejection), if any.
    3. Today's recruiters: "You beat N%" (S4) and one crowd fact (payoff.ts funStat: the most
       common choice on the Big Tech post, else on the post the crowd agreed on most, from
       5 players on). The panel is absent while there is nothing to show.
    4. Come back tomorrow: the streak and best, and a live countdown to the next shift
       (next midnight UTC, shared/countdown.ts). An archive shift shows the way to today's.
    5. Tell the thread: the Share to comments button and a preview of exactly the text the
       server posts (engine buildShareText with the rank title).
    6. See every interview (collapsed): the post-by-post list as before.
    7. Tomorrow at the agency and Refresh community.
    From 900px wide the screen is two columns: hero, come back and share on the left;
    highlights, crowd, interviews and tomorrow on the right. Motion: the count-up, stars and
    grade stamp play only on a fresh result with motion allowed; reduced motion (and the
    &still preview) shows the final state. Preview scenes: result, resultpromo, resultopen
    (every interview listed), resultnostats (nobody else finished), resultfew, resultlocal,
    resultarchive.
S6. The splash is the daily hook, kept small: GET /api/splash (SplashResponse) returns the
    shift number, today's headline (payoff.ts dailyHeadline: the Big Tech company of the day
    and a teaser from content/voice.ts TEASERS, built from the shift's shape only, so no
    spoilers), how many recruiters have clocked in today (stats players), and for a logged-in
    player the rank title, streak and own result. Under the sign: the headline, then the
    crowd and rank chips once known. Played today: the button reads "See your report" and a
    live countdown to the next shift shows. The splash bundle loads no content packs (the
    headline is built on the server). Preview scenes: splash, splashrank, splashplayed.
S7. The game starts the conversation. When the app creates a day's post (cron, install, menu)
    it then comments from the app account a spoiler-free prompt that changes with the day
    (content/voice.ts OPENING_PROMPTS, 12 lines with {company} and {n}; payoff.ts
    openingPrompt) and tries to pin it (distinguish, sticky). Once per day: the claim key
    opening:v5:{day}. The "Post today's shift" menu action also calls it, so a post made
    before this existed, or whose comment failed, gets it then. Any failure (no permission,
    a platform error) is logged, the claim released, and never blocks creating the post.

## Daily generation (deterministic from the UTC day)
- 12-14 posts, exactly 1 team post and exactly 1 Big Tech post (dealt from its own deck, no
  repeat within 3 days; it takes the place of one normal post). Of the normal posts about 70% slots 1, 30% slots 2.
- Arrivals (arrivalCounts): exactly 2 at hour 0, then 1 or 2 an hour until the posts run
  out (an hour takes 2 when 1 would leave more than the later hours can hold), never 3,
  all by hour 6, none at hour 7. Patience 1-2, weights 1:4.
- No post repeats within 3 days (as the v3 deal).
- Applicants: 3 regulars (always, in the 9am lobby, CV line rotates by day) + 12 generated
  (2 in the lobby, 10 walk-ins). Generated = a character from the cast (no repeat within a day),
  who keeps their own name, role, stage in life and fixed skills (1-5, sum 9, the same every
  day: Mogger is always Nepo 5), their own fixed trait (the 12 are dealt so that no two of
  them share a trait where possible, and at most one of them shares a regular's) and one of their own
  three CV lines, each hinting at that trait. Ids are stable per day.
  Across the cast every skill build appears on 2 or 3 characters, so a day is as mixed as
  random dealing was. Regulars: OpenToWork Code 5 Logic 3 Nepo 1, Vibecoder 2/4/3,
  Larper 1/3/5.
- Quality gate as v3 (retry with salt+1): perfect is at least 60% of the fees on offer and the
  greedy player, who knows the traits and the rolls, lands at 45-90% of perfect (the upper
  limit was 82% before the roll rule). Generation under 2 s on a laptop.
- Status: community modifiers apply to the 3 regulars only (most used yesterday = burntOut,
  least used = firedUp).

## Content shapes and ranges (src/shared/content/)
Files: names.ts (>= 40 first names, varied origins, no famous people), traits.ts (>= 15),
cvLines.ts (>= 40; about 30 tied to traits, about 10 neutral), roles.ts (applicant role text
by top skill, >= 4 each), regulars.ts (exactly 3), posts.ts (>= 45 normal posts),
teamPosts.ts (>= 6), chemistry.ts (<= 6 rules), index.ts.
- Normal post needs (judged alone): one skill at 3-6, or two skills at 2-4 each. Pay 20-60 in
  steps of 10. Duration 1-2. Intern posts: needs 2-3, pay 20-30.
- Team post needs (combined): one or two skills at 9-13. Pay 80-120. Duration 2-3.
- Big Tech posts (bigTech.ts: BIG_TECH, the 5 companies; BIG_TECH_POSTS, 10 posts, two per
  company and two per role, `tier: 'big'`; every other post is `tier: 'normal'`). The companies
  are parodies (Gooble, Macrohard, Facebork, Netflicks, Amason); the real
  names stay banned, and no real logo, slogan, product or person is used. Each company has a
  codename team and a one-line personality. Needs: one skill at 9-10, or two skills at 6-9
  adding up to 15-16, so the best applicant of a typical day fits about 45-70%. Pay 110-120
  (2.5 to 3 times the normal average of 42). Duration 2. Role shapes as normal posts.
- Role shapes: frontend = Code + Nepo; backend = Code + Logic; data = Logic (+ Code);
  qa = Logic + Nepo; intern = low, anything.
- Every trait has 2+ feedback lines using {worker}. Traits split roughly half +2, half -2, and
  cover all 8 tags.
- Text limits: post title <= 34 chars, blurb <= 140, each "What they want" line <= 64 (2 or 3
  lines a post), client <= 26, CV line <= 80, trait text
  <= 40, feedback <= 110, chemistry line <= 110, hire/missed lines <= 110.
- Humour: follow docs/humour-notes.md and the approved samples in docs/humour-samples.md.
  Reddit-safe: no slurs, no sexual content, no real companies, products or people.

## Engine API (src/shared/engine.ts, pure)
dayString, shiftNumberFor, hourLabel, teamKey, teamLabel, computeModifiers, buildShareText (as v3,
title uses GAME_NAME, then the grade and, when given, the rank title (S4); one square per slot in arrival order: great 🟩, ok 🟨, rejected 🟥, ghosted ⬜, missed ⬛;
the team post is one square).
generatePuzzle(day, mods): Puzzle
generatePuzzleFrom(day, mods, content: ContentPack): Puzzle   (ContentPack exported from engine)
allApplicants(puzzle): ShiftWorker[]                          (workers then walkIns)
applicantStates(puzzle, assignments, hour): ApplicantState[] (state at the start of `hour`, after
  returns at that hour and including sends made at that hour)
canAssign(puzzle, current, next): boolean
effectiveSkills(puzzle, workerIds, jobId): Record<Skill, number> (true combined skill, trait and
  status included; for the result-screen reveal)
visibleSkills(worker): Record<Skill, number>                 (base + status; what the player sees)
resultsUpTo(puzzle, assignments, hour): JobResult[]         (posts whose interviews ended at or
  before `hour`, plus posts that expired unsent before `hour`)
scoreShift(puzzle, assignments): ShiftResult                (throws on illegal input)
solvePerfect / greedyScore as needed by the gate.

## Binding names and signatures (added 8 Dec 01:10; engine, content and client all code against these)
Content exports (each from its own file, all re-exported by src/shared/content/index.ts):
  NAMES: string[]                       (names.ts)
  TRAITS: TraitDef[]                    (traits.ts)
  CV_LINES: CvLineDef[]                 (cvLines.ts)
  ROLES: Record<Skill, string[]>        (roles.ts; applicant role text by top skill)
  REGULARS: RegularDef[]                (regulars.ts)
  POSTS: JobDef[]                       (posts.ts; team false)
  TEAM_POSTS: JobDef[]                  (teamPosts.ts; team true, slots 3)
  CHEMISTRY: ChemistryRule[]            (chemistry.ts)
  CONTENT: ContentPack                  (index.ts; the eight above as one object)
Engine (src/shared/engine.ts):
  type ContentPack = { names: string[]; traits: TraitDef[]; cvLines: CvLineDef[];
    roles: Record<Skill, string[]>; regulars: RegularDef[]; posts: JobDef[];
    teamPosts: JobDef[]; chemistry: ChemistryRule[] }
  dayString(date: Date): string
  shiftNumberFor(day: string): number
  hourLabel(hour: number): string
  teamKey(workerIds: readonly string[]): string
  teamLabel(names: readonly string[]): string
  generatePuzzle(day: string, mods: DayModifiers): Puzzle
  generatePuzzleFrom(day: string, mods: DayModifiers, content: ContentPack): Puzzle
  allApplicants(puzzle: Puzzle): ShiftWorker[]
  applicantStates(puzzle: Puzzle, assignments: readonly Assignment[], hour: number): ApplicantState[]
  canAssign(puzzle: Puzzle, current: readonly Assignment[], next: Assignment): boolean
  visibleSkills(worker: ShiftWorker): Record<Skill, number>
  effectiveSkills(puzzle: Puzzle, workerIds: readonly string[], jobId: string): Record<Skill, number>
  resultsUpTo(puzzle: Puzzle, assignments: readonly Assignment[], hour: number): JobResult[]
  scoreShift(puzzle: Puzzle, assignments: readonly Assignment[]): ShiftResult
  computeModifiers(prevWorkerIds: readonly string[], use: Record<string, number>): DayModifiers
  buildShareText(puzzle: Puzzle, result: ShiftResult, rankTitle?: string): string

## Ownership (agents edit only their paths; no devvit commands)
- B (engine + server + tests): src/shared/engine.ts, src/shared/*.test.ts, src/shared/rng.ts,
  src/server/**. Phase B1 writes PLACEHOLDER content so the game runs; phase B2 = chemistry.
- A (content): src/shared/content/** (replaces placeholders; must pass content tests).
- C (client): src/client/** (all screens and UI text).
- Orchestrator: types.ts, config.ts, SPEC.md, DECISIONS.md, README.md, docs/**, devvit.json.
