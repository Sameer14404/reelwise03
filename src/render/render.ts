import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import type { Timeline } from '../contracts/timeline';

/** Bundles the Remotion project with this run's audio as public files, then renders H.264 + AAC. */
export async function renderTimeline(timeline: Timeline, publicDir: string, outputFile: string): Promise<void> {
  const entryPoint = path.resolve(process.cwd(), 'src/video/index.ts');
  process.stdout.write('  bundling video project...\n');
  const serveUrl = await bundle({ entryPoint, publicDir });
  const inputProps = { timeline };
  const composition = await selectComposition({ serveUrl, id: 'Explainer', inputProps });
  let lastShown = -10;
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    audioCodec: 'aac',
    outputLocation: outputFile,
    inputProps,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastShown + 10) {
        lastShown = pct;
        process.stdout.write(`  rendering ${pct}%\n`);
      }
    },
  });
}
