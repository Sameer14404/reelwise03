import { readFile } from 'node:fs/promises';
import type { Timeline } from '../src/contracts/timeline';
import { renderTimeline } from '../src/render/render';

/** Started by src/render/in-child.ts, not by hand. */
const [timelineFile, publicDir, outputFile] = process.argv.slice(2);
if (!timelineFile || !publicDir || !outputFile || !process.send) throw new Error('usage: started by the video worker');
const abort = new AbortController();
// Cancelled, or the worker is gone.
process.on('disconnect', () => {
  abort.abort();
  setTimeout(() => process.exit(1), 5_000).unref();
});
const timeline = JSON.parse(await readFile(timelineFile, 'utf8')) as Timeline;
await renderTimeline(timeline, publicDir, outputFile, { signal: abort.signal, onPercent: (percent) => process.connected && process.send!(percent) });
process.exit(0);
