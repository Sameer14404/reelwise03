import type { Alignment } from '../../contracts/timeline';

export class AlignmentError extends Error {}

export type Word = { text: string; start: number; end: number; charStart: number; charEnd: number };

/** Rejects alignment we can't trust instead of guessing timings. */
export function validateAlignment(text: string, a: Alignment, durationSeconds: number): void {
  const n = a.characters.length;
  if (a.startSeconds.length !== n || a.endSeconds.length !== n) {
    throw new AlignmentError('alignment arrays have different lengths');
  }
  if (a.characters.join('') !== text) {
    throw new AlignmentError('alignment characters do not match the narration text');
  }
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const s = a.startSeconds[i]!;
    const e = a.endSeconds[i]!;
    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e < s) {
      throw new AlignmentError(`invalid timing at character ${i}`);
    }
    if (s + 1e-6 < prev) throw new AlignmentError(`timings go backwards at character ${i}`);
    if (e > durationSeconds + 0.25) throw new AlignmentError(`timing at character ${i} is past the audio end`);
    prev = s;
  }
}

export function wordsFromAlignment(text: string, a: Alignment): Word[] {
  const words: Word[] = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i]!)) i++;
    if (i >= text.length) break;
    const charStart = i;
    while (i < text.length && !/\s/.test(text[i]!)) i++;
    const charEnd = i;
    words.push({
      text: text.slice(charStart, charEnd),
      start: a.startSeconds[charStart]!,
      end: a.endSeconds[charEnd - 1]!,
      charStart,
      charEnd,
    });
  }
  return words;
}

/**
 * Offline fixture only: spread the measured audio duration across characters,
 * giving punctuation extra weight for pauses. Marked `estimated` everywhere.
 */
export function estimateAlignment(text: string, durationSeconds: number): Alignment {
  const weight = (c: string) => (/[.!?]/.test(c) ? 6 : /[,;:]/.test(c) ? 3 : /\s/.test(c) ? 1.2 : 1);
  const weights = [...text].map(weight);
  const total = weights.reduce((x, y) => x + y, 0);
  const lead = Math.min(0.15, durationSeconds * 0.02);
  const span = Math.max(0, durationSeconds - lead - 0.1);
  const characters: string[] = [];
  const startSeconds: number[] = [];
  const endSeconds: number[] = [];
  let t = lead;
  [...text].forEach((c, i) => {
    const d = (weights[i]! / total) * span;
    characters.push(c);
    startSeconds.push(t);
    endSeconds.push(t + d);
    t += d;
  });
  return { characters, startSeconds, endSeconds };
}
