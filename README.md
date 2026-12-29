# NamasteVideo.ai

Turns an idea into a 60–90 second vertical explainer video: **Idea → Storyboard → Video → Publish**.

**Status:** scaffold. The command-line video pipeline exists. The web screens are placeholders, and sign-in, database records, hosted rendering and Instagram are not built yet.

## Setup

Needs Node 22 and ffmpeg (plus macOS for the free offline voice).

```bash
nvm use
npm install
cp .env.example .env    # skip if you already have a .env
npm run dev             # http://localhost:3000
```

`/api/health` shows which integrations are configured.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `npm run build` | Web app |
| `npm run pipeline` | Video pipeline CLI (lists its commands) |
| `npm run studio` | Remotion preview |
| `npm run worker:dev` | Media gateway worker |
| `npm test` / `npm run typecheck` | Checks |

## Layout

```text
app/              Next.js routes, layouts and API handlers
components/       Dashboard UI
src/contracts/    Shared schemas: plan, timeline, API envelopes, IDs
src/domain/       Business rules: ownership, approvals, jobs, publishing
src/db/           MongoDB client, collections, indexes, migrations
src/auth/         Better Auth setup
src/providers/    Gemini and ElevenLabs adapters
src/workflows/    Inngest functions
src/pipeline/     Timing, captions, media checks, local runs
src/video/        Remotion components
src/render/       Render adapters
src/storage/      R2 client and object keys
src/config/       Environment validation
workers/media/    Cloudflare Worker media gateway
scripts/          Command-line tools
tests/            unit/ and integration/
docs/             Product and technical design
```

The layout follows [SYSTEM_DESIGN.md §16.1](docs/SYSTEM_DESIGN.md); build order is in §17.

Files that import `server-only` need `tsx --conditions=react-server` when run from a script.
