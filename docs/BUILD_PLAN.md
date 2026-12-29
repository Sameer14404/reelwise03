# Build plan

The V1 features from [PRD.md](PRD.md), split into parts that are built, checked and merged one at a time.
Technical detail stays in the design docs; this file only sets the order and tracks progress.

**Rule:** a part starts only when the previous part's "Done when" is true. The exception is the Meta setup in Part 9, which starts early because approval can be slow.

## Where we are (December 29, 2026)

| Area | State |
|---|---|
| Landing page | Built, on `dev` |
| Video pipeline (command line) | Works: one Gemini + ElevenLabs video rendered and passed its checks (27 seconds). Part 1 is in progress |
| Scene types | Title, big stat, flow, cycle, number search, comparison, list, takeaway. Missing: labeled diagram, timeline. Big stat covers only part of "chart" |
| Dashboard, project and settings screens | Placeholders |
| Sign-in, database, storage, background jobs | Only connection code; no accounts configured |
| Instagram | Not started |

`PIPELINE_TECHNICAL_DESIGN.md` mentions three finished videos, scene revisions and 23 tests. This repo started Part 1 with one finished video, no revision command and 7 tests, so Part 1 covers that gap.

## Decisions (December 29, 2026)

These replace what the older design docs say.

| Topic | Decision |
|---|---|
| Name | **Reelwise**. The design docs still say NamasteVideo.ai |
| Length | The creator picks **30, 60 or 90 seconds**; the finished video may be 15% shorter or longer |
| Video look | Cream and teal, as in the system design |
| Access | Approved emails only, no billing (assumed; confirm before Part 2) |

## Parts

### Part 1: Prove the video quality
- Restore the offline test video.
- Make three videos, one per length: RAM versus storage (30), water cycle (60), binary search (90).
- Add icons, a cycle diagram and a step-by-step number search, so scenes are not only text.
- Try the male and female voices; fix timing, captions and visuals that do not hold up.
- Change one scene and re-render without paying for unchanged speech.

**Needs:** Gemini and ElevenLabs keys (already set).
**Done when:** you have watched all three and would publish them.
**PRD:** Phase 0, FR-04 to FR-07.

### Part 2: Accounts and sign-in
- MongoDB connection, indexes and owner-only data access.
- Email and password sign-in, sign-out, approved-email list, and a command to add a user.
- App layout in the landing page's style.

**Needs:** MongoDB Atlas account.
**Done when:** an approved user can sign in, others cannot, and tests show user A cannot see user B's data.
**PRD:** FR-01.

### Part 3: Dashboard and projects
- Project list with filters, create, rename, delete, empty state.
- Idea screen: topic, audience, notes, length (30/60/90), voice choice with samples.
- Autosave with Saving / Saved / Failed, and a warning when two tabs conflict.
- Settings: timezone and default voice.

**Done when:** a project survives a reload, and two tabs cannot silently overwrite each other.
**PRD:** FR-02 (input), FR-06 (voice choice), FR-14.

### Part 4: Storyboard
- Background jobs (Inngest) with reliable dispatch, so work continues after the tab closes.
- Gemini creates the storyboard; scene cards show narration, preview and estimated time.
- Edit narration in place, then approve. Approval locks that exact version.

**Needs:** Inngest (runs locally first).
**Done when:** topic to approved storyboard works in the browser, and later edits cannot change what was approved.
**PRD:** FR-02 (planning), FR-03, FR-09 (jobs).

### Part 5: Generate, preview and download (first usable product)
- Approve → voice → timing → render → checks, using the Part 1 pipeline.
- Private video storage (R2) and expiring media links.
- Progress stages, cancel, retry, video player, download.
- Rendering runs on this Mac at this point.

**Needs:** Cloudflare R2 account.
**Done when:** a signed-in user goes from idea to a downloaded MP4 without the command line, and a double click never creates two videos.
**PRD:** FR-07, FR-09, FR-10.

### Part 6: Changes by chat
- Brainstorm topics on the Idea screen.
- Ask for changes to the whole storyboard or one scene; keep or restore the previous version.
- After rendering: change visuals, captions, pronunciation or voice, rebuilding only what is affected.

**Done when:** "make scene three's labels larger" changes only scene three, and the old video stays available.
**PRD:** FR-02 (brainstorming), FR-07 (caption edits), FR-08.

### Part 7: Put it online
- Deploy to Vercel; test rendering in Vercel Sandbox and record speed and failures.
- If Sandbox is too slow or limited, swap only the renderer.

**Needs:** Vercel account; check Remotion and ElevenLabs licence terms.
**Done when:** a video finishes online with your laptop closed.
**PRD:** Phase 1 exit gate.

### Part 8: More visuals
- Add labeled diagram, chart and timeline scenes.
- Clear message when a topic cannot be shown well.

**Done when:** ten varied topics give relevant, readable visuals.
**PRD:** FR-05.

### Part 9: Instagram
1. Connect and disconnect an account, with tokens encrypted.
2. Post now, with an editable caption and protection against double posting.
3. Schedule, reschedule and cancel, with timezones.

**Needs:** Meta developer app and a professional Instagram test account. **Start this setup during Part 2.**
**Done when:** a test account can post and schedule, and a timeout never causes a duplicate post.
**PRD:** FR-11, FR-12, FR-13.

### Part 10: Final testing
- 20 topics from the PRD, separate team accounts, keyboard and mobile checks, failure tests.
- Fix the landing page: real testimonials, Privacy and Terms, working links.

**Done when:** the release checklist in PRD section 13 is complete.

## Progress

- [x] Landing page
- [ ] Part 1: Prove the video quality
- [ ] Part 2: Accounts and sign-in
- [ ] Part 3: Dashboard and projects
- [ ] Part 4: Storyboard
- [ ] Part 5: Generate, preview and download
- [ ] Part 6: Changes by chat
- [ ] Part 7: Put it online
- [ ] Part 8: More visuals
- [ ] Part 9: Instagram
- [ ] Part 10: Final testing
