import 'server-only';
import { mkdtemp, rename, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { configStatus } from '../config/env';
import { byteRange } from '../http/range';
import * as cloudinary from './cloudinary';
import { makeDir, projectDir, readPart, removeDir, videoPath } from './files';

/**
 * Where finished videos and their pictures are: in Cloudinary when it is set up, otherwise in the private folder on this
 * computer. Videos made before Cloudinary was set up stay in the folder and keep working.
 */
type Ext = 'mp4' | 'jpg';
const TYPE = { mp4: 'video', jpg: 'image' } as const;
const inCloud = () => configStatus().media;

const folder = (projectId: string) => {
  // Also refuses an id that could reach outside its own folder.
  projectDir(projectId);
  return `reelwise/projects/${projectId}/`;
};
const publicId = (projectId: string, videoId: string) => {
  videoPath(projectId, videoId, 'mp4');
  return `${folder(projectId)}videos/${videoId}`;
};

/** Moves the finished files to where they are kept. */
export async function storeVideo(projectId: string, videoId: string, files: Record<Ext, string>, signal?: AbortSignal): Promise<void> {
  if (inCloud()) {
    const id = publicId(projectId, videoId);
    // Waits for both, so that nothing is still on its way when a failed video is cleaned up.
    const results = await Promise.allSettled((['mp4', 'jpg'] as const).map((ext) => cloudinary.upload(TYPE[ext], id, files[ext], signal)));
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    return;
  }
  await makeDir(path.dirname(videoPath(projectId, videoId, 'mp4')));
  for (const ext of ['mp4', 'jpg'] as const) await rename(files[ext], videoPath(projectId, videoId, ext));
}

/** Removes one video that nothing points to. */
export async function discardVideo(projectId: string, videoId: string): Promise<void> {
  await Promise.all((['mp4', 'jpg'] as const).map((ext) => removeDir(videoPath(projectId, videoId, ext))));
  if (inCloud()) await cloudinary.removeAll(publicId(projectId, videoId));
}

export async function removeProjectMedia(projectId: string): Promise<void> {
  await removeDir(projectDir(projectId));
  if (inCloud()) await cloudinary.removeAll(folder(projectId));
}

export type Part = { body: ReadableStream<Uint8Array> | null; status: 200 | 206; length: string | null; range: string | null };

/** The file, or the part of it that a player asked for. */
export async function openMedia(projectId: string, videoId: string, ext: Ext, wanted: string | null, signal?: AbortSignal): Promise<Part | 'missing' | 'invalid'> {
  const file = videoPath(projectId, videoId, ext);
  const size = await stat(file).then((s) => s.size, () => null);
  if (size !== null) {
    const range = byteRange(wanted, size);
    if (range === 'invalid') return 'invalid';
    const { start, end } = range ?? { start: 0, end: size - 1 };
    return { body: readPart(file, start, end), status: range ? 206 : 200, length: String(end - start + 1), range: range && `bytes ${start}-${end}/${size}` };
  }
  if (!inCloud()) return 'missing';
  try {
    const { body, status, headers } = await cloudinary.open(TYPE[ext], `${publicId(projectId, videoId)}.${ext}`, wanted, signal);
    return { body, status: status === 206 ? 206 : 200, length: headers.get('content-length'), range: status === 206 ? headers.get('content-range') : null };
  } catch (e) {
    if (e instanceof cloudinary.CloudinaryError && e.status === 404) return 'missing';
    if (e instanceof cloudinary.CloudinaryError && e.status === 416) return 'invalid';
    throw e;
  }
}

/** Gives `use` the video as a file on this computer, for as long as it needs it. */
export async function withVideoFile<T>(projectId: string, videoId: string, use: (file: string) => Promise<T>): Promise<T> {
  const kept = videoPath(projectId, videoId, 'mp4');
  if (!inCloud() || (await stat(kept).catch(() => null))) return use(kept);
  const dir = await mkdtemp(path.join(tmpdir(), 'reelwise-'));
  try {
    const file = path.join(dir, 'video.mp4');
    await writeFile(file, await cloudinary.download('video', `${publicId(projectId, videoId)}.mp4`));
    return await use(file);
  } finally {
    await removeDir(dir);
  }
}
