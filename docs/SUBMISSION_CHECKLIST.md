# Submission checklist

Deadline: **Tue 8 Dec 2026, 6:00 pm Pacific = Wed 9 Dec 2026, 10:00 Malaysia time (02:00 UTC)**.

For any rule not listed here, check the official rules page.

Times that matter on the last morning (Malaysia time, Wed 9 Dec):

- 08:00 is midnight UTC. The game moves to the 9 Dec shift, which is shift #3.
- 08:05 is when the scheduled job should create the post "Recruiting Heaven #3 - Dec 9".
- 10:00 is the deadline.

## What the form needs

- [ ] App listing link: `https://developers.reddit.com/apps/oddjobsdaily`
      (confirm the real app name after upload; if Reddit assigned a different name, use that
      name in the link and in `devvit.json`)
- [ ] Demo post link: TODO: DEMO POST LINK
- [ ] The demo post is in a PUBLIC test subreddit with under 200 members:
      r/RecruitingHeavenGame (also `dev.subreddit` in `devvit.json`, used for playtests)
- [ ] Text description, pasted from `docs/DEVPOST.md`, with every TODO filled in or deleted
- [ ] The text says this is a new project built during the submission period
- [ ] `README.md` is in the repo root on the branch the judges will see
- [ ] Optional: video under 1 minute (plan in `docs/VIDEO_SCRIPT.md`): TODO: VIDEO LINK

## Step 1: get the code ready

- [ ] Decide if chemistry ships. The switch is `CHEMISTRY_ENABLED` in `src/shared/config.ts`. If it is off or not finished, delete the one chemistry bullet in `README.md` and in `docs/DEVPOST.md`, and the one chemistry note in `docs/VIDEO_SCRIPT.md`.
- [ ] The re-themed game is merged into `main`
- [ ] `npm run test:types` passes
- [ ] `npm run lint` passes
- [ ] `npm run test:unit` passes
- [ ] `npm run build` passes
- [ ] `main` is pushed, and the README on the repo's front page starts with "# Recruiting Heaven"

## Step 2: upload

- [ ] `npm run deploy` done (type check, lint, then `devvit upload`)
- [ ] The app name shown after upload matches `name` in `devvit.json`
- [ ] The app listing page opens

## Step 3: set up the subreddit

- [ ] The app is installed on the test subreddit
- [ ] The subreddit runs the new version: the post in the feed has the city look (navy and
      cobalt, skyline) and the lobby has Larper, OpenToWork and Vibecoder. If it still shows
      the cork board or Eddie, Zed and Marisol, the subreddit is on an old version of the app
      and needs updating before anything else.
- [ ] The subreddit type is set to PUBLIC in its settings
- [ ] The subreddit has under 200 members

## Step 4: create the demo post

- [ ] Today's post created with the moderator menu item "Post today's shift"
- [ ] The post title reads "Recruiting Heaven #n - Mon D" (for example "Recruiting Heaven #3 - Dec 9")
- [ ] If the newest post is titled "Now Hiring", it was made by the earlier version. Run the
      menu item again after the upload: this version keeps its own record of the day's post
      (`day:post:v5:{day}`), so it makes a fresh "Recruiting Heaven" post with a fresh puzzle.
- [ ] The post in the feed shows the city look, the shift number and "Start shift"
- [ ] "Start shift" opens the game
- [ ] Played one full shift on mobile
- [ ] Played one full shift on desktop
- [ ] The result screen shows stars, the score against perfect and a line for each post
- [ ] Opening the post again shows the stored result, not a new attempt
- [ ] "Share to comments" posts the grid of squares as a comment on the post
- [ ] Demo post link copied into the form and into `docs/DEVPOST.md`

A post stays playable after its day as an archive shift, so the link keeps working for the
judges.

## Step 5: test from a second account

Use an account that is not a moderator of the subreddit and has not played today.

- [ ] Logged out, the demo post link opens and the post is visible
- [ ] Logged in on the second account, the post opens and "Start shift" works
- [ ] The second account gets the same applicants and posts as the first
- [ ] The second account can finish the shift and sees its own result
- [ ] The second account's share comment appears on the post. It is either posted from that
      account, or posted by the app and starts with "u/name's shift:". Both are expected.
- [ ] The result screen's player count went up by one after "Refresh community"
- [ ] The first account's result did not change

The "x% sent the same people" lines only show once 5 players have finished that day's shift.
With two accounts they will not show. That is expected.

## Step 6: check the automatic daily post

- [ ] After 00:05 UTC (08:05 Malaysia time) a new post for the new day is on the subreddit,
      and nobody used the menu item to make it
- [ ] Its title has the next shift number and the new date
- [ ] Yesterday's post now opens as an archive shift and has a button to today's shift
- [ ] Unless the three regulars were sent equally often yesterday, the most-sent regular
      shows "burnt out" in today's lobby and the least-sent one shows "fired up"

If the new post is missing at 08:10, make it with the menu item and note that the scheduled
job did not run.

## Step 7: fill in the form

- [ ] App listing link pasted
- [ ] Demo post link pasted
- [ ] Text description pasted
- [ ] Video link pasted, or the video line removed from the text
- [ ] Every link in the form opens the right page in a private browser window
- [ ] No TODO left in the pasted text
- [ ] Submitted before 10:00 Malaysia time on Wed 9 Dec

## Optional

- [ ] Feedback survey completed
