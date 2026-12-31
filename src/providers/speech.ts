import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Alignment, SceneSpeech } from '../contracts/timeline';
import { exec, probeDuration } from '../pipeline/media/ffprobe';
import { estimateAlignment } from '../pipeline/timing/align';

export type SpeechRequest = { sceneId: string; text: string; publicDir: string };

export interface SpeechProvider {
  readonly name: string;
  /** Identifies voice + settings, so cached audio is reused only when nothing changed. */
  fingerprint(text: string): string;
  speak(req: SpeechRequest): Promise<SceneSpeech>;
}

export type SpeechChoice = { provider: string; voice?: string };

/** Flags win, then what the run used before, then ElevenLabs if there is a key. */
export function chooseSpeech(flags: { speech?: string; voice?: string }, saved: SpeechChoice | undefined, hasKey: boolean): SpeechChoice {
  // Asking for a voice means ElevenLabs: the offline one has no male or female choice.
  const provider = flags.speech ?? (flags.voice ? undefined : saved?.provider) ?? (hasKey ? 'elevenlabs' : 'say');
  return provider === 'elevenlabs' ? { provider, voice: (flags.voice ?? saved?.voice ?? 'male').toLowerCase() } : { provider };
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Real voice + measured character timings from ElevenLabs. */
export class ElevenLabsSpeech implements SpeechProvider {
  readonly name = 'elevenlabs';
  constructor(
    private readonly apiKey: string,
    private readonly voiceId: string,
    private readonly model: string,
  ) {}

  fingerprint(text: string) {
    return sha(JSON.stringify([this.name, this.voiceId, this.model, text]));
  }

  async speak({ sceneId, text, publicDir }: SpeechRequest): Promise<SceneSpeech> {
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(this.voiceId)}/with-timestamps?output_format=mp3_44100_128`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': this.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: this.model }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300);
      throw new Error(`ElevenLabs returned ${res.status} for scene "${sceneId}": ${body}`);
    }
    const data = (await res.json()) as {
      audio_base64: string;
      alignment?: {
        characters: string[];
        character_start_times_seconds: number[];
        character_end_times_seconds: number[];
      };
    };
    if (!data.alignment) throw new Error(`ElevenLabs returned no alignment for scene "${sceneId}"`);

    const audioSrc = `audio/${sceneId}.mp3`;
    const file = path.join(publicDir, audioSrc);
    await writeFile(file, Buffer.from(data.audio_base64, 'base64'));
    const alignment: Alignment = {
      characters: data.alignment.characters,
      startSeconds: data.alignment.character_start_times_seconds,
      endSeconds: data.alignment.character_end_times_seconds,
    };
    return {
      sceneId,
      audioSrc,
      durationSeconds: await probeDuration(file),
      text,
      alignment,
      provider: `${this.name}:${this.model}`,
      estimated: false,
      fingerprint: this.fingerprint(text),
    };
  }
}

/**
 * Free offline voice using macOS `say`. Timings are ESTIMATED from the audio
 * length, so use it for testing layout and plumbing, not for judging sync quality.
 */
export class MacSaySpeech implements SpeechProvider {
  readonly name = 'macos-say';
  constructor(private readonly voice: string | undefined, private readonly rate = 165) {}

  fingerprint(text: string) {
    return sha(JSON.stringify([this.name, this.voice ?? 'default', this.rate, text]));
  }

  async speak({ sceneId, text, publicDir }: SpeechRequest): Promise<SceneSpeech> {
    const audioSrc = `audio/${sceneId}.wav`;
    const wav = path.join(publicDir, audioSrc);
    const aiff = `${wav}.aiff`;
    const textFile = `${wav}.txt`;
    await writeFile(textFile, text);
    const voiceArgs = this.voice ? ['-v', this.voice] : [];
    try {
      await exec('say', [...voiceArgs, '-r', String(this.rate), '-o', aiff, '-f', textFile]);
    } catch {
      await exec('say', ['-r', String(this.rate), '-o', aiff, '-f', textFile]); // voice missing: system default
    }
    await exec('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-ar', '44100', '-ac', '1', wav]);
    await exec('rm', ['-f', aiff, textFile]);
    const durationSeconds = await probeDuration(wav);
    return {
      sceneId,
      audioSrc,
      durationSeconds,
      text,
      alignment: estimateAlignment(text, durationSeconds),
      provider: this.name,
      estimated: true,
      fingerprint: this.fingerprint(text),
    };
  }
}
