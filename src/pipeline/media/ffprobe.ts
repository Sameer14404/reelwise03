import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const exec = promisify(execFile);

export async function probeDuration(file: string): Promise<number> {
  const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', file]);
  const d = Number(JSON.parse(stdout).format?.duration);
  if (!Number.isFinite(d) || d <= 0) throw new Error(`could not read a duration from ${file}`);
  return d;
}

export type MediaReport = {
  durationSeconds: number;
  width: number | null;
  height: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  bytes: number;
};

export async function probeMedia(file: string): Promise<MediaReport> {
  const { stdout } = await exec('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate',
    '-of', 'json',
    file,
  ]);
  const j = JSON.parse(stdout);
  const streams: Array<Record<string, unknown>> = j.streams ?? [];
  const video = streams.find((s) => s.codec_type === 'video');
  const audio = streams.find((s) => s.codec_type === 'audio');
  const rate = typeof video?.r_frame_rate === 'string' ? video.r_frame_rate.split('/').map(Number) : null;
  return {
    durationSeconds: Number(j.format?.duration ?? 0),
    width: (video?.width as number) ?? null,
    height: (video?.height as number) ?? null,
    fps: rate && rate[1] ? rate[0]! / rate[1] : null,
    videoCodec: (video?.codec_name as string) ?? null,
    audioCodec: (audio?.codec_name as string) ?? null,
    bytes: Number(j.format?.size ?? 0),
  };
}
