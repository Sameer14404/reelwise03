import 'server-only';
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, closeSync } from 'node:fs';
import path from 'node:path';
import { logFile } from '../storage/files';

/**
 * Makes the video in a process of its own: it keeps going when the page is closed or the web server restarts, and heavy work
 * does not slow the app down. Its progress is in the database. If it dies, the task counts as failed after a minute.
 */
export function launchVideo(ownerId: string, jobId: string): void {
  mkdirSync(path.dirname(logFile()), { recursive: true });
  const log = openSync(logFile(), 'a');
  const script = ['scripts', 'make-video.ts'].join('/');
  const child = spawn(process.execPath, ['--conditions=react-server', '--import', 'tsx', script, ownerId, jobId], {
    detached: true,
    stdio: ['ignore', log, log],
    env: { ...process.env, NODE_OPTIONS: '' },
  });
  child.on('error', (e) => console.error(`Could not start making the video: ${e.name}`));
  child.unref();
  closeSync(log);
}
