import { z } from 'zod';
import { TARGET_SECONDS, type TargetSeconds } from './length';

/** What the user fills in on the Idea screen. Shared by the server and the browser. */

/** The accent must be the real one of the voice behind the preset (ELEVENLABS_VOICE_ID_*), and match its sample file. */
export const VOICES = [
  { preset: 'female', label: 'British English — Female', sample: '/audio/voices/female.mp3' },
  { preset: 'male', label: 'British English — Male', sample: '/audio/voices/male.mp3' },
] as const;
export type VoicePreset = (typeof VOICES)[number]['preset'];

export const LIMITS = { topic: 2_000, audience: 200, notes: 20_000 } as const;
const NAMES = { topic: 'topic', audience: '“Who is it for?” text', notes: 'notes' } as const;

export type DraftContent = {
  topic: string;
  audience: string;
  notes: string;
  targetSeconds: TargetSeconds;
  voicePreset: VoicePreset;
};
/** Revision 0 means nothing has been saved yet. */
export type DraftView = DraftContent & { revision: number };
/** A save can also name the video, so its reply says what it is called now. */
export type SavedDraft = DraftView & { title: string };

export const targetSecondsSchema = z.union([z.literal(TARGET_SECONDS[0]), z.literal(TARGET_SECONDS[1]), z.literal(TARGET_SECONDS[2])]);

/** Text is kept exactly as typed: this runs while the user is still writing. */
export const draftChanges = z
  .object({
    topic: z.string().max(LIMITS.topic),
    audience: z.string().max(LIMITS.audience),
    notes: z.string().max(LIMITS.notes),
    targetSeconds: targetSecondsSchema,
    voicePreset: z.enum(['female', 'male']),
  })
  .partial()
  .strict();

export const DEFAULT_TITLE = 'Untitled video';

/** What a video is called until someone names it: the start of its topic. */
export function titleFromTopic(topic: string): string {
  const words = topic.trim().split(/\s+/).join(' ');
  if (!words) return DEFAULT_TITLE;
  const title = words[0]!.toUpperCase() + words.slice(1);
  if (title.length <= 60) return title;
  // Cut between words, unless the first word alone is too long.
  const cut = title.slice(0, 60).replace(/\s+\S*$/, '');
  // Never leaves half of an emoji behind.
  return `${cut.replace(/[\uD800-\uDBFF]$/, '').replace(/[\s,;:.–—-]+$/, '')}…`;
}

export const blankDraft = (): DraftView => ({
  topic: '',
  audience: '',
  notes: '',
  targetSeconds: 60,
  voicePreset: 'female',
  revision: 0,
});

export type TextField = keyof typeof LIMITS;

/** Too much text is pointed out, never cut off. */
export function shorten(field: TextField, text: string): string | null {
  const over = text.length - LIMITS[field];
  return over > 0 ? `Shorten the ${NAMES[field]} by ${over.toLocaleString('en')} character${over === 1 ? '' : 's'} to save.` : null;
}

export const tooLong = (content: Pick<DraftContent, TextField>): string | null =>
  shorten('topic', content.topic) ?? shorten('audience', content.audience) ?? shorten('notes', content.notes);

const text = (max: number) => z.string().trim().min(1).max(max);
export const ideaSchema = z.object({ title: text(100), summary: text(200), topic: text(500) });
export type Idea = z.infer<typeof ideaSchema>;

/** Earlier turns are sent along, so "make them simpler" makes sense and ideas are not repeated. */
export const brainstormBody = z
  .object({
    prompt: text(LIMITS.topic),
    audience: z.string().max(LIMITS.audience),
    targetSeconds: targetSecondsSchema,
    history: z.array(z.object({ prompt: text(LIMITS.topic), titles: z.array(text(100)).max(5) }).strict()).max(5),
  })
  .strict();
export type BrainstormRequest = z.infer<typeof brainstormBody>;
