import 'server-only';
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, closeSync } from 'node:fs';
import path from 'node:path';
import { logFile } from '../storage/files';

export const launchVideo = (ownerId: string, jobId: string) => launch('make-video.ts', ownerId, jobId);
export const launchPost = (ownerId: string, postId: string) => launch('publish.ts', ownerId, postId);

/**
 * Makes or posts the video in a process of its own: it keeps going when the page is closed or the web server restarts, and heavy work
 * does not slow the app down. Its progress is in the database. If it dies, the task counts as failed after a minute.
 */
function launch(file: string, ownerId: string, id: string): void {
  mkdirSync(path.dirname(logFile()), { recursive: true });
  const log = openSync(logFile(), 'a');
  const script = ['scripts', file].join('/');
  const child = spawn(process.execPath, ['--conditions=react-server', '--import', 'tsx', script, ownerId, id], {
    detached: true,
    stdio: ['ignore', log, log],
    env: { ...process.env, NODE_OPTIONS: '' },
  });
  child.on('error', (e) => console.error(`Could not start ${file}: ${e.name}`));
  child.unref();
  closeSync(log);
}
