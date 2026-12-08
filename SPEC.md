NOTE: this file describes the old v3 game, before the re-theme to Now Hiring. It is kept for history only.
The current rule set is docs/RECRUITER_SPEC.md. Where the two files disagree, docs/RECRUITER_SPEC.md wins.
The last v3 commit is tagged pre-recruiter.

SPEC (v3: hidden needs, free team size)

v1 (one worker per job) is tagged v1-solo. v2 (teams capped at teamMax, needs shown) is tagged
v2-teams. Where v3 differs, v3 replaces it.

PITCH
You run a small odd-jobs agency. Every player gets the same daily shift, 9am to 5pm, played in 8 one-hour turns. 12-14 strange jobs arrive during the shift and overlap, so there is always more work than hands. A job only tells you its story: who the client is and what went wrong. You read it, work out what it really takes, and send whoever you think fits, one worker or a whole crew. Everyone on the team is away for the job's duration, then comes back, and only then do you learn how it went. Jobs that wait too long expire. There is no luck, so there is a perfect score to chase. After the shift the result card reveals what every job really needed, with a funny line per job, score against perfect, streak, how other players built their teams, and a share-to-comments button. Community twist: the worker all players used most today is burnt out tomorrow, and the least used is fired up.

RULES
1. Hours are indexes 0-7 (0 = 9am, 7 = 4pm). The shift ends after hour 7.
2. Skills are muscle, brains, charm. Players read them as Muscle, Intelligence and Charm: brains
   is shown as Intelligence (INT in the fixed-width skill slots: need bars, worker card, worker
   picker), while code, types, keys and data keep brains. Worker base skills are 1-5 and sum to 9.
3. Each worker has one quirk: a tag and a modifier of +2 or -2, applied to every needed skill on jobs that carry that tag.
4. Status modifier on all skills: burntOut -1, firedUp +1, normal 0.
5. A job has an intended crew size teamMax 1, 2 or 3. It is used only to write and validate needs and pay; it is not a limit and the player never sees it. A job has 1-2 tags and a duration of 1-4 hours. Needs and pay depend on teamMax (pay in steps of 10):
   - teamMax 1: one skill at 3-6, or two skills at 2-4 each. Pay 20-60.
   - teamMax 2: one or two skills, each needed at 6-9 (a team total). Pay 50-90.
   - teamMax 3: one or two skills, each needed at 9-13 (a team total). Pay 80-120.
6. A job can be assigned at hour h only when arrives <= h < arrives + patience. Otherwise it is missed.
7. A team is 1 to 5 distinct workers of the shift (any number of free workers, on any job), assigned in one go at one hour. Every member is busy for hours h to h+duration-1 and free from hour h+duration. A worker is in only one job at a time. A job gets at most one team. The player can undo a team until Next hour is pressed.
8. A member's effective skill = base + quirk mod (if the job has that tag) + status mod. Team skill for a skill = sum over members of their effective skill, each member counting as at least 0 (a worker never lowers a team). shortfall = sum over needed skills of max(0, need - team skill). Rating: 0 great (100% pay), 1 ok (60%), 2 messy (30%), 3+ disaster (0%), unassigned missed (0). earned = Math.round(pay * pct).
9. score = sum of earned. perfectScore = best possible with full knowledge (exact solver). Stars: >=85% of perfect is 3, >=60% is 2, >=35% is 1, else 0.
10. The player sees jobs that have arrived plus a dimmed preview of next hour's arrivals (title only). Later jobs are hidden in the UI only (the full puzzle, needs included, is sent to the client).
11. One counted attempt per player per day. The first submission is final.
12. Day is the UTC date string YYYY-MM-DD. shiftNumber = days since LAUNCH_DAY "2026-12-07", plus 1.
13. Outcome lines: {worker} is the team leader's name (the first id in workerIds, i.e. the first worker the player added). {team} is every member's name in workerIds order: "Pip", "Big Bruno and Pip", "Big Bruno, Pip and Kai". A missed line uses neither; any stray placeholder there becomes "Nobody".
14. Hidden needs. During play a job shows only its scenario: title, client, blurb, duration, pay and time left. No skill needs, no numbers, no need bars, no tag chips, no crew size, no predicted rating. The title and blurb must make every needed skill and every tag clear to a careful reader in plain words, without naming a skill or giving numbers. Bigger needs sound bigger (a crowd, a ton, a whole street).
15. Feedback. Nothing about the outcome shows when a team is sent. When the team comes back (at hour h+duration), the ticket is stamped with the rating and its outcome line, and the earned total updates. Jobs still running at 5pm are stamped on the result screen.
16. The reveal. The result screen shows, per job: the team sent, the rating, the true needs as paper bars against what the team had (rule 8 team skill), the tags, and the job's why line.
17. Worker cards still show skills, quirk text and status. Quirks apply as before; the player must spot from the scenario that a job involves water, heights and so on.

DAILY GENERATION (deterministic)
Seed = hash(day + salt). Pick 5 of the 10 roster workers, always including the burnt-out and fired-up workers when given. Pick 12-14 jobs without repeats (the pool needs at least 12): ceil(n/2) with teamMax 1, the rest with teamMax 2 or 3. Arrivals over hours 0-6, at most 3 per hour, 2-3 at hour 0, none at hour 7. Patience is 1-2. A typical hour should have more open work than free workers. Compute perfectScore with the solver.
Quality gate: retry with salt+1 (engine constant for the number of tries) until perfectScore >= 70% of total pay AND the greedy player scores 45%-80% of perfect. If no try passes, keep the closest one. Total generation for one day, all tries included, must finish under 2 seconds on a laptop.
Greedy player (full knowledge, used only for the gate): each hour, each waiting job in arrival order takes the free team of any size with the lowest shortfall (ties: smaller team, then roster order), so the smallest great team wins when one exists. If that team would earn 0, it sends nothing and the job waits; a real player would not send a disaster.
Solver: exact. DFS over hours with memoization on (hour, worker free times, jobs done) plus a branch-and-bound upper bound. It considers teams of every size, and skips teams with a member who adds nothing (the team earns the same without them). Skipping is exact, because the smaller team earns the same and ties up fewer workers.

COMMUNITY MODIFIERS
For day D, read day D-1 usage counts over all submitted shifts, among D-1's 5 workers. workerUse counts each team member once per job. Most used becomes burntOut, least used becomes firedUp. Ties go to the alphabetically lower id. No submissions, or max equal to min, means no modifiers. A day's puzzle is generated once on the server and frozen in Redis under puzzle:v3:{day}. Every per-day key carries v3 so no v1 or v2 data is reused.

TYPES (type aliases, named exports; src/shared/types.ts is the source of truth)
  Skill = 'muscle' | 'brains' | 'charm'
  Tag = 'animals' | 'water' | 'heights' | 'kids' | 'tech' | 'food' | 'spooky' | 'crowds'
  Rating = 'great' | 'ok' | 'messy' | 'disaster' | 'missed'
  WorkerStatus = 'normal' | 'burntOut' | 'firedUp'
  WorkerDef = { id: string; name: string; role: string; bio: string; skills: Record<Skill, number>; quirk: { text: string; tag: Tag; mod: 2 | -2 } }
  JobDef = { id: string; title: string; client: string; blurb: string; why: string; tags: Tag[]; needs: Partial<Record<Skill, number>>; teamMax: 1 | 2 | 3; duration: 1 | 2 | 3 | 4; pay: number; lines: Record<Rating, string> }   (lines use {worker} and/or {team}; why is at most 90 characters, result screen only; teamMax is the intended crew size, not a limit)
  ShiftWorker = WorkerDef & { status: WorkerStatus }
  ShiftJob = JobDef & { arrives: number; patience: number }
  DayModifiers = { burntOutId: string | null; firedUpId: string | null }
  Puzzle = { day: string; shiftNumber: number; workers: ShiftWorker[]; jobs: ShiftJob[]; perfectScore: number }
  Assignment = { jobId: string; workerIds: string[]; hour: number }   (workerIds[0] is the leader; 1 to 5 workers)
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
  previewRating(puzzle: Puzzle, workerIds: string[], jobId: string): WorkedRating   (throws on unknown ids; [] rates by zero team skill; never shown during play)
  earnedFor(pay: number, rating: Rating): number
  canAssign(puzzle: Puzzle, current: Assignment[], next: Assignment): boolean   (1 or more distinct known workers, job known and not yet assigned, hour in window, every member free for the full duration)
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

V3 BUILD (three agents in parallel; each edits only its own paths, no commits, no devvit commands)
The orchestrator owns src/shared/types.ts, src/server/**, SPEC.md, DECISIONS.md, README.md and docs/**.

AGENT A - ENGINE. Owns src/shared/engine.ts, src/shared/*.test.ts.
Free team size (rule 7) in canAssign, scoreShift, greedy and solver. New stars (rule 9). Keep the solver exact (brute-force check on small cases) and a full day's generation under 2 seconds. Fixtures gain why. Rerun the 60-day balance report.

AGENT B - CONTENT. Owns src/shared/content/**.
Review every job against rule 14 and rewrite any title or blurb that fails. Write the why line for every job. Tests: why present and at most 90 characters, no title or blurb contains muscle, brains, intelligence or charm.

AGENT D - CLIENT. Owns src/client/**.
Rules 14-17 in the UI. Team building stays: tap a job, tap any free workers, press Send. Tips: read the job, pick who you think fits, press Send, press Next hour.
Look (unchanged): a small-town office. Job tickets as paper slips on a cork board, workers as ID badges, a punch clock for time. Warm paper tones, dark ink, one accent colour. No superhero theme, radar or spider charts, or neon city map.
Hard limits: fits 360x640 with no page scroll during play (lists may scroll inside), touch targets at least 44px, strong contrast, respects reduced motion, no external network requests, no window.alert.
