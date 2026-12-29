import type { Caption } from '../../contracts/timeline';
import type { Word } from './align';

export const CAPTION_MAX_WORDS = 5;
export const CAPTION_MAX_CHARS = 30;

/** Group timed words into short phrases, breaking after punctuation where possible. */
export function groupCaptions(words: Word[], fps: number, sceneFrames: number): Caption[] {
  const groups: Word[][] = [];
  let current: Word[] = [];
  for (const word of words) {
    const length = [...current, word].map((w) => w.text).join(' ').length;
    if (current.length && (current.length >= CAPTION_MAX_WORDS || length > CAPTION_MAX_CHARS)) {
      groups.push(current);
      current = [];
    }
    current.push(word);
    if (/[.!?,;:]$/.test(word.text) && current.length >= 2) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length) groups.push(current);

  // A lone last word flashes by too fast to read, so it joins the phrase before it.
  const tail = groups.at(-1);
  const before = groups.at(-2);
  if (tail?.length === 1 && before && [...before, ...tail].map((w) => w.text).join(' ').length <= CAPTION_MAX_CHARS + 8) {
    groups.splice(-2, 2, [...before, ...tail]);
  }

  const captions: Caption[] = groups.map((g) => ({
    text: g.map((w) => w.text).join(' '),
    startFrame: Math.floor(g[0]!.start * fps),
    endFrame: Math.ceil(g[g.length - 1]!.end * fps) + 6,
  }));

  // No overlaps, never past the scene end, always at least one frame long.
  for (let i = 0; i < captions.length; i++) {
    const c = captions[i]!;
    const next = captions[i + 1];
    if (next) c.endFrame = Math.min(c.endFrame, next.startFrame);
    c.endFrame = Math.min(c.endFrame, sceneFrames);
    if (c.endFrame <= c.startFrame) c.endFrame = Math.min(c.startFrame + 1, sceneFrames);
  }
  return captions;
}
