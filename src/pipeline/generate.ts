import { existsSync } from 'node:fs';
import type { Plan } from '../contracts/plan';
import type { SceneSpeech } from '../contracts/timeline';
import { probeMedia } from './media/ffprobe';
import type { SpeechProvider } from '../providers/speech';
import { renderTimeline } from '../render/render';
import { compileTimeline } from './timing/compile';
import { hashOf, Run } from './run-store';

export const MIN_SECONDS = 60;
export const MAX_SECONDS = 90;

export function durationRange(targetSeconds?: number): [number, number] {
  if (!targetSeconds) return [MIN_SECONDS, MAX_SECONDS];
  return [Math.round(targetSeconds * 0.8), Math.round(targetSeconds * 1.2)];
}

/** Speech is cached per scene: unchanged narration + same voice = no new API call. */
async function speechFor(run: Run, plan: Plan, provider: SpeechProvider): Promise<Map<string, SceneSpeech>> {
  const result = new Map<string, SceneSpeech>();
  for (const scene of plan.scenes) {
    const cacheFile = `alignment/${scene.id}.json`;
    const fingerprint = provider.fingerprint(scene.narration);
    if (existsSync(run.file(cacheFile))) {
      const cached = await run.readJson<SceneSpeech>(cacheFile);
      if (cached.fingerprint === fingerprint && existsSync(run.file('public', cached.audioSrc))) {
        process.stdout.write(`  voice "${scene.id}": reused cached audio\n`);
        result.set(scene.id, cached);
        continue;
      }
    }
    process.stdout.write(`  voice "${scene.id}": generating with ${provider.name}...\n`);
    const speech = await provider.speak({ sceneId: scene.id, text: scene.narration, publicDir: run.publicDir });
    await run.writeJson(cacheFile, speech);
    result.set(scene.id, speech);
  }
  return result;
}

export type QaReport = {
  passed: boolean;
  checks: Record<string, boolean>;
  warnings: string[];
  media: Awaited<ReturnType<typeof probeMedia>>;
  estimatedTiming: boolean;
};

export async function generate(run: Run, provider: SpeechProvider): Promise<QaReport> {
  const plan = await run.readJson<Plan>('plan.json');
  const planHash = hashOf(plan);
  const [minS, maxS] = durationRange((await run.manifest()).targetSeconds);
  const approval = existsSync(run.file('approval.json')) ? await run.readJson<{ planHash: string }>('approval.json') : null;
  if (!approval) throw new Error('This plan is not approved yet. Review plan.json, then run the approve command.');
  if (approval.planHash !== planHash) {
    throw new Error('plan.json changed after approval. Review it again and re-run approve.');
  }

  await run.updateManifest((m) => {
    m.state = 'running';
  });
  try {
    process.stdout.write('1/4 Creating narration\n');
    const speech = await speechFor(run, plan, provider);
    await run.markStage('speech', 'done');

    process.stdout.write('2/4 Timing visuals and captions\n');
    const timeline = compileTimeline(plan, speech, { planHash });
    await run.writeJson('timeline.json', timeline);
    await run.markStage('compile', 'done', `${(timeline.totalFrames / timeline.fps).toFixed(1)}s`);

    process.stdout.write('3/4 Rendering video\n');
    await renderTimeline(timeline, run.publicDir, run.file('output.mp4'));
    await run.markStage('render', 'done');

    process.stdout.write('4/4 Checking output\n');
    const media = await probeMedia(run.file('output.mp4'));
    const warnings: string[] = [];
    const checks = {
      dimensions: media.width === 1080 && media.height === 1920,
      frameRate: media.fps !== null && Math.abs(media.fps - 30) < 0.01,
      videoCodec: media.videoCodec === 'h264',
      audio: media.audioCodec === 'aac',
      duration: media.durationSeconds >= minS && media.durationSeconds <= maxS,
    };
    if (!checks.duration) {
      warnings.push(`Duration ${media.durationSeconds.toFixed(1)}s is outside ${minS}-${maxS}s; adjust the narration length.`);
    }
    if (timeline.provenance.estimatedTiming) {
      warnings.push('Timings are estimated (offline voice). Judge layout here, not sync quality.');
    }
    const qa: QaReport = {
      passed: Object.values(checks).every(Boolean),
      checks,
      warnings,
      media,
      estimatedTiming: timeline.provenance.estimatedTiming,
    };
    await run.writeJson('qa.json', qa);
    await run.markStage('validate', qa.passed ? 'done' : 'failed', warnings.join(' '));
    await run.updateManifest((m) => {
      m.state = 'ready-for-review';
    });
    return qa;
  } catch (err) {
    await run.updateManifest((m) => {
      m.state = 'failed';
    });
    throw err;
  }
}
