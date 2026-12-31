import { fork } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import type { Timeline } from '../contracts/timeline';

/**
 * Renders in a process of its own. The worker runs with React's server build, which the database code needs and Remotion
 * cannot use.
 */
export async function renderInChild(
  timeline: Timeline, publicDir: string, outputFile: string, { onPercent, signal }: { onPercent: (percent: number) => void; signal: AbortSignal },
): Promise<void> {
  const timelineFile = `${publicDir}-timeline.json`;
  await writeFile(timelineFile, JSON.stringify(timeline));
  signal.throwIfAborted();
  const child = fork('scripts/render-video.ts', [timelineFile, publicDir, outputFile], { execArgv: ['--import', 'tsx'] });
  // The child stops its browser and itself when the line is cut.
  const stop = () => child.connected && child.disconnect();
  signal.addEventListener('abort', stop, { once: true });
  child.on('message', (percent) => onPercent(Number(percent)));
  const code = await new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
  signal.removeEventListener('abort', stop);
  signal.throwIfAborted();
  if (code !== 0) throw new Error('Rendering stopped');
}
