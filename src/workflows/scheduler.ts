import 'server-only';
import { ensureIndexes } from '../db/indexes';
import { settlePosts } from '../domain/posts';

const EVERY_MS = 20_000;
const started = globalThis as typeof globalThis & { __scheduler?: NodeJS.Timeout };

/**
 * Looks for scheduled posts whose time has come, for as long as the web server runs. That is enough on one computer that is on.
 * Hosting (Part 7) needs a clock of its own instead.
 */
export function startScheduler(): void {
  clearTimeout(started.__scheduler);
  let ready = false;
  let quiet = false;
  const tick = async () => {
    try {
      // Also what stops a video from being posted twice, so nothing is sent before it is there.
      if (!ready) await ensureIndexes();
      ready = true;
      await settlePosts();
      quiet = false;
    } catch (e) {
      if (!quiet) console.error(`The scheduler could not run: ${e instanceof Error ? e.name : 'unknown error'}`);
      quiet = true;
    }
    started.__scheduler = setTimeout(tick, EVERY_MS);
  };
  started.__scheduler = setTimeout(tick, 1000);
}
