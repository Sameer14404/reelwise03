import 'server-only';
import { createHmac } from 'node:crypto';
import { readConfig } from '../config/env';
import { newId } from '../contracts/ids';
import { database } from '../db/client';
import { DomainError } from '../domain/errors';

const WINDOW_MS = 15 * 60 * 1000;
/** The email-wide limit only stops guessing spread over many addresses; it is high so that few can trigger it. */
const LIMITS = { 'sign-in:email-ip': 5, 'sign-in:ip': 30, 'sign-in:email': 100, 'brainstorm:owner': 30, 'storyboard:owner': 10, 'change:owner': 30, 'facts:owner': 20, 'video:owner': 10, 'caption:owner': 20, 'post:owner': 20, 'connect:owner': 20 } as const;
type Action = keyof typeof LIMITS;
const REASONS: Partial<Record<Action, string>> = {
  'brainstorm:owner': 'You have asked for a lot of ideas.',
  'storyboard:owner': 'You have made a lot of storyboards.',
  'change:owner': 'You have asked for a lot of changes.',
  'facts:owner': 'You have checked a lot of facts.',
  'video:owner': 'You have made a lot of videos.',
  'caption:owner': 'You have asked for a lot of captions.',
  'post:owner': 'You have posted or scheduled a lot.',
  'connect:owner': 'You have tried to connect many times.',
};

type Bucket = {
  _id: string; schemaVersion: 1; subjectHash: string; action: Action; windowStart: Date; count: number;
  expiresAt: Date; createdAt: Date; updatedAt: Date;
};
const buckets = () => database().collection<Bucket>('rateLimitBuckets');

/** Emails and IP addresses are stored only as keyed hashes. */
const key = (action: Action, subject: string, now: number) => ({
  subjectHash: createHmac('sha256', readConfig('auth').BETTER_AUTH_SECRET).update(`${action}\n${subject}`).digest('hex'),
  action,
  windowStart: new Date(Math.floor(now / WINDOW_MS) * WINDOW_MS),
});

/** Counts the attempt before the password is checked, so parallel guesses cannot slip past the limit. */
export async function takeAttempt(action: Action, subject: string, now = Date.now()) {
  const id = key(action, subject, now);
  const at = new Date(now);
  const windowEnd = id.windowStart.getTime() + WINDOW_MS;
  const change = {
    $inc: { count: 1 },
    $set: { updatedAt: at },
    $setOnInsert: { _id: newId('rlb'), schemaVersion: 1 as const, createdAt: at, expiresAt: new Date(windowEnd + WINDOW_MS) },
  };
  const run = () => buckets().findOneAndUpdate(id, change, { upsert: true, returnDocument: 'after' });
  // Two first attempts at once can both try to insert; the loser simply tries again.
  const bucket = await run().catch((e: { code?: number }) => (e.code === 11000 ? run() : Promise.reject(e)));
  if (bucket!.count > LIMITS[action]) {
    const retryAfterSeconds = Math.ceil((windowEnd - now) / 1000);
    const minutes = Math.ceil(retryAfterSeconds / 60);
    const reason = REASONS[action] ?? 'Too many attempts.';
    throw new DomainError('RATE_LIMITED', 429, `${reason} Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`, true, {
      retryAfterSeconds,
    });
  }
}

/** Only failures count, so a success hands its attempt back. */
export async function returnAttempt(action: Action, subject: string, now = Date.now()) {
  await buckets().updateOne({ ...key(action, subject, now), count: { $gt: 0 } }, { $inc: { count: -1 } });
}
