import 'server-only';
import { mkdir, open, rm, type FileHandle } from 'node:fs/promises';
import path from 'node:path';

/**
 * Finished videos and voice recordings, in a private folder on this computer. Nothing here can be opened from the web
 * without going through a route that checks the owner. Cloudflare R2 replaces this when the app goes online (Part 7).
 */
const root = () => path.resolve(process.env.REELWISE_DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), 'data'));

function safe(id: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('unsafe file name');
  return id;
}

export const projectDir = (projectId: string) => path.join(root(), 'projects', safe(projectId));
export const videoPath = (projectId: string, videoId: string, ext: 'mp4' | 'jpg') => path.join(projectDir(projectId), 'videos', `${safe(videoId)}.${ext}`);
/** Recordings are kept by what was said and by whom, so the same words are never paid for twice. */
export const speechDir = (projectId: string, fingerprint: string) => path.join(projectDir(projectId), 'speech', safe(fingerprint));
export const workDir = (projectId: string, jobId: string) => path.join(projectDir(projectId), 'work', safe(jobId));
export const logFile = () => path.join(root(), 'worker.log');

export const makeDir = (dir: string) => mkdir(dir, { recursive: true });
export const removeDir = (dir: string) => rm(dir, { recursive: true, force: true });

const CHUNK = 256 * 1024;
/**
 * Bytes `start` to `end` of a file, both included. Node's own Readable.toWeb crashes the server when a player stops
 * listening halfway, which players do on every jump.
 */
export function readPart(path: string, start: number, end: number): ReadableStream<Uint8Array> {
  // Opened at the first read, so an answer that nobody reads leaves nothing open.
  let file: FileHandle | undefined;
  let at = start;
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          file ??= await open(path);
          const { bytesRead, buffer } = await file.read(new Uint8Array(Math.min(CHUNK, end + 1 - at)), 0, null, at);
          at += bytesRead;
          if (bytesRead) controller.enqueue(buffer.subarray(0, bytesRead));
          if (!bytesRead || at > end) {
            await file.close();
            controller.close();
          }
        } catch (e) {
          await file?.close().catch(() => {});
          controller.error(e);
        }
      },
      cancel: () => file?.close(),
    },
    { highWaterMark: 0 },
  );
}
