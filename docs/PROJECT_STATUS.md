# Project status

What is done, what we are working on, and what comes next. Update this file whenever a piece of work is finished.
The order and details of each part are in [BUILD_PLAN.md](BUILD_PLAN.md).

**Last updated:** December 31, 2026

## Now

- **Waiting on Sameer:** test the Storyboard (Part 4), the dashboard (Part 3) and sign-in (Part 2), watch the three Part 1 videos, and choose Indian English voices (see [Open questions](#open-questions)).
- **Waiting on Sameer for Publish (Part 9):** the setup steps under [Connect Instagram](#connect-instagram), then manual testing with a real account.
- **Next to design:** Settings.
- **Code:** everything up to the Publish step, and the Cloudinary video storage, is committed and pushed to `dev`. `main` is behind and has none of the sign-in, dashboard, Idea screen, Storyboard, Video or Publish work.

## Parts

| Part | Status | What is left |
|---|---|---|
| Landing page | Done | Real testimonials, Privacy and Terms (Part 10) |
| 1. Prove the video quality | Built, needs approval | Sameer watches the three videos and approves them |
| 2. Accounts and sign-in | Built and reviewed, needs testing | Manual testing |
| 3. Dashboard and projects | In progress | The Idea screen passed Sameer's testing. The dashboard needs manual testing. Settings needs a design, then building |
| 4. Storyboard | Built and reviewed, needs testing | Manual testing. Writing runs in the web server, not in Inngest yet (see Open questions) |
| 5. Generate, preview and download | Done | Tested by Sameer and reviewed. New videos are stored in Cloudinary; older ones are still on this Mac and keep working |
| 6. Changes by chat | Mostly built early | Brainstorming, storyboard changes and changes to a finished video work. Caption styles, voice change and going back to an earlier version are left |
| 7. Put it online | In progress | Video storage in Cloudinary is built and needs manual testing. Next: a Vercel account, rendering somewhere else than this Mac (Vercel Sandbox first), Inngest for jobs and schedules, voice recordings in Cloudinary, and moving the older videos there |
| 8. More visuals | Not started | Labeled diagram, chart and timeline scenes |
| 9. Instagram | Built, needs setup and testing | Only tested against a stand-in for Meta so far. Sameer does the steps under Connect Instagram, then tests with a real account, then code review. Schedule only works while Reelwise runs on this Mac, until Part 7 |
| 10. Final testing | Not started | |

Each feature follows four steps: **design in Stitch → develop → manual testing → code review**.

## Connect Instagram

Next: Sameer connects with a real login, choosing Continue with Instagram. Never paste the secret into a chat.

1. **Done.** Put the App Secret in `.env` as `META_APP_SECRET` (Meta app dashboard → App settings → Basic).
2. **Done.** Redirect URL `https://localhost:3443/api/instagram/callback` is saved in the Meta app, under Facebook Login for Business → Settings → Valid OAuth Redirect URIs. The form on the Unified login page refuses localhost.
3. **Done.** The same address is in `.env` as `INSTAGRAM_REDIRECT_URL`.
4. **Done.** `buildwithsameer14` accepted the tester invitation, so it can log in while the Meta app is unpublished. Any other Instagram account needs its own invitation (Meta app → App roles → Roles), accepted on Instagram's website while signed in as that account.
5. Run `npm run instagram:https` next to the app while connecting. The browser warns once about the address, because this Mac made the certificate itself; choose to continue. It is not needed for posting.

If Meta refuses the localhost address during a real login (not tried yet), a public https address is needed (for example with ngrok). Only people with a role in the Meta app can connect until App Review and Business Verification are done.

## Part 1 videos to review

All three use the real Gemini plan and ElevenLabs voice, and passed the automatic checks. They are only on Sameer's Mac; `runs/` is not in Git.

| Topic | Chosen length | Actual | File |
|---|---|---|---|
| RAM versus storage | 30 s | 30 s | `runs/20261229-133606-120e/output.mp4` |
| Water cycle | 60 s | 64 s | `runs/20261229-133324-3fea/output.mp4` |
| Binary search | 90 s | 85 s | `runs/20261229-133337-5573/output.mp4` |

## Open questions

- **Mark videos as made with AI?** Instagram lets an app set an "AI" label on a reel, and the narrator is an AI voice. Reelwise does not set it yet. Recommended: always set it, or show a switch.
- **Schedule needs a computer that is on.** Reelwise must be running on this Mac at the chosen time. Up to 15 minutes late it still posts; after that it asks what to do. Part 7 solves this.
- Publish has parts without a Stitch design: "Was your video posted?", the account window (choose, change, disconnect), other problems than signing in, changing a scheduled post, "Your post went out before you saved", "Nothing to publish yet", scheduling on phones, and the Instagram card on Settings. Approve them, or update Stitch. The design says "Creator account" under the name; Meta does not tell which kind it is, so it says "Instagram".
- **The Mac must stay awake while a video is made.** If it sleeps or shuts down, the screen says it failed and offers "Try again". Finished recordings are kept, so they are not paid for twice.
- **Older versions of a video are kept but cannot be opened yet.** Should there be a list of versions? It needs a design.
- The Video screen has parts without a Stitch design: "No video yet", the message that the storyboard changed, choosing a scene in the changes panel, the render progress bar, and changes on phones. Approve them, or update Stitch.
- Three Video designs are in Stitch but were not used when it was built: "Video failed", "Video review (Mobile)" and "Video approved (Mobile)". Compare the built screens with them.
- **Voices:** the Idea design shows Indian English narrators, but the two connected ElevenLabs voices are British, so the screen says "British English". To change them: choose two voices in ElevenLabs, put their IDs in `.env`, then update the labels in `src/contracts/draft.ts` and the samples in `public/audio/voices/`. Some library voices need a paid plan.
- **Storyboard background work:** the AI writes in the web server after the page has its answer, so closing the tab is fine. If the server itself restarts in that minute, the screen says it failed and offers "Try again". The build plan asks for Inngest, which would continue by itself. Videos do not need it for now: they are made in a process of their own, which survives a restart of the web server. Decide about Inngest in Part 7.
- The Storyboard has parts without a Stitch design: the animated preview, the fact check, "No storyboard yet" and "That did not work", the "you changed your idea" and "changed in another tab" messages, the short or long narration messages, the approved state, and changes on phones. Approve them, or update Stitch. (Sameer approved the full script window.)
- The Idea screen has parts without a Stitch design: the "not saved", "changed in another tab" and "too long" messages, the open Notes box, Undo after using an idea, Brainstorm on phones and tablets, and the page for wrong links. Approve them, or update Stitch.
- Should invited people create their own account? "Create account" and "Invite needed" are designed in Stitch but not built. Today accounts are added with `npm run users`. "Invite needed" would also reveal whether an email is on the invite list.
- The dashboard has two Stitch versions. The newer one, with the sidebar, was built; the older top-bar screens can be removed from Stitch.
- The rename dialog had no design, so it follows the delete dialog. Approve it, or design one.
- Four things were built without a Stitch design: the error page, the invite-only note, the darker field borders and the sideways phone layout. Approve them, or update Stitch.

## Checks

Last run December 31, 2026: type checks, 70 unit tests, 93 database tests and the production build all passed. The whole Publish flow was checked in a real browser on desktop, tablet and phone sizes against a stand-in for Meta; nothing was sent to the real Instagram. The whole Video flow was checked in a real browser with the free Mac voice, and one 67-second video was made with the real ElevenLabs voice in 36 seconds. The Storyboard, Idea screen and dashboard were also checked in a real browser, with real AI storyboards and changes. The Storyboard was looked at on desktop, tablet and phone sizes. Run `tests/integration/outage.test.ts` by itself: it measures time and can fail when the computer is busy.

## Work log

Newest first. Add an entry when something is finished.

### December 31, 2026

- **Cloudinary video storage (Part 7), replaces R2 for now:** finished videos and their pictures are uploaded as private files. The player, download and Instagram posting read them through Reelwise, which checks the owner. Deleting a project deletes them there too. Without the `CLOUDINARY_` settings everything stays in the data folder, and the tests always use a folder. Checked with a real upload, playback of a part, refused unsigned links, and deletion; not yet with a video made in the app. The free plan takes videos up to 100 MB. Voice recordings are still only on this Mac.
- **Publish code review:** fixed the remaining findings. A posted video no longer stays on "Posting" when the database fails for a moment. A scheduled video shows "Needs attention" while the Instagram login has ended, and "Scheduled" again after signing in. An AI caption that arrives after "Keep as it was" no longer opens the editor. After signing in with other accounts, Reelwise asks which one to use. The Publish step opens from the Video page when an older version is posted or scheduled. Date, time and time zone fit in narrower windows.
- **Publish manual testing (first round, against a stand-in for Meta):** fixed eight findings. A published video says when a newer version waits, and its card opens that version. When a scheduled post goes out while it is being edited, the unsaved caption is shown and can be copied. A caption can be corrected until the last moment; the 5-minute rule is only for a new time. "Was your video posted?" asks to connect again when the login has ended. A caption typed just before a reload is no longer replaced by the older one. "Post now" stays in view on laptops. Settings can disconnect a login that has ended. Messages name the video and count one character correctly. A post set for the second 1:30, when clocks go back, keeps its time when it is edited.
- **Publish built (Part 9), not tested with the real Instagram yet:** connect, choose or change the account, disconnect, a caption that saves itself, "Write with AI", post now, schedule, change or cancel a schedule, and what became of a post. The dashboard shows Posting, Scheduled, Published and Needs attention, and the sidebar shows the account. Posting runs in a process of its own, so closing the page is fine. A double click makes one post. When Instagram does not confirm a post, Reelwise checks, then asks, and never sends it again by itself. The Instagram login is stored encrypted.
- **Publish design (Part 9):** ten screens in Stitch: connect, publish, schedule, posting, posted, scheduled, problem, and connect, publish and posted on phones.
- **Instagram setup:** the Meta app, its business portfolio and a login configuration exist. The app asks only for `instagram_basic` and `instagram_content_publish`. We use Instagram API with Unified Login, the only Instagram sign-in Meta offers to new apps besides Facebook Login; it can upload the video directly, so no public web address is needed for that. `META_APP_ID` and `META_LOGIN_CONFIG_ID` are in `.env`. Still open: the App Secret, the tester invitation, and the redirect URL, which is added when Connect is built. A public launch also needs Business Verification and App Review.
- **Video screen finished (Part 5):** manual testing and code review are done. Two last fixes: making a video no longer leaves temporary files on the Mac, and a long waiting request takes at most two lines on the Video screen.
- **Video code review:** fixed six problems. The browser's Back button no longer makes an approved video look unapproved. A video whose process died is noticed on the dashboard and the Storyboard too, not only on the Video page. The storyboard and the video now say when one has to wait for the other. Videos are always rendered one after the other. An emoji in a long name no longer breaks the download. (Moving a scene was the sixth; it is also in the manual testing below.)
- **Video screen manual testing (first round):** fixed nine findings. Asking to move a scene now offers a new version. A new version combines the requests from the chat with approved storyboard edits; if both changed the same scene, nothing is made and the message names the scene. Storyboard edits made while a version is rendering are combined too. Approving the earlier video, or "Not now", clears a failed new version and "Needs attention". The player's buttons are in view on laptops and phones; the bottom bar only sticks on high windows. Chat answers stay in order. Waiting requests and "Try again" are shown on the page itself. A video deleted in another tab says so.

### December 30, 2026

- **Video screen (Part 5):** built from the four Stitch designs. "Approve and make video" records the voice of each scene with ElevenLabs, matches the pictures and captions to it, renders the video and checks the file. It takes well under a minute on Sameer's Mac, shows its progress, can be cancelled, and goes on when the page is closed. A double click makes one video, and a file that fails the checks is never offered. The player jumps to scenes, and the video can be downloaded. "Ask for changes" plans a change with AI, and "Make new version" makes it while the old video stays. The same words are never recorded twice. Approving opens the Publish step. The dashboard shows covers, lengths, "Needs attention" and Download. Only the owner can open the files, which are in the `data/` folder of the project and not in Git.
- **Larger text:** a scene can have larger text, where it fits. Ask for it in the changes panel.

### December 29, 2026

- **Storyboard code review:** fixed five problems. Asking the AI to move scenes now really moves them. The browser's Back button no longer makes an approved storyboard look unapproved. A database failure at the wrong moment can no longer block writing it again. Approve stops when saving brought in text from another tab that you have not seen. Undo no longer claims to undo a change that another tab already approved.
- **Storyboard preview and fact check:** clicking a scene's picture plays it large, with captions and estimated timing but no voice yet. "Check facts" lets the AI look for mistakes in every scene; it can search the web, but decides itself whether to. Each doubtful statement is marked with the reason and a better version, and "Correct with AI" fixes it with Keep and Undo. It can miss mistakes, so it never blocks approval, and the screen says so.
- **Storyboard (Part 4):** built from the four Stitch designs. "Create storyboard" writes the script and scenes with AI in about 20 seconds, and it can be cancelled. Each scene shows a real preview drawn by the video code, its narration and an estimated time. Narration saves automatically, and edits in two tabs are combined scene by scene. "Ask for changes" works on one scene or the whole storyboard, with Keep and Undo. Approving stores a locked copy that later edits cannot change. If the idea changes afterwards, the screen says so and offers to write it again; nothing is replaced without asking. "Approve and make video" opens the Part 5 placeholder.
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
