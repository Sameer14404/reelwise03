# Project status

What is done, what we are working on, and what comes next. Update this file whenever a piece of work is finished.
The order and details of each part are in [BUILD_PLAN.md](BUILD_PLAN.md).

**Last updated:** December 29, 2026

## Now

- **Waiting on Sameer:** test the dashboard (Part 3) and sign-in (Part 2), and watch the three Part 1 videos.
- **To fix in the dashboard:** the three problems listed under [Code review](#code-review-of-the-dashboard).
- **Next to design in Stitch:** the Idea screen, then Settings. They complete Part 3.
- **Code:** everything up to the dashboard is on `dev` and pushed. `main` is behind and has none of the sign-in or dashboard work.

## Parts

| Part | Status | What is left |
|---|---|---|
| Landing page | Done | Real testimonials, Privacy and Terms (Part 10) |
| 1. Prove the video quality | Built, needs approval | Sameer watches the three videos and approves them |
| 2. Accounts and sign-in | Built and reviewed, needs testing | Manual testing |
| 3. Dashboard and projects | In progress | Dashboard is built and reviewed; it needs three fixes and manual testing. Idea screen, autosave and Settings need designs, then building |
| 4. Storyboard | Not started | Placeholder screen; Inngest is connected but has no jobs |
| 5. Generate, preview and download | Not started | Placeholder screen; needs a Cloudflare R2 account |
| 6. Changes by chat | Not started | One-scene changes work from the command line only |
| 7. Put it online | Not started | Needs a Vercel account |
| 8. More visuals | Not started | Labeled diagram, chart and timeline scenes |
| 9. Instagram | Not started | The plan says to start the Meta developer setup during Part 2 |
| 10. Final testing | Not started | |

Each feature follows four steps: **design in Stitch → develop → manual testing → code review**.

## Part 1 videos to review

All three use the real Gemini plan and ElevenLabs voice, and passed the automatic checks. They are only on Sameer's Mac; `runs/` is not in Git.

| Topic | Chosen length | Actual | File |
|---|---|---|---|
| RAM versus storage | 30 s | 30 s | `runs/20261229-133606-120e/output.mp4` |
| Water cycle | 60 s | 64 s | `runs/20261229-133324-3fea/output.mp4` |
| Binary search | 90 s | 85 s | `runs/20261229-133337-5573/output.mp4` |

## Code review of the dashboard

Reviewed December 29, 2026. Not fixed yet:

1. **Two projects from one intention:** the "Create video" button works again as soon as the server replies, while the Idea page is still opening. A second click then makes another project (`components/app/create-video.tsx`).
2. **Frozen page after rotating a tablet:** if the phone menu is open when the screen becomes 1024 px or wider, the menu disappears but the page behind it stays blocked (`components/app/app-shell.tsx`).
3. **Rename can lose what was typed:** selecting the name with the mouse and letting go outside the dialog closes it without saving (`components/app/modal.tsx`).

## Open questions

- Should invited people create their own account? "Create account" and "Invite needed" are designed in Stitch but not built. Today accounts are added with `npm run users`. "Invite needed" would also reveal whether an email is on the invite list.
- The dashboard has two Stitch versions. The newer one, with the sidebar, was built; the older top-bar screens can be removed from Stitch.
- The rename dialog had no design, so it follows the delete dialog. Approve it, or design one.
- Four things were built without a Stitch design: the error page, the invite-only note, the darker field borders and the sideways phone layout. Approve them, or update Stitch.

## Checks

Last run December 29, 2026: type checks, 21 unit tests, 23 database tests and the production build all passed. The dashboard was also checked in a real browser on desktop and phone sizes.

## Work log

Newest first. Add an entry when something is finished.

### December 29, 2026

- **Code review of sign-in and the dashboard:** sign-out now succeeds only when the session is really gone, and the landing page's "Sign up" button was removed because accounts are invite-only. The dashboard review found the three problems listed above.
- **Dashboard (Part 3):** built from the Stitch sidebar, drawer, card, menu, delete and empty designs. Create, rename and delete save to the database, repeating the same create request makes only one project, and a change in another tab is never overwritten. Covers, lengths, progress, Download and Try again come with real videos in Part 5.
- **This status file.**
- **Sign-in fixes:** recovers from a database outage without a restart, answers in about 5 seconds when the database is down, Reelwise error page with a retry button, invite-only note, better phone and tablet layouts, clearer field borders, exact lockout time, and no embedding in other websites.
- **Sign-in screen:** built from the Stitch "Sign in" and "Sign in error" designs, desktop and mobile.
- **Accounts (Part 2):** approved emails only, sign-in and sign-out, a limit on failed attempts, private pages, owner-only data access, and `npm run users` to manage people.
- **Video pipeline (Part 1):** 30, 60 and 90 second videos, icons, cycle diagram, step-by-step number search, and changing one scene while keeping the same narrator.
- **Landing page:** built from the Stitch design, with phone styles.
- **Web app scaffold:** routes, configuration and project structure.
- **Docs:** product requirements, system, API, database and pipeline designs, and the build plan. The product was renamed Reelwise.

### December 28, 2026

- **First video pipeline:** topic to finished video from the command line. First video: "How Solar Panels Work" (27 seconds).
