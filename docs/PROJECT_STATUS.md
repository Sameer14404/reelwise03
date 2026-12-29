# Project status

What is done, what we are working on, and what comes next. Update this file whenever a piece of work is finished.
The order and details of each part are in [BUILD_PLAN.md](BUILD_PLAN.md).

**Last updated:** December 29, 2026

## Now

- **Waiting on Sameer:** test the Idea screen fixes and the dashboard (Part 3) and sign-in (Part 2), watch the three Part 1 videos, and choose Indian English voices (see [Open questions](#open-questions)).
- **Waiting for design approval:** the Storyboard (Part 4) is in Stitch: review, creating, changes and mobile. Next to design: Video (Part 5). Settings can wait until after Part 5.
- **Code:** everything up to the Idea screen is on `dev` and pushed. `main` is behind and has none of the sign-in, dashboard or Idea screen work.

## Parts

| Part | Status | What is left |
|---|---|---|
| Landing page | Done | Real testimonials, Privacy and Terms (Part 10) |
| 1. Prove the video quality | Built, needs approval | Sameer watches the three videos and approves them |
| 2. Accounts and sign-in | Built and reviewed, needs testing | Manual testing |
| 3. Dashboard and projects | In progress | Dashboard and Idea screen are built and reviewed; they need manual testing. Settings needs a design, then building |
| 4. Storyboard | Designed, needs approval | Approve the Stitch design, then build. Today it is a placeholder screen; Inngest is connected but has no jobs |
| 5. Generate, preview and download | Not started | Placeholder screen; needs a Cloudflare R2 account |
| 6. Changes by chat | Not started | Brainstorming was built early, with the Idea screen. One-scene changes work from the command line only |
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

## Open questions

- **Voices:** the Idea design shows Indian English narrators, but the two connected ElevenLabs voices are British, so the screen says "British English". To change them: choose two voices in ElevenLabs, put their IDs in `.env`, then update the labels in `src/contracts/draft.ts` and the samples in `public/audio/voices/`. Some library voices need a paid plan.
- The Idea screen has parts without a Stitch design: the "not saved", "changed in another tab" and "too long" messages, the open Notes box, Undo after using an idea, Brainstorm on phones and tablets, and the page for wrong links. Approve them, or update Stitch.
- Should invited people create their own account? "Create account" and "Invite needed" are designed in Stitch but not built. Today accounts are added with `npm run users`. "Invite needed" would also reveal whether an email is on the invite list.
- The dashboard has two Stitch versions. The newer one, with the sidebar, was built; the older top-bar screens can be removed from Stitch.
- The rename dialog had no design, so it follows the delete dialog. Approve it, or design one.
- Four things were built without a Stitch design: the error page, the invite-only note, the darker field borders and the sideways phone layout. Approve them, or update Stitch.

## Checks

Last run December 29, 2026: type checks, 29 unit tests, 32 database tests and the production build all passed. The Idea screen and dashboard were also checked in a real browser on desktop, tablet and phone sizes, including one real AI brainstorm. Run `tests/integration/outage.test.ts` by itself: it measures time and can fail when the computer is busy.

## Work log

Newest first. Add an entry when something is finished.

### December 29, 2026

- **Idea screen manual testing (first round):** fixed what Sameer found. Undo always returns to your own topic, however many ideas you try. When two tabs conflict, both versions are shown side by side and the one you do not keep can be brought back. A video is named after its topic until you name it yourself. Renaming works on phones and tablets. Closed notes say how much is in them. The "too long" message is next to its box. The AI limit says how many minutes are left. Wrong or deleted links show a page with a "Back to your videos" button.
- **Idea screen code review:** renaming a video before its first save no longer changes its topic. The topic of an example is now saved when the video is created.
- **Idea screen (Part 3):** built from the four Stitch designs. Topic, audience, notes, length and narrator with samples, all saved automatically. It keeps what was typed when offline or signed out, and asks which version to keep when another tab changed it. "Brainstorm with AI" suggests three ideas in about 3 seconds; ideas are not stored, so they are gone after a reload. "Create storyboard" opens the Part 4 placeholder.
- **Dashboard review fixes:** a second click on "Create video" no longer makes a second project, the phone menu no longer blocks the page when the screen gets wider, and dragging out of the rename box no longer closes it. The browser's Back button now shows current data.
- **Code review of sign-in and the dashboard:** sign-out now succeeds only when the session is really gone, and the landing page's "Sign up" button was removed because accounts are invite-only. The dashboard review found three problems, now fixed.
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
