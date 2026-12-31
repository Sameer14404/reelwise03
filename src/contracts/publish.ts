import { z } from 'zod';
import { appIdSchema } from './ids';

/** Shared by the server and the Publish screen. */

export type InstagramAccount = { id: string; username: string };
export type ConnectionView = {
  /** `off`: the app itself is not set up yet. `choose`: Meta shared several accounts and none is picked. `expired`: sign in again. */
  state: 'off' | 'none' | 'choose' | 'connected' | 'expired';
  account: InstagramAccount | null;
  /** Every account that was shared when signing in. */
  choices: InstagramAccount[];
};

export type PostState = 'scheduled' | 'sending' | 'preparing' | 'posting' | 'published' | 'failed' | 'unknown' | 'cancelled';
export type ProblemKind = 'signin' | 'stopped' | 'late' | 'limit' | 'account' | 'rejected' | 'temporary';
export type PostView = {
  id: string;
  revision: number;
  state: Exclude<PostState, 'cancelled'>;
  video: { id: string; seconds: number };
  caption: string;
  username: string;
  schedule: Schedule | null;
  publishedAt: string | null;
  permalink: string | null;
  problem: { kind: ProblemKind; title: string; message: string } | null;
};
export type PublishState = {
  /** When the server read it, to tell which of two is newer. */
  asOf: number;
  /** The project's latest video. */
  video: { id: string; seconds: number; approved: boolean } | null;
  caption: string;
  connection: ConnectionView;
  post: PostView | null;
  /** An older version of this video that is on Instagram already. */
  earlier: { permalink: string | null } | null;
};

/** What Instagram accepts. */
export const CAPTION = { characters: 2200, hashtags: 30, mentions: 20 } as const;
const matches = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;
export function captionProblem(text: string): string | null {
  const over = text.length - CAPTION.characters;
  if (over > 0) return `The caption is ${over.toLocaleString('en')} ${over === 1 ? 'character' : 'characters'} too long.`;
  if (matches(text, /#[\p{L}\p{N}_]+/gu) > CAPTION.hashtags) return `Instagram allows up to ${CAPTION.hashtags} hashtags.`;
  if (matches(text, /(?<![\p{L}\p{N}_.])@[\p{L}\p{N}_.]+/gu) > CAPTION.mentions) return `Instagram allows up to ${CAPTION.mentions} mentions.`;
  return null;
}

/** `at` is the exact moment. `local` and `timeZone` are what the person chose, so the time can be shown the same way everywhere. */
export type Schedule = { at: string; local: string; timeZone: string };
export const LEAD_MS = 5 * 60_000;
const YEAR_MS = 365 * 24 * 60 * 60_000;

const wall = (at: number, timeZone: string): string => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
};
/** 2027-01-02T18:30 in that zone */
export const localTime = (at: number, timeZone: string) => wall(at, timeZone);

export function isTimeZone(timeZone: string): boolean {
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone }));
  } catch {
    return false;
  }
}

/** The moments at which a clock there shows this time: none when clocks jump over it, two when they go back. */
export function momentsOf(local: string, timeZone: string): number[] {
  const asUtc = Date.parse(`${local}:00Z`);
  if (Number.isNaN(asUtc)) return [];
  const day = 24 * 60 * 60_000;
  const offsets = [asUtc - day, asUtc + day].map((at) => Date.parse(`${wall(at, timeZone)}:00Z`) - at);
  return [...new Set(offsets)].map((offset) => asUtc - offset).filter((at) => wall(at, timeZone) === local).sort((a, b) => a - b);
}

export function scheduleProblem({ at, local, timeZone }: Schedule, now: number): string | null {
  if (!isTimeZone(timeZone)) return 'Choose a time zone.';
  const moments = momentsOf(local, timeZone);
  if (!local || Number.isNaN(Date.parse(`${local}:00Z`))) return 'Choose a date and a time.';
  if (!moments.length) return 'This time does not exist on that day, because the clocks go forward. Choose another time.';
  if (!moments.includes(Date.parse(at))) return 'Choose the time again.';
  if (Date.parse(at) < now + LEAD_MS) return 'Choose a time at least 5 minutes from now.';
  if (Date.parse(at) > now + YEAR_MS) return 'Choose a time within the next year.';
  return null;
}

export const sameTime = (a: Schedule, b: Schedule) => Date.parse(a.at) === Date.parse(b.at) && a.local === b.local && a.timeZone === b.timeZone;

const INDIA = ['Asia/Kolkata', 'Asia/Calcutta'];
/** "India" or "New York" */
export const placeName = (timeZone: string) => (INDIA.includes(timeZone) ? 'India' : timeZone.split('/').at(-1)!.replaceAll('_', ' '));
/** "6:30 pm". Written by hand because browsers and servers use different spaces. */
export function timeLabel(local: string): string {
  const [hour, minute] = local.slice(11).split(':').map(Number) as [number, number];
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}
/** "Saturday, 2 January" */
export function dateLabel(local: string, withYear = false): string {
  const day = new Date(`${local.slice(0, 10)}T00:00:00Z`);
  const say = (options: Intl.DateTimeFormatOptions) => day.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
  return `${say({ weekday: 'long' })}, ${say({ day: 'numeric' })} ${say({ month: 'long' })}${withYear ? ` ${local.slice(0, 4)}` : ''}`;
}

const caption = z.string().max(CAPTION.characters * 4);
const schedule = z.object({ at: z.string().datetime(), local: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), timeZone: z.string().max(64) }).strict();
/** `accountId` is the account the person saw, so a switch in another tab cannot send the video somewhere else. No schedule means now. */
export const postBody = z.object({ videoId: appIdSchema, accountId: z.string().min(1).max(100), caption, schedule: schedule.nullable() }).strict();
export const changePostBody = z.object({ postId: appIdSchema, expectedRevision: z.number().int(), caption, schedule: schedule.nullable() }).strict();
export const cancelPostBody = z.object({ postId: appIdSchema, expectedRevision: z.number().int() }).strict();
export const resolvePostBody = z.object({ postId: appIdSchema, answer: z.enum(['check', 'posted', 'not_posted', 'dismiss']) }).strict();
export const captionBody = z.object({ caption }).strict();
export const connectBody = z.object({ projectId: appIdSchema.optional() }).strict();
export const chooseBody = z.object({ accountId: z.string().min(1).max(100) }).strict();
export type PostBody = z.infer<typeof postBody>;
export type ChangePostBody = z.infer<typeof changePostBody>;

/** What happened on the Meta page, sent back in the address. */
export const OUTCOMES = ['connected', 'choose', 'cancelled', 'expired', 'empty', 'taken', 'busy', 'failed'] as const;
export type Outcome = (typeof OUTCOMES)[number];
