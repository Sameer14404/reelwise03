import 'dotenv/config';
import dns from 'node:dns';
import { readFile } from 'node:fs/promises';
import { parsePlan, type Plan } from '../src/contracts/plan';
import { generate } from '../src/pipeline/generate';
import { hashOf, newRunId, Run, type Manifest } from '../src/pipeline/run-store';
import { isTargetSeconds, type TargetSeconds } from '../src/contracts/length';
import { GeminiPlanner, wordCount } from '../src/providers/planner';
import { chooseSpeech, ElevenLabsSpeech, MacSaySpeech, type SpeechChoice, type SpeechProvider } from '../src/providers/speech';

// Node 18 resolves "localhost" to IPv6 first; Remotion's local asset server listens on IPv4.
dns.setDefaultResultOrder('ipv4first');

const HELP = `
Reelwise video pipeline

  npm run pipeline -- fixture
      Offline test: example plan + free macOS voice -> MP4. No API keys.

  npm run pipeline -- plan --topic "How binary search works" [--seconds 30|60|90] [--audience "..."] [--notes file.md]
      Gemini writes a plan into a new run. Review runs/<id>/plan.json.

  npm run pipeline -- approve --run <id>
      Approve the current plan.json (records its hash).

  npm run pipeline -- generate --run <id> [--speech elevenlabs|say] [--voice male|female]
      Voice -> timing -> render -> checks. Default: the voice this run or its source used,
      else elevenlabs (male) if a key is set, else say.

  npm run pipeline -- revise --run <id> --scene <scene-id> --request "Make the labels shorter"
      Changes one scene in a new run. The old video stays, and unchanged scenes keep their audio.

  npm run pipeline -- status --run <id>
`;

function args(argv: string[]) {
  const [command, ...rest] = argv;
  const flags: Record<string, string> = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a.startsWith('--')) {
      flags[a.slice(2)] = rest[i + 1] && !rest[i + 1]!.startsWith('--') ? rest[++i]! : 'true';
    }
  }
  return { command, flags };
}

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`${name} is not set. Copy .env.example to .env and fill it in.`);
  return v;
}

/** --voice male|female picks ELEVENLABS_VOICE_ID_MALE / _FEMALE (default male). */
function voiceId(voice: string | undefined): string {
  const v = (voice ?? 'male').toLowerCase();
  if (v !== 'male' && v !== 'female') throw new Error(`unknown --voice "${voice}" (use male or female)`);
  return need(v === 'male' ? 'ELEVENLABS_VOICE_ID_MALE' : 'ELEVENLABS_VOICE_ID_FEMALE');
}

function speechProvider({ provider: pick, voice }: SpeechChoice): SpeechProvider {
  if (pick === 'say') return new MacSaySpeech(process.env.SAY_VOICE?.trim() || undefined);
  if (pick === 'elevenlabs') {
    return new ElevenLabsSpeech(
      need('ELEVENLABS_API_KEY'),
      voiceId(voice),
      process.env.ELEVENLABS_MODEL?.trim() || 'eleven_multilingual_v2',
    );
  }
  throw new Error(`unknown --speech "${pick}" (use elevenlabs or say)`);
}

const planner = () => new GeminiPlanner(need('GEMINI_API_KEY'), process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash');

async function createRun(plan: Plan, source: Manifest['source'], topic?: string, targetSeconds?: TargetSeconds, parentRunId?: string): Promise<Run> {
  const run = new Run(newRunId());
  await run.init();
  const now = new Date().toISOString();
  await run.writeJson('plan.json', plan);
  await run.writeJson('manifest.json', {
    runId: run.id,
    createdAt: now,
    updatedAt: now,
    state: 'awaiting-approval',
    source,
    topic,
    targetSeconds,
    parentRunId,
    planHash: hashOf(plan),
    stages: {},
  } satisfies Manifest);
  return run;
}

async function approve(run: Run) {
  const plan = await run.readJson<Plan>('plan.json');
  const result = parsePlan(plan);
  if (!result.ok) throw new Error(`plan.json is invalid:\n- ${result.issues.join('\n- ')}`);
  const planHash = hashOf(result.plan);
  await run.writeJson('approval.json', { planHash, approvedAt: new Date().toISOString() });
  await run.updateManifest((m) => {
    m.state = 'approved';
    m.planHash = planHash;
  });
  console.log(`Approved plan ${planHash.slice(0, 12)} for run ${run.id}`);
}

function summarize(plan: Plan) {
  const words = wordCount(plan);
  console.log(`\n"${plan.title}" - ${plan.scenes.length} scenes, ${words} words (~${Math.round(words / 2.6)}s spoken)`);
  plan.scenes.forEach((s, i) => console.log(`  ${i + 1}. [${s.visual.component}] ${s.kicker}: ${s.narration.slice(0, 70)}...`));
}

/** Remembers the voice in the run, so a revision keeps the narrator and reuses the audio. */
async function generateWith(run: Run, flags: { speech?: string; voice?: string }) {
  const speech = chooseSpeech(flags, (await run.manifest()).speech, Boolean(process.env.ELEVENLABS_API_KEY));
  const provider = speechProvider(speech);
  await run.updateManifest((m) => {
    m.speech = speech;
  });
  return generate(run, provider);
}

function report(run: Run, qa: Awaited<ReturnType<typeof generate>>) {
  console.log(`\nDone: ${run.file('output.mp4')}`);
  console.log(`Duration ${qa.media.durationSeconds.toFixed(1)}s, ${(qa.media.bytes / 1e6).toFixed(1)} MB`);
  for (const [k, v] of Object.entries(qa.checks)) console.log(`  ${v ? 'PASS' : 'FAIL'} ${k}`);
  for (const w of qa.warnings) console.log(`  NOTE ${w}`);
}

async function main() {
  const { command, flags } = args(process.argv.slice(2));
  switch (command) {
    case 'fixture': {
      const raw = JSON.parse(await readFile('tests/fixtures/water-cycle.plan.json', 'utf8'));
      const parsed = parsePlan(raw);
      if (!parsed.ok) throw new Error(`fixture plan invalid:\n- ${parsed.issues.join('\n- ')}`);
      const run = await createRun(parsed.plan, 'fixture', parsed.plan.title);
      console.log(`Run ${run.id} (fixture, auto-approved)`);
      summarize(parsed.plan);
      await approve(run);
      report(run, await generateWith(run, { speech: flags.speech ?? 'say', voice: flags.voice }));
      return;
    }
    case 'plan': {
      if (!flags.topic) throw new Error('--topic is required');
      const notes = flags.notes ? await readFile(flags.notes, 'utf8') : undefined;
      console.log('Planning with Gemini...');
      const seconds = Number(flags.seconds ?? 60);
      if (!isTargetSeconds(seconds)) throw new Error('--seconds must be 30, 60 or 90');
      const plan = await planner().plan({ topic: flags.topic, audience: flags.audience, notes, voicePreset: 'default', targetSeconds: seconds });
      const run = await createRun(plan, 'gemini', flags.topic, seconds);
      summarize(plan);
      console.log(`\nReview ${run.file('plan.json')}, edit it if you like, then:\n  npm run pipeline -- approve --run ${run.id}`);
      return;
    }
    case 'revise': {
      if (!flags.scene || !flags.request) throw new Error('--scene and --request are required');
      const source = new Run(need2(flags.run));
      const before = await source.readJson<Plan>('plan.json');
      const { topic, targetSeconds, speech } = await source.manifest();
      console.log(`Changing scene "${flags.scene}" with Gemini...`);
      const plan = await planner().reviseScene(before, flags.scene, flags.request, targetSeconds ?? 60);
      const run = await createRun(plan, 'gemini', topic, targetSeconds, source.id);
      await run.copySpeechFrom(source);
      await run.updateManifest((m) => {
        m.speech = speech;
      });
      const was = before.scenes.find((s) => s.id === flags.scene)!;
      const now = plan.scenes.find((s) => s.id === flags.scene)!;
      console.log(`Voice for this scene: ${was.narration === now.narration ? 'unchanged, will be reused' : 'changed, will be made again'}`);
      console.log(JSON.stringify(now, null, 2));
      console.log(`\nReview ${run.file('plan.json')}, then:\n  npm run pipeline -- approve --run ${run.id}`);
      return;
    }
    case 'approve': {
      await approve(new Run(need2(flags.run)));
      return;
    }
    case 'generate': {
      const run = new Run(need2(flags.run));
      report(run, await generateWith(run, flags));
      return;
    }
    case 'status': {
      console.log(JSON.stringify(await new Run(need2(flags.run)).manifest(), null, 2));
      return;
    }
    default:
      console.log(HELP);
  }
}

function need2(run: string | undefined): string {
  if (!run) throw new Error('--run <id> is required (see the runs/ folder)');
  return run;
}

main().catch((err: unknown) => {
  console.error(`\nError: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
