import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSaver } from '@/components/idea/draft-saver';
import { blankDraft, titleFromTopic, type DraftContent, type DraftView } from '@/src/contracts/draft';

/** A tiny server with the same rules as saveDraft. */
let stored: DraftView;
let mode: 'ok' | 'offline' | 'lost-reply' | 'signed-out';
let calls: number;
const reply = (status: number, body: unknown) => Response.json(body, { status });

beforeEach(() => {
  vi.useFakeTimers();
  [stored, mode, calls] = [blankDraft(), 'ok', 0];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    calls++;
    if (mode === 'offline') throw new TypeError('offline');
    if (mode === 'signed-out') return reply(401, { error: { code: 'UNAUTHENTICATED', message: 'Sign in' } });
    const { expectedRevision, changes } = JSON.parse(init.body as string) as { expectedRevision: number; changes: DraftContent };
    if (expectedRevision !== stored.revision) return reply(409, { error: { code: 'REVISION_CONFLICT', message: 'x', details: { current: stored } } });
    stored = { ...stored, ...changes, revision: stored.revision + 1 };
    if (mode === 'lost-reply') throw new TypeError('lost');
    return reply(200, { data: stored });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = () => new DraftSaver('/draft', stored);
const pause = () => vi.advanceTimersByTimeAsync(1000);
const kind = (s: DraftSaver) => s.read().save.kind;

it('saves once after a pause, not for every letter', async () => {
  const saver = open();
  for (const topic of ['a', 'ab', 'abc']) saver.edit({ topic });
  expect(kind(saver)).toBe('saving');
  await pause();
  expect([kind(saver), stored.topic, calls]).toEqual(['saved', 'abc', 1]);
});

it('does not call typing during a save, or a retry after a lost reply, a conflict', async () => {
  const saver = open();
  saver.edit({ topic: 'one' });
  const saving = saver.flush();
  saver.edit({ topic: 'two' });
  expect(await saving).toBe(true);
  expect(stored.topic).toBe('two');

  mode = 'lost-reply';
  saver.edit({ topic: 'three' });
  await pause();
  expect(kind(saver)).toBe('failed');
  mode = 'ok';
  saver.edit({ topic: 'four' });
  await pause();
  expect([kind(saver), stored.topic]).toEqual(['saved', 'four']);
});

it('keeps the text and tries again after a failure', async () => {
  const saver = open();
  for (const bad of ['offline', 'signed-out'] as const) {
    mode = bad;
    saver.edit({ topic: `typed while ${bad}` });
    expect(await saver.flush()).toBe(false);
    expect([kind(saver), saver.read().content.topic]).toEqual(['failed', `typed while ${bad}`]);
  }
  mode = 'ok';
  expect(await saver.flush()).toBe(true);
  expect(stored.topic).toBe('typed while signed-out');
});

it('asks which version to keep, and overwrites nothing before that', async () => {
  for (const keep of ['mine', 'theirs'] as const) {
    const [a, b] = [open(), open()];
    a.edit({ topic: `a ${keep}` });
    await a.flush();
    b.edit({ topic: `b ${keep}` });
    expect(await b.flush()).toBe(false);
    b.edit({ topic: `b ${keep}!` });
    await pause();
    expect([kind(b), stored.topic]).toEqual(['conflict', `a ${keep}`]);
    b.resolve(keep);
    await pause();
    const kept = keep === 'mine' ? 'b mine!' : 'a theirs';
    expect([kind(b), b.read().content.topic, stored.topic]).toEqual(['saved', kept, kept]);
  }
});

it('explains text that is too long instead of cutting or sending it', async () => {
  const saver = open();
  saver.edit({ topic: 'x'.repeat(2001) });
  await pause();
  expect(saver.read().save).toEqual({ kind: 'invalid', message: 'Shorten the topic by 1 character to save.' });
  expect(calls).toBe(0);
  saver.edit({ topic: 'x'.repeat(2000) });
  await pause();
  expect([kind(saver), stored.topic.length]).toEqual(['saved', 2000]);
});

it('keeps the version that was not chosen within reach', async () => {
  const [a, b] = [open(), open()];
  a.edit({ topic: 'theirs' });
  await a.flush();
  b.edit({ topic: 'mine' });
  await b.flush();
  b.resolve('theirs');
  expect([b.read().content.topic, b.read().other?.topic]).toEqual(['theirs', 'mine']);
  b.swap();
  await pause();
  expect([kind(b), stored.topic, b.read().other?.topic]).toEqual(['saved', 'mine', 'theirs']);
  b.forgetOther();
  expect(b.read().other).toBeUndefined();
});

it('does not ask when both tabs say the same', async () => {
  const [a, b, c] = [open(), open(), open()];
  a.edit({ topic: 'same' });
  await a.flush();
  b.edit({ topic: 'same' });
  expect(await b.flush()).toBe(true);
  c.edit({ topic: 'sam' });
  expect(await c.flush()).toBe(false);
  c.edit({ topic: 'same' });
  expect(kind(c)).toBe('saved');
});

it('makes a short name from a topic', () => {
  expect(titleFromTopic('  why is\nthe sea salty? ')).toBe('Why is the sea salty?');
  expect(titleFromTopic(' \n')).toBe('Untitled video');
  expect(titleFromTopic('Explain how noise-cancelling headphones remove sound, using simple waves')).toBe('Explain how noise-cancelling headphones remove sound, using…');
  for (const long of ['x'.repeat(2000), 'a' + '\u{1F600}'.repeat(500)]) {
    const title = titleFromTopic(long);
    expect(title.length).toBeLessThanOrEqual(61);
    expect(() => encodeURIComponent(title)).not.toThrow(); // It throws on half an emoji.
  }
});
