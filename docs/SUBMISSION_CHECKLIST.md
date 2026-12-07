# Submission checklist

Deadline: **Wed 9 Dec 2026, 10:00 Malaysia time (02:00 UTC)**.

For any rule not listed here, check the official rules page.

## Required for the submission form

- [ ] App listing link: `https://developers.reddit.com/apps/oddjobsdaily`
      (confirm the real app name after upload; if Reddit assigned a different name, use that
      name in the link and in `devvit.json`)
- [ ] Demo post link: `<demo post link>`
- [ ] Test subreddit `<test subreddit name>` is set to PUBLIC
- [ ] Test subreddit has under 200 members
- [ ] Submission text pasted from `docs/DEVPOST.md`, with every `<placeholder>` filled in
- [ ] Submission text states that this is a new project built during the submission period

## Optional

- [ ] Video under 1 minute (plan in `docs/VIDEO_SCRIPT.md`): `<video link>`
- [ ] Feedback survey completed

## Pre-submit checks

Code:

- [ ] `npm run test:types` passes
- [ ] `npm run lint` passes
- [ ] `npm run test:unit` passes
- [ ] `npm run build` passes
- [ ] `npm run deploy` done (type check, lint, then `devvit upload`)
- [ ] App name shown after upload matches `name` in `devvit.json`

On Reddit:

- [ ] App installed on the test subreddit
- [ ] Today's post created with the moderator menu item "Post today's shift"
- [ ] Post title reads "Odd Jobs Daily #<n> - <Mon D>"
- [ ] Splash view loads in the feed and "Start shift" opens the game
- [ ] Played one full shift on mobile
- [ ] Played one full shift on desktop
- [ ] Result card shows stars, score against perfect and an outcome line per job
- [ ] Opening the post again shows the stored result, not a new attempt
- [ ] Share button posts the spoiler-free comment on the post
- [ ] Demo post opens for a logged-out or second account (subreddit is public)

Final pass:

- [ ] All links in the submission form open the right page
- [ ] No placeholder text left in the submission
- [ ] Submitted before the deadline
