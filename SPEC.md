SPEC

PITCH
You run a small odd-jobs agency. Every player gets the same daily shift, 9am to 5pm, played in 8 one-hour turns. About 10 strange jobs arrive during the shift. You send one of 5 workers to each job. A worker is away for the job's duration, then comes back. Jobs that wait too long expire. There is no luck, so there is a perfect score to chase. After the shift you get a result card with a funny line per job, score against perfect, streak, how other players assigned, and a share-to-comments button. Community twist: the worker all players used most today is burnt out tomorrow, and the least used is fired up.

RULES
1. Hours are indexes 0-7 (0 = 9am, 7 = 4pm). The shift ends after hour 7.
2. Skills are muscle, brains, charm. Worker base skills are 1-5 and sum to 9.
3. Each worker has one quirk: a tag and a modifier of +2 or -2, applied to every needed skill on jobs that carry that tag.
4. Status modifier on all skills: burntOut -1, firedUp +1, normal 0.
5. A job needs one skill at level 3-6, or two skills at 2-4 each. It has 1-2 tags, a duration of 1-3 hours, and pay of 20-60 in steps of 10.
6. A job can be assigned at hour h only when arrives <= h < arrives + patience. Otherwise it is missed.
7. A worker assigned at hour h is busy for hours h to h+duration-1 and free from hour h+duration. One worker per job, one job per worker at a time.
8. effective = base + quirk mod (if tag matches) + status mod. shortfall = sum over needed skills of max(0, need - effective). Rating: 0 great (100% pay), 1 ok (60%), 2 messy (30%), 3+ disaster (0%), unassigned missed (0). earned = Math.round(pay * pct).
9. score = sum of earned. perfectScore = best possible with full knowledge (exact solver). Stars: >=90% of perfect is 3, >=70% is 2, >=40% is 1, else 0.
10. The player sees jobs that have arrived plus a dimmed preview of next hour's arrivals. Later jobs are hidden in the UI only (v1 sends the full puzzle to the client).
11. One counted attempt per player per day. The first submission is final.
12. Day is the UTC date string YYYY-MM-DD. shiftNumber = days since LAUNCH_DAY "2026-12-07", plus 1.

DAILY GENERATION (deterministic)
Seed = hash(day + salt). Pick 5 of the 10 roster workers, always including the burnt-out and fired-up workers when given. Pick 10 jobs without repeats. Arrivals: 2 jobs at hour 0, the rest over hours 1-6 with at most 2 per hour, none at hour 7. Patience is 1-3 with 2 most common. Compute perfectScore with the solver. Quality gate: retry with salt+1, up to 40 tries, until perfectScore >= 75% of total pay AND a greedy player (each hour, each waiting job in arrival order takes its best free worker) scores 50%-92% of perfect. If no try passes, keep the closest one.

COMMUNITY MODIFIERS
For day D, read day D-1 usage counts over all submitted shifts, among D-1's 5 workers. Most used becomes burntOut, least used becomes firedUp. Ties go to the alphabetically lower id. No submissions, or max equal to min, means no modifiers. A day's puzzle is generated once on the server and frozen in Redis.

TYPES (type aliases, named exports)
  Skill = 'muscle' | 'brains' | 'charm'
  Tag = 'animals' | 'water' | 'heights' | 'kids' | 'tech' | 'food' | 'spooky' | 'crowds'
  Rating = 'great' | 'ok' | 'messy' | 'disaster' | 'missed'
  WorkerStatus = 'normal' | 'burntOut' | 'firedUp'
  WorkerDef = { id: string; name: string; role: string; bio: string; skills: Record<Skill, number>; quirk: { text: string; tag: Tag; mod: 2 | -2 } }
  JobDef = { id: string; title: string; client: string; blurb: string; tags: Tag[]; needs: Partial<Record<Skill, number>>; duration: 1 | 2 | 3; pay: number; lines: Record<Rating, string> }   (lines use the placeholder {worker})
  ShiftWorker = WorkerDef & { status: WorkerStatus }
  ShiftJob = JobDef & { arrives: number; patience: number }
  DayModifiers = { burntOutId: string | null; firedUpId: string | null }
  Puzzle = { day: string; shiftNumber: number; workers: ShiftWorker[]; jobs: ShiftJob[]; perfectScore: number }
  Assignment = { jobId: string; workerId: string; hour: number }
  JobResult = { jobId: string; workerId: string | null; hour: number | null; rating: Rating; earned: number; line: string }
  ShiftResult = { score: number; perfectScore: number; stars: 0 | 1 | 2 | 3; jobs: JobResult[] }
  CommunityStats = { day: string; players: number; avgScore: number; picks: Record<string, Record<string, number>>; workerUse: Record<string, number>; tomorrow: DayModifiers }   (picks[jobId][workerId or 'missed'] = count)
  PlayerState = { username: string; streak: number; bestStreak: number; result: ShiftResult | null; assignments: Assignment[] | null }
  ShiftResponse = { puzzle: Puzzle; player: PlayerState; community: CommunityStats | null }
  SubmitRequest = { day: string; assignments: Assignment[] }
  SubmitResponse = { result: ShiftResult; player: PlayerState; community: CommunityStats }
  ShareResponse = { ok: boolean; message: string }
  ApiError = { status: 'error'; message: string }

ENGINE API (src/shared/engine.ts, pure, no Devvit imports, used by client and server)
  dayString(date: Date): string
  shiftNumberFor(day: string): number
  generatePuzzle(day: string, mods: DayModifiers): Puzzle
  previewRating(puzzle: Puzzle, workerId: string, jobId: string): Rating
  canAssign(puzzle: Puzzle, current: Assignment[], next: Assignment): boolean
  scoreShift(puzzle: Puzzle, assignments: Assignment[]): ShiftResult   (throws on illegal input)
  solvePerfect(workers: ShiftWorker[], jobs: ShiftJob[]): number
  computeModifiers(prevWorkerIds: string[], use: Record<string, number>): DayModifiers
  buildShareText(puzzle: Puzzle, result: ShiftResult): string

SHARE TEXT (spoiler-free)
Line 1: Odd Jobs Daily #<n> · <score>/<perfect> plus stars. Then one row per hour that had arrivals, like "9am 🟩🟨", one square per job in arrival order: 🟩 great, 🟨 ok, 🟧 messy, 🟥 disaster, ⬛ missed. No job names.

API (Hono, JSON, under /api)
  GET /api/shift returns ShiftResponse. Day is the day stored for this post, else today UTC. community stays null until the player has submitted.
  POST /api/submit takes SubmitRequest and returns SubmitResponse. Re-score on the server with scoreShift. Reject a wrong day or illegal assignments. A repeat submission returns the stored result. Update stats and streak (streak only moves when day is today UTC).
  GET /api/community returns CommunityStats for the post's day.
  POST /api/share returns ShareResponse. Post the player's share text as a comment on the current post. Post as the user if the docs' user-actions feature works in playtest, otherwise from the app account starting with "u/<name>'s shift:".
  Internal: a moderator menu item "Post today's shift", an onAppInstall trigger that creates today's post, and a daily scheduler job at 00:05 UTC that creates the day's post if missing. Post title: "Odd Jobs Daily #<n> - <Mon D>". Store post-to-day and day-to-post in Redis.

AGENT A - ENGINE. Owns src/shared/engine.ts, src/shared/rng.ts, src/shared/*.test.ts.
Implement ENGINE API exactly. The solver must be exact (DFS over hours with memoization) and run under 300 ms for 10 jobs and 5 workers. Import WORKERS and JOBS from src/shared/content/index.ts, but test with your own fixtures because content lands in parallel. Tests with node --test: same day gives the same puzzle, rules 6-9, solver >= greedy and equal to brute force on small cases, quality gate, modifiers, share text.

AGENT B - CONTENT. Owns src/shared/content/**.
Write 10 workers and at least 48 jobs, exported as WORKERS and JOBS from index.ts. Workers are distinct, funny, ordinary people (for example a grandma, an intern, a retired wrestler). Vary the skill builds. Spread quirk tags over all 8 tags with a mix of +2 and -2. Jobs: title up to 40 characters, a client name, blurb up to 110 characters, needs per rule 5, harder or longer jobs pay more, and five outcome lines up to 120 characters each using {worker}. Each skill is the main need in about a third of jobs, and each tag appears on at least 5 jobs. Tone: dry, absurd, kind, small-town, family-friendly. No real people, brands, Reddit references, politics, or jokes about any group of people. Add content.test.ts that checks every constraint.

AGENT C - SERVER. Owns src/server/**, devvit.json.
Implement API and the internal routes using the template's patterns (context, redis, reddit from @devvit/web/server). Register every menu item, trigger and scheduler job in devvit.json as the docs describe. Document the Redis key layout at the top of one file. Return ApiError JSON on failures. Remove the counter and example-form routes.

AGENT D - CLIENT. Owns src/client/**.
splash.html (inline feed view, keep it light): game name, shift number, one-line pitch, and a "Start shift" button calling requestExpandedMode(e.nativeEvent, 'game'). If already played, show score and stars with "View results".
game.html play state: header with clock, hour and running score. Job tickets show title, client, tags, needs as numbers, duration, pay and hours left. A dimmed strip previews next hour's jobs. A worker tray shows 5 workers with skills, quirk and status (free, away until <time>, burnt out, fired up). Tap a job to select it, then each free worker shows the predicted rating. Tap a worker to assign. Tap again before advancing to undo. A "Next hour" button advances the clock and reads "End shift" on the last hour, which submits. Save progress per day in localStorage inside try/catch so a reload resumes.
Result state, one scrollable screen: stars, score against perfect, each job's outcome line with "x% sent the same worker", streak, a live teaser of who is heading for burnt out tomorrow, and a Share button that calls /api/share then showToast.
First visit: three short coach marks (tap a job, tap a worker, press Next hour). No wall of text.
Look: a small-town office. Job tickets as paper slips on a cork board, workers as ID badges, a punch clock for time. Warm paper tones, dark ink, one accent colour. Draw each worker as an inline SVG portrait generated from a hash of the worker id. No emoji as main artwork, no stock template look.
Hard limits: fits 360x640 with no page scroll during play (lists may scroll inside), touch targets at least 44px, strong contrast, respects reduced motion, no external network requests (bundle fonts and images), no window.alert.

AGENT E - DOCS. Owns README.md, docs/**.
README.md in the repo root: what the game is, how to play, how daily content and the community modifier work, tech used, how to run. docs/DEVPOST.md: submission text (inspiration, what it does, how we built it, challenges, what's next), stating it is a new project built during the submission period. docs/SUBMISSION_CHECKLIST.md: app listing link developers.reddit.com/apps/<app-name>, demo post link, test subreddit set to PUBLIC with under 200 members, optional video under 1 minute, optional feedback survey. docs/VIDEO_SCRIPT.md: a 45-second screen recording plan. Plain wording, no invented numbers.
