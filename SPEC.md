SPEC (v2: teams)

v1 (one worker per job) is tagged v1-solo. Where v2 differs, v2 replaces it.

PITCH
You run a small odd-jobs agency. Every player gets the same daily shift, 9am to 5pm, played in 8 one-hour turns. 12-14 strange jobs arrive during the shift and overlap, so there is always more work than hands. Some jobs need one worker, some need a crew of 2 or 3. You build a team from your 5 workers and send it. Everyone on the team is away for the job's duration, then comes back. Jobs that wait too long expire. There is no luck, so there is a perfect score to chase. After the shift you get a result card with a funny line per job, score against perfect, streak, how other players built their teams, and a share-to-comments button. Community twist: the worker all players used most today is burnt out tomorrow, and the least used is fired up.

RULES
1. Hours are indexes 0-7 (0 = 9am, 7 = 4pm). The shift ends after hour 7.
2. Skills are muscle, brains, charm. Worker base skills are 1-5 and sum to 9.
3. Each worker has one quirk: a tag and a modifier of +2 or -2, applied to every needed skill on jobs that carry that tag.
4. Status modifier on all skills: burntOut -1, firedUp +1, normal 0.
5. A job has teamMax 1, 2 or 3: the most workers it accepts. It has 1-2 tags and a duration of 1-4 hours. Needs and pay depend on teamMax (pay in steps of 10):
   - teamMax 1: one skill at 3-6, or two skills at 2-4 each. Pay 20-60.
   - teamMax 2: one or two skills, each needed at 6-9 (a team total). Pay 50-90.
   - teamMax 3: one or two skills, each needed at 9-13 (a team total). Pay 80-120.
6. A job can be assigned at hour h only when arrives <= h < arrives + patience. Otherwise it is missed.
7. A team is 1 to teamMax distinct workers, assigned in one go at one hour. Every member is busy for hours h to h+duration-1 and free from hour h+duration. A worker is in only one job at a time. A job gets at most one team. The player can undo a team until Next hour is pressed.
8. A member's effective skill = base + quirk mod (if the job has that tag) + status mod. Team skill for a skill = sum over members of their effective skill, each member counting as at least 0 (a worker never lowers a team). shortfall = sum over needed skills of max(0, need - team skill). Rating: 0 great (100% pay), 1 ok (60%), 2 messy (30%), 3+ disaster (0%), unassigned missed (0). earned = Math.round(pay * pct).
9. score = sum of earned. perfectScore = best possible with full knowledge (exact solver). Stars: >=90% of perfect is 3, >=70% is 2, >=40% is 1, else 0.
10. The player sees jobs that have arrived plus a dimmed preview of next hour's arrivals. Later jobs are hidden in the UI only (the full puzzle is sent to the client).
11. One counted attempt per player per day. The first submission is final.
12. Day is the UTC date string YYYY-MM-DD. shiftNumber = days since LAUNCH_DAY "2026-12-07", plus 1.
13. Outcome lines: {worker} is the team leader's name (the first id in workerIds, i.e. the first worker the player added). {team} is every member's name in workerIds order: "Pip", "Big Bruno and Pip", "Big Bruno, Pip and Kai". A missed line uses neither; any stray placeholder there becomes "Nobody".

DAILY GENERATION (deterministic)
Seed = hash(day + salt). Pick 5 of the 10 roster workers, always including the burnt-out and fired-up workers when given. Pick 12-14 jobs without repeats (the pool needs at least 12): ceil(n/2) with teamMax 1, the rest with teamMax 2 or 3. Arrivals over hours 0-6, at most 3 per hour, 2-3 at hour 0, none at hour 7. Patience is 1-2. A typical hour should have more open work than free workers. Compute perfectScore with the solver.
Quality gate: retry with salt+1 (engine constant for the number of tries) until perfectScore >= 70% of total pay AND the greedy player scores 45%-80% of perfect. If no try passes, keep the closest one. Total generation for one day, all tries included, must finish under 2 seconds on a laptop.
Greedy player: each hour, each waiting job in arrival order takes the smallest team of free workers that rates great (ties go to roster order). Otherwise it takes the free team, up to teamMax, with the lowest shortfall (ties: smaller team, then roster order). If that team would earn 0, it sends nothing and the job waits; a real player would not send a disaster.
Solver: exact. DFS over hours with memoization on (hour, worker free times, jobs done) plus a branch-and-bound upper bound. It only considers teams no bigger than teamMax, and skips teams with a member who adds nothing (the team earns the same without them). Skipping is exact, because the smaller team earns the same and ties up fewer workers.

COMMUNITY MODIFIERS
For day D, read day D-1 usage counts over all submitted shifts, among D-1's 5 workers. workerUse counts each team member once per job. Most used becomes burntOut, least used becomes firedUp. Ties go to the alphabetically lower id. No submissions, or max equal to min, means no modifiers. A day's puzzle is generated once on the server and frozen in Redis under puzzle:v2:{day}. Every per-day key carries v2 so no v1 data is reused.

TYPES (type aliases, named exports; src/shared/types.ts is the source of truth)
  Skill = 'muscle' | 'brains' | 'charm'
  Tag = 'animals' | 'water' | 'heights' | 'kids' | 'tech' | 'food' | 'spooky' | 'crowds'
  Rating = 'great' | 'ok' | 'messy' | 'disaster' | 'missed'
  WorkerStatus = 'normal' | 'burntOut' | 'firedUp'
  WorkerDef = { id: string; name: string; role: string; bio: string; skills: Record<Skill, number>; quirk: { text: string; tag: Tag; mod: 2 | -2 } }
  JobDef = { id: string; title: string; client: string; blurb: string; tags: Tag[]; needs: Partial<Record<Skill, number>>; teamMax: 1 | 2 | 3; duration: 1 | 2 | 3 | 4; pay: number; lines: Record<Rating, string> }   (lines use {worker} and/or {team})
  ShiftWorker = WorkerDef & { status: WorkerStatus }
  ShiftJob = JobDef & { arrives: number; patience: number }
  DayModifiers = { burntOutId: string | null; firedUpId: string | null }
  Puzzle = { day: string; shiftNumber: number; workers: ShiftWorker[]; jobs: ShiftJob[]; perfectScore: number }
  Assignment = { jobId: string; workerIds: string[]; hour: number }   (workerIds[0] is the leader)
  JobResult = { jobId: string; workerIds: string[]; hour: number | null; rating: Rating; earned: number; line: string }   (workerIds empty when missed)
  ShiftResult = { score: number; perfectScore: number; stars: 0 | 1 | 2 | 3; jobs: JobResult[] }
  CommunityStats = { day: string; players: number; avgScore: number; picks: Record<string, Record<string, number>>; workerUse: Record<string, number>; tomorrow: DayModifiers }   (picks[jobId][teamKey or 'missed'] = count; teamKey = sorted worker ids joined with "+")
  PlayerState = { username: string; streak: number; bestStreak: number; result: ShiftResult | null; assignments: Assignment[] | null }
  ShiftResponse = { puzzle: Puzzle; player: PlayerState; community: CommunityStats | null }
  SubmitRequest = { day: string; assignments: Assignment[] }
  SubmitResponse = { result: ShiftResult; player: PlayerState; community: CommunityStats }
  ShareResponse = { ok: boolean; message: string }
  ApiError = { status: 'error'; message: string }

ENGINE API (src/shared/engine.ts, pure, no Devvit imports, used by client and server)
  dayString(date: Date): string
  shiftNumberFor(day: string): number
  hourLabel(hour: number): string
  generatePuzzle(day: string, mods: DayModifiers): Puzzle
  generatePuzzleFrom(day, mods, roster: WorkerDef[], jobPool: JobDef[]): Puzzle
  teamKey(workerIds: string[]): string   (sorted ids joined with "+")
  teamLabel(names: string[]): string   ("Pip", "Big Bruno and Pip", "A, B and C")
  teamSkills(puzzle: Puzzle, workerIds: string[], jobId: string): Record<Skill, number>   (rule 8 team skill for every skill; [] gives zeros)
  previewRating(puzzle: Puzzle, workerIds: string[], jobId: string): WorkedRating   (throws on unknown ids; [] rates by zero team skill)
  earnedFor(pay: number, rating: Rating): number
  canAssign(puzzle: Puzzle, current: Assignment[], next: Assignment): boolean   (1..teamMax distinct known workers, job known and not yet assigned, hour in window, every member free for the full duration)
  workerFreeAt(puzzle: Puzzle, current: Assignment[], workerId: string): number
  scoreShift(puzzle: Puzzle, assignments: Assignment[]): ShiftResult   (throws on illegal input)
  solvePerfect(workers: ShiftWorker[], jobs: ShiftJob[]): number
  greedyScore(workers: ShiftWorker[], jobs: ShiftJob[]): number
  computeModifiers(prevWorkerIds: string[], use: Record<string, number>): DayModifiers
  buildShareText(puzzle: Puzzle, result: ShiftResult): string

SHARE TEXT (spoiler-free)
Line 1: Odd Jobs Daily #<n> · <score>/<perfect> plus stars. Then one row per hour that had arrivals, like "9am 🟩🟨", one square per job in arrival order: 🟩 great, 🟨 ok, 🟧 messy, 🟥 disaster, ⬛ missed. No job or worker names.

API (Hono, JSON, under /api)
  GET /api/shift returns ShiftResponse. Day is the day stored for this post, else today UTC. community stays null until the player has submitted.
  POST /api/submit takes SubmitRequest and returns SubmitResponse. Re-score on the server with scoreShift, which rejects any illegal team. Reject a wrong day or malformed assignments. A repeat submission returns the stored result. Update stats and streak (streak only moves when day is today UTC).
  GET /api/community returns CommunityStats for the post's day.
  POST /api/share returns ShareResponse. Post the player's share text as a comment on the current post.
  Internal: a moderator menu item "Post today's shift", an onAppInstall trigger that creates today's post, and a daily scheduler job at 00:05 UTC that creates the day's post if missing. Post title: "Odd Jobs Daily #<n> - <Mon D>". Store post-to-day and day-to-post in Redis.

V2 BUILD (four agents in parallel; each edits only its own paths, no commits, no devvit commands)

AGENT A - ENGINE. Owns src/shared/engine.ts, src/shared/*.test.ts.
Implement rules 5-13, DAILY GENERATION and the ENGINE API. solvePerfect stays exact (see Solver). Print generation timing in a test. Tests: rules, determinism, canAssign team cases, brute-force check of solvePerfect on small cases, greedy behaviour, quality gate, and a 60-day balance report (perfect share, greedy share, pass rate, timing). Use fixtures, since content lands in parallel.

AGENT B - CONTENT. Owns src/shared/content/**.
Add teamMax to every job. Convert about 15 existing jobs into team jobs with team-sized needs and pay, and write 15 new team jobs (big, silly, small-town events that clearly need a crew). Team jobs mostly last 1-2 hours. Lines use {worker} or {team}. Keep all v1 tone, length and banned-content rules. Every team job can be done great by some roster team of size <= teamMax, and by no single normal-status worker. Update content.test.ts.

AGENT C - SERVER. Owns src/server/**.
Team assignments, the new picks format, workerUse counting each member once per job, and v2 per-day Redis keys. Validate that every team is legal on submit.

AGENT D - CLIENT. Owns src/client/**.
Tap a job to select it. Tap free workers to add or remove them, up to teamMax. Show the job's needs as paper-style bars: each shows the need, fills with the current team total, and turns green when met. Show the live predicted rating and pay. "Send team" assigns. Assigned tickets show the team's portraits; tapping one undoes it this hour. The result screen shows each job's team and "x% sent the same team". The job board is its own component (a town map will replace it later). First-visit tips: tap a job, tap workers to build a team, press Send, press Next hour.
Look (unchanged): a small-town office. Job tickets as paper slips on a cork board, workers as ID badges, a punch clock for time. Warm paper tones, dark ink, one accent colour. No superhero theme, radar or spider charts, or neon city map.
Hard limits: fits 360x640 with no page scroll during play (lists may scroll inside), touch targets at least 44px, strong contrast, respects reduced motion, no external network requests, no window.alert.
