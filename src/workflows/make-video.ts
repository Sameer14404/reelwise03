import 'server-only';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readConfig } from '../config/env';
import { newId } from '../contracts/ids';
import type { VoicePreset } from '../contracts/draft';
import type { SceneSpeech, Timeline } from '../contracts/timeline';
import { database } from '../db/client';
import type { OwnerContext } from '../domain/context';
import { endTask, FAILED } from '../domain/tasks';
import { ALIVE_MS, finishVideo, videoJobs, type VideoJob } from '../domain/videos';
import { exec, probeMedia } from '../pipeline/media/ffprobe';
import { hashOf } from '../pipeline/run-store';
import { compileTimeline } from '../pipeline/timing/compile';
import { ElevenLabsSpeech, MacSaySpeech, type SpeechProvider } from '../providers/speech';
import { renderInChild } from '../render/in-child';
import { makeDir, removeDir, speechDir, workDir } from '../storage/files';
import { CloudinaryError } from '../storage/cloudinary';
import { discardVideo, removeProjectMedia, storeVideo } from '../storage/media';

const BEAT_MS = 2_000;
class Stopped extends Error {}

export type Tools = {
  speech: (voice: VoicePreset) => SpeechProvider;
  render: (timeline: Timeline, publicDir: string, outputFile: string, options: { onPercent: (percent: number) => void; signal: AbortSignal }) => Promise<void>;
};

function speechFor(voice: VoicePreset): SpeechProvider {
  // The free Mac voice, for tests. Its timing is only estimated.
  if (process.env.SPEECH_PROVIDER === 'say') return new MacSaySpeech(process.env.SAY_VOICE?.trim() || undefined);
  const { ELEVENLABS_API_KEY, ELEVENLABS_MODEL } = readConfig('speech');
  const name = voice === 'female' ? 'ELEVENLABS_VOICE_ID_FEMALE' : 'ELEVENLABS_VOICE_ID_MALE';
  const id = process.env[name]?.trim();
  if (!id) throw new Error(`Missing speech configuration: ${name}`);
  return new ElevenLabsSpeech(ELEVENLABS_API_KEY, id, ELEVENLABS_MODEL);
}
const realTools: Tools = {
  speech: speechFor,
  render: renderInChild,
};

/** Voice, timing, rendering and checks for one task. Whatever happens, the task ends and leaves no half-made files. */
export async function makeVideo(owner: OwnerContext, jobId: string, tools = realTools): Promise<void> {
  const job = await videoJobs(owner).findOne({ _id: jobId, type: 'video', state: 'running' });
  if (!job) return;
  const { projectId, input } = job;
  const work = workDir(projectId, jobId);
  const abort = new AbortController();
  const now: Pick<VideoJob, 'stage' | 'scene' | 'percent'> = { stage: 'prepare', scene: null, percent: null };

  /** Reports progress and that this process is alive. Finds out here that the task was cancelled or the project deleted. */
  const beat = async () => {
    const { matchedCount } = await videoJobs(owner).updateOne({ _id: jobId, state: 'running' }, { $set: { ...now, expiresAt: new Date(Date.now() + ALIVE_MS) } });
    if (!matchedCount) abort.abort();
  };
  const enter = async (next: Partial<typeof now>) => {
    Object.assign(now, { scene: null, percent: null }, next);
    await beat();
    if (abort.signal.aborted) throw new Stopped();
  };
  // A moment without the database must not stop the work; a minute of it does.
  const beating = setInterval(() => void beat().catch(() => {}), BEAT_MS);
  /** Set while a video is stored that no project shows yet. */
  let stored: string | null = null;

  try {
    await enter({ stage: 'prepare' });
    // Whatever an earlier task left behind when it was killed. Only one runs per project.
    await removeDir(path.dirname(work));
    const publicDir = path.join(work, 'public');
    await makeDir(path.join(publicDir, 'audio'));
    const provider = tools.speech(input.voicePreset);

    const speech = new Map<string, SceneSpeech>();
    const { scenes } = input.plan;
    for (const [i, scene] of scenes.entries()) {
      await enter({ stage: 'narration', scene: { now: i + 1, of: scenes.length } });
      speech.set(scene.id, await speak(provider, projectId, scene.id, scene.narration, publicDir));
    }

    await enter({ stage: 'timing' });
    const timeline = compileTimeline(input.plan, speech, { planHash: hashOf(input.plan) });

    await enter({ stage: 'render', percent: 0 });
    await waitForTurn(owner, job, abort.signal);
    const output = path.join(work, 'video.mp4');
    await tools.render(timeline, publicDir, output, { onPercent: (percent) => void (now.percent = percent), signal: abort.signal });

    await enter({ stage: 'check' });
    const media = await probeMedia(output);
    const expected = timeline.totalFrames / timeline.fps;
    const good =
      media.width === 1080 && media.height === 1920 && media.videoCodec === 'h264' && media.audioCodec === 'aac' &&
      media.fps !== null && Math.abs(media.fps - 30) < 0.01 && Math.abs(media.durationSeconds - expected) < 0.5;
    if (!good) throw new Error('The finished file did not pass the checks');
    // Late in the first scene, when everything in it has appeared.
    const poster = path.join(work, 'poster.jpg');
    const at = Math.max(0, timeline.scenes[0]!.durationFrames / timeline.fps - 0.5);
    await exec('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(at), '-i', output, '-frames:v', '1', '-vf', 'scale=540:-2:in_color_matrix=bt709:out_color_matrix=bt601', '-q:v', '3', poster]);

    // Storing can take a while, so it happens while the task still reports progress and can be cancelled.
    const videoId = newId('vid');
    stored = videoId;
    await storeVideo(projectId, videoId, { mp4: output, jpg: poster }, abort.signal);

    // From here on it can no longer be cancelled.
    const { matchedCount } = await videoJobs(owner).updateOne({ _id: jobId, state: 'running' }, { $set: { state: 'saving', expiresAt: new Date(Date.now() + ALIVE_MS) } });
    clearInterval(beating);
    if (!matchedCount) throw new Stopped();
    stored = null;
    const sceneStarts = timeline.scenes.map((s) => s.startFrame / timeline.fps);
    await finishVideo(owner, job, { videoId, seconds: media.durationSeconds, bytes: media.bytes, sceneStarts });
  } catch (e) {
    clearInterval(beating);
    if (!(e instanceof Stopped) && !abort.signal.aborted) {
      console.error(`${new Date().toISOString()} ${jobId} failed at ${now.stage}: ${describe(e)}`);
      await endTask(owner, job, 'failed', explain(e));
    }
  } finally {
    clearInterval(beating);
    await removeDir(work);
    if (stored) await discardVideo(projectId, stored).catch(logProblem);
    // The project was deleted while this was running, and its files with it. Remove what was written since.
    const gone = !(await database().collection<{ _id: string }>('projects').findOne({ _id: projectId, ownerId: owner.ownerId }));
    if (gone) await removeProjectMedia(projectId).catch(logProblem);
  }
}

/** Records a scene, or takes the recording made earlier for the same words, voice and settings. */
async function speak(provider: SpeechProvider, projectId: string, sceneId: string, text: string, publicDir: string): Promise<SceneSpeech> {
  const kept = speechDir(projectId, provider.fingerprint(text));
  const place = (speech: SceneSpeech): SceneSpeech => ({ ...speech, sceneId, audioSrc: `audio/${sceneId}${path.extname(speech.audioSrc)}` });
  try {
    const speech = place(JSON.parse(await readFile(path.join(kept, 'speech.json'), 'utf8')) as SceneSpeech);
    await copyFile(path.join(kept, `voice${path.extname(speech.audioSrc)}`), path.join(publicDir, speech.audioSrc));
    return speech;
  } catch {
    const speech = await provider.speak({ sceneId, text, publicDir });
    await makeDir(kept);
    await copyFile(path.join(publicDir, speech.audioSrc), path.join(kept, `voice${path.extname(speech.audioSrc)}`));
    // Written last: its presence means the recording is complete.
    await writeFile(path.join(kept, 'speech.json'), JSON.stringify(speech));
    return speech;
  }
}

/** Rendering uses most of the computer, so videos are rendered one after the other, in the order in which they got here. */
async function waitForTurn(owner: OwnerContext, job: VideoJob, signal: AbortSignal) {
  // The database's clock, so that processes agree on who was first.
  await videoJobs(owner).updateOne({ _id: job._id }, { $currentDate: { queuedAt: true } });
  const jobs = database().collection<VideoJob>('jobs');
  const queuedAt = (await jobs.findOne({ _id: job._id }))?.queuedAt;
  if (!queuedAt) throw new Stopped();
  const ahead = { type: 'video' as const, state: 'running' as const, stage: 'render' as const, $or: [{ queuedAt: { $lt: queuedAt } }, { queuedAt, _id: { $lt: job._id } }] };
  while (await jobs.findOne({ ...ahead, expiresAt: { $gt: new Date() } })) {
    await sleep(BEAT_MS);
    if (signal.aborted) throw new Stopped();
  }
}

const logProblem = (e: unknown) => console.error(`${new Date().toISOString()} could not remove files: ${describe(e)}`);

/** For the log. Leaves out what a provider answered, which can repeat the script. */
const describe = (e: unknown) => (e instanceof Error ? `${e.name} ${e.message.split(/[:\n]/)[0]!.replace(/ for scene .*/, '')}` : 'unknown error');

function explain(e: unknown): string {
  const text = e instanceof Error ? e.message : '';
  if (/^ElevenLabs returned (401|402|403)/.test(text) || /quota/i.test(text)) return 'The voice service did not accept the request. Check the ElevenLabs key, plan and remaining credits, then try again.';
  if (/^ElevenLabs/.test(text)) return 'The voice could not be recorded right now. Please try again in a few minutes. Finished recordings are kept.';
  if (/^Missing (or invalid )?speech configuration/.test(text)) return 'The voice service is not set up yet. Add the ElevenLabs settings to .env, then try again.';
  if (e instanceof CloudinaryError) return 'The finished video could not be stored. Check the Cloudinary settings and storage space, then try again. The voice recordings are kept.';
  return FAILED.video;
}
