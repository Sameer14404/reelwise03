# Reelwise pipeline (Phase 1)

Turns a topic into a 60–90 second vertical (1080×1920) motion-graphics explainer with voiceover and synced captions. It runs from the terminal; there's no dashboard yet.

```
topic ──► Gemini plan ──► you review + approve ──► voice + timestamps ──► timeline compiler ──► Remotion render ──► QA checks
```

- The AI only writes a **plan**: scenes, narration and which of 6 components to use (title, bigStat, flow, comparison, list, takeaway). It never writes code or timing.
- **Timing comes from the real audio.** Scene length is the measured voice length, and each element appears when the narration says its cue phrase.
- **Voice audio is cached per scene.** Re-running reuses it, so a failed render never pays for speech twice.
- Generation refuses to run if `plan.json` changed after you approved it.

## Setup

Needs Node 18+, ffmpeg, and macOS for the offline voice.

```bash
npm install
cp .env.example .env   # add keys when you need them
```

## Commands

```bash
npm run pipeline -- fixture                                   # offline test video, no keys
npm run pipeline -- plan --topic "How binary search works"    # needs GEMINI_API_KEY
npm run pipeline -- approve --run <id>
npm run pipeline -- generate --run <id> --speech elevenlabs   # needs ELEVENLABS_API_KEY + VOICE_ID
npm run pipeline -- status --run <id>
npm run studio                                                # Remotion preview UI
npm test
```

Each run lives in `runs/<id>/`: `plan.json`, `approval.json`, `public/audio/*`, `alignment/*.json`, `timeline.json`, `output.mp4`, `qa.json`, `manifest.json`.

The fixture uses the macOS `say` voice with **estimated** timings. Use it to judge layout. Judge sync quality only with ElevenLabs, which returns measured timestamps.
