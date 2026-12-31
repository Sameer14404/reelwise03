import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { makeCancelSignal, renderMedia, selectComposition } from '@remotion/renderer';
import type { Timeline } from '../contracts/timeline';

type Options = { onPercent?: (percent: number) => void; signal?: AbortSignal };

/**
 * Bundles the Remotion project with this run's audio as public files, then renders H.264 + AAC.
 * Remotion leaves some of its temporary files behind, so it gets a folder of its own for them, next to the run's other files.
 */
export async function renderTimeline(timeline: Timeline, publicDir: string, outputFile: string, options: Options = {}): Promise<void> {
  const before = process.env.TMPDIR;
  const temporary = path.resolve(`${publicDir}-tmp`);
  await mkdir(temporary, { recursive: true });
  process.env.TMPDIR = temporary;
  try {
    await render(timeline, publicDir, outputFile, options);
  } finally {
    if (before === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = before;
    await rm(temporary, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function render(timeline: Timeline, publicDir: string, outputFile: string, { onPercent, signal }: Options): Promise<void> {
  const entryPoint = path.resolve(process.cwd(), 'src/video/index.ts');
  if (!onPercent) process.stdout.write('  bundling video project...\n');
  // Its own folder, removed with the rest of the run: otherwise every video leaves a copy in the system's temporary files.
  const outDir = `${publicDir}-bundle`;
  const serveUrl = await bundle({ entryPoint, publicDir, outDir });
  signal?.throwIfAborted();
  const inputProps = { timeline };
  const composition = await selectComposition({ serveUrl, id: 'Explainer', inputProps });
  const { cancelSignal, cancel } = makeCancelSignal();
  signal?.throwIfAborted();
  signal?.addEventListener('abort', cancel, { once: true });
  let lastShown = -10;
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    audioCodec: 'aac',
    // Without this the file does not say which colours it uses, and players show them slightly wrong.
    colorSpace: 'bt709',
    outputLocation: outputFile,
    inputProps,
    cancelSignal,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (onPercent) return onPercent(pct);
      if (pct >= lastShown + 10) {
        lastShown = pct;
        process.stdout.write(`  rendering ${pct}%\n`);
      }
    },
  });
}
